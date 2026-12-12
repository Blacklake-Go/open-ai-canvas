import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const origin = process.argv[2] || "http://127.0.0.1:3016";
const session = await (await fetch(`${origin}/api/auth/session`)).json();
assert.equal(session.data?.user?.id, "dev-preview-admin", "Only the isolated local preview is allowed");
const out = resolve(import.meta.dir, "../../.local/screens/music");
mkdirSync(out, { recursive: true });
const userId = session.data.user.id;
let storePath = "/src/supdance/plugins/music-generation/stores/use-music-store.ts";
const browser = await chromium.launch({ channel: "chrome" });
const checks = [];
const base = {
    minDuration: 0,
    maxDuration: 0,
    formats: ["mp3"],
    maxPromptChars: 1500,
    minInputChars: 2,
    maxLyricsChars: 3000,
    costPerSecondMicrocredits: 0,
    stemSeparation: true,
    available: true,
    lyricsSupported: true,
    instrumentalSupported: true,
    styleSupported: true,
    titleSupported: true,
};
const caps = [
    { ...base, id: "fixture::song", name: "Preview fixture · music", version: "v1", modes: ["simple", "custom"] },
    { ...base, id: "fixture::tool", name: "Preview fixture · tools", version: "v1", modes: [], operations: ["remix", "persona", "stems", "reference", "region"] },
];
const makeTask = (id, title, status = "completed") => ({
    id,
    taskId: id,
    userId,
    model: caps[0].id,
    mode: "simple",
    prompt: "Isolated browser fixture",
    title,
    lyrics: "[Verse]\nA quiet light across the sea\n[Chorus]\nA little melody",
    instrumental: false,
    durationTargetSeconds: 30,
    status,
    stage: status,
    createdAt: "2026-12-04T10:00:00Z",
    updatedAt: "2026-12-04T10:00:00Z",
    coverSupported: false,
    outputs: status === "completed" ? [{ id: `${id}:0`, outputIndex: 0, audioUrl: `${origin}/fixture-music.wav`, durationMs: 30000, format: "wav" }] : [],
});
const wav = Buffer.alloc(44 + 8000 * 30 * 2);
wav.write("RIFF");
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24);
wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(wav.length - 44, 40);
// Deliberately silent valid WAV: exercise native Audio without playing sound or contacting an upstream.
try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
    await context.addInitScript(() => {
        performance.setResourceTimingBufferSize(10000);
        localStorage.setItem("yingce:theme_store", JSON.stringify({ state: { theme: "dark" }, version: 0 }));
        localStorage.setItem("yingce:locale", JSON.stringify({ state: { locale: "zh-CN" }, version: 0 }));
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [],
        writes = [];
    page.on("pageerror", (error) => errors.push(error.message));
    let configured = false,
        submitted = false,
        completed = false,
        receiptQueries = 0,
        submissions = 0;
    await page.route("**/api/**", async (route) => {
        const method = route.request().method();
        if (method === "GET") return route.continue();
        if (method === "PUT" && new URL(route.request().url()).pathname === "/api/auth/email-center/language") return route.fulfill({ json: { code: 0, data: { user: session.data.user } } });
        writes.push(route.request().url());
        return route.abort();
    });
    await page.route("**/api/wallet?**", (route) => route.fulfill({ json: { code: 0, data: { account: { userId, availableMicrocredits: 100000000, imageAvailableMicrocredits: 0, videoAvailableMicrocredits: 0 }, policy: {}, items: [] } } }));
    await page.route("**/api/traffic/events", (route) => route.fulfill({ json: { code: 0, data: {} } }));
    await page.route("**/fixture-music.wav", (route) => {
        const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range || "");
        const start = range ? Number(range[1]) : 0;
        const end = range?.[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
        return route.fulfill({
            status: range ? 206 : 200,
            contentType: "audio/wav",
            body: wav.subarray(start, end + 1),
            headers: { "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1), ...(range ? { "Content-Range": `bytes ${start}-${end}/${wav.length}` } : {}) },
        });
    });
    await page.route("**/api/v1/supdance/music/**", async (route) => {
        const req = route.request(),
            path = new URL(req.url()).pathname;
        let data;
        if (path.endsWith("/capabilities")) {
            console.log("Capabilities intercepted", configured);
            data = configured ? caps : [];
        } else if (path.endsWith("/cover-config")) data = { enabled: false, models: [], defaultModel: "", allowUpload: false };
        else if (path.endsWith("/quote")) data = { amountMicrocredits: 0, currency: "credits", billingMode: "per_call" };
        else if (path.endsWith("/tasks") && req.method() === "GET") data = { items: configured ? [makeTask("fixture-old", "PREVIEW · Previous track")] : [], total: configured ? 1 : 0 };
        else if (path.endsWith("/tasks") && req.method() === "POST") {
            assert.equal(configured, true);
            const body = req.postDataJSON();
            assert.equal(body.model, "fixture::song");
            assert.ok(body.idempotencyNonce);
            submissions++;
            submitted = true;
            data = { taskId: "fixture-new", status: "submitted" };
        } else if (path.endsWith("/tasks/fixture-new")) {
            if (++receiptQueries === 1) return route.fulfill({ status: 503, json: { code: 503, msg: "Temporary fixture outage" } });
            data = makeTask("fixture-new", "PREVIEW · Latest generation", completed ? "completed" : "generating");
        } else if (path.endsWith("/tasks/fixture-old")) data = makeTask("fixture-old", "PREVIEW · Previous track");
        else {
            if (req.method() !== "GET") writes.push(path);
            return route.abort();
        }
        return route.fulfill({ json: { code: 0, data, msg: "ok" } });
    });
    await page.goto(`${origin}/toolbox/music`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-music-intent="instrumental"]').waitFor({ timeout: 90000 });
    await page.screenshot({ path: resolve(out, "integration-entry-desktop.png"), fullPage: true, animations: "disabled" });
    await page.locator('[data-music-intent="instrumental"]').click();
    await page.locator('.music-island-shell[data-island-mode="instrumental"]').waitFor();
    await page.waitForFunction(() => !location.search.includes("intent="));
    assert.equal(await page.locator(".music-island-submit-btn").isDisabled(), true);
    assert.equal(await page.locator(".music-mode-capsule").count(), 3);
    assert.equal(await page.locator("[data-music-tool]").count(), 5);
    checks.push("Music discovery banner enters instrumental mode; no configured model remains disabled; 3 modes + 5 tools");
    await page.screenshot({ path: resolve(out, "integration-empty-desktop.png"), fullPage: true, animations: "disabled" });
    configured = true;
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".music-island-shell").waitFor();
    // Use the exact Vite module URL loaded by the application, including its HMR timestamp.
    storePath = await page.evaluate(async (path) => {
        const urls = performance
            .getEntriesByType("resource")
            .map((entry) => entry.name)
            .filter((url) => new URL(url).pathname === path);
        for (const url of urls) {
            if ((await import(url)).useMusicStore.getState().userId === "dev-preview-admin") return url;
        }
        throw new Error("Could not locate application music store module: " + JSON.stringify(urls));
    }, storePath);
    await page.evaluate(async (path) => {
        window.__musicStore = (await import(path)).useMusicStore;
    }, storePath);
    await page.waitForFunction(() => window.__musicStore.getState().capabilities.length === 2);
    console.log("Fixture capabilities ready", storePath);
    console.log(
        await page.evaluate(async (path) => {
            const s = (await import(path)).useMusicStore.getState();
            return { userId: s.userId, model: s.draft.model, caps: s.capabilities.map((c) => c.id) };
        }, storePath),
    );
    const prompt = "PREVIEW ONLY · Gentle piano, warm strings, a hopeful melody.";
    await page.locator("#music-island-prompt").fill(prompt);
    await page.locator('[data-music-intent="song"]').click();
    await page.locator('.music-island-shell[data-island-mode="simple"]').waitFor();
    assert.equal(await page.locator("#music-island-prompt").inputValue(), prompt);
    assert.equal(submissions, 0);
    checks.push("Same-page song banner preserves the draft and never auto-submits");
    await page.locator('[data-mode="custom"].music-mode-capsule').click();
    const lyrics = page.locator(".music-island-lyrics-wrap textarea");
    await lyrics.fill("歌");
    await page.locator(".music-lyrics-check").filter({ hasText: "至少输入 2" }).waitFor();
    assert.equal(await page.locator(".music-island-submit-btn").isDisabled(), true);
    await lyrics.fill("我的歌词\n不应误提交");
    await page.locator(".music-island-submit-btn:enabled").waitFor();
    await page.locator("#music-island-custom-style").press("Enter");
    await page.locator('.music-mode-capsule[data-mode="simple"]').click();
    assert.equal(await page.locator("#music-island-prompt").inputValue(), prompt);
    assert.equal(submissions, 0);
    checks.push("Lyrics minimum and implicit Enter are guarded, switching preserves the prompt");
    await page.locator('[data-music-tool="remix"]').click();
    const tool = page.locator('[role="dialog"]:visible').filter({ has: page.locator(".music-advanced") });
    await tool.waitFor();
    await tool.locator("textarea").first().fill("PREVIEW · keep this separate tool draft");
    await tool.locator(".music-tool-actions button").first().click();
    const sourcePicker = page.getByRole("dialog").filter({ has: page.locator(".asset-picker-shell") });
    await sourcePicker.waitFor();
    await page.keyboard.press("Escape");
    await sourcePicker.waitFor({ state: "hidden" });
    assert.equal(await tool.isVisible(), true);
    assert.equal(await tool.locator("textarea").first().inputValue(), "PREVIEW · keep this separate tool draft");
    checks.push("Nested source picker closes without losing parent tool draft");
    await page.screenshot({ path: resolve(out, "integration-tool-desktop.png"), fullPage: true, animations: "disabled" });
    // A real reload is the strongest form of "route change": the component is destroyed.
    const draftText = "PREVIEW · survives a full page reload";
    await tool.locator("textarea").first().fill(draftText);
    await page.keyboard.press("Escape");
    await tool.waitFor({ state: "hidden" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".music-island-shell").waitFor();
    // After a reload the resource-timing buffer is empty; reuse the URL the app already resolved
    // and fall back to the bare module path so we still observe the live store, not a duplicate.
    storePath = await page.evaluate(async (known) => {
        const candidates = [known, new URL(known).pathname];
        for (const url of candidates) {
            try {
                if ((await import(url)).useMusicStore.getState().userId === "dev-preview-admin") return url;
            } catch {
                /* try the next candidate */
            }
        }
        throw new Error("Could not locate application music store module after reload: " + JSON.stringify(candidates));
    }, storePath);
    await page.evaluate(async (path) => {
        window.__musicStore = (await import(path)).useMusicStore;
    }, storePath);
    await page.waitForFunction(() => window.__musicStore.getState().capabilities.length === 2);
    await page.locator('[data-music-tool="remix"]').click();
    const reloadedTool = page.locator('[role="dialog"]:visible').filter({ has: page.locator(".music-advanced") });
    await reloadedTool.waitFor();
    await page.waitForFunction((expected) => [...document.querySelectorAll(".music-advanced textarea")].some((node) => node.value === expected), draftText);
    assert.equal(await reloadedTool.locator("textarea").first().inputValue(), draftText);
    assert.equal(await reloadedTool.locator(".music-tool-rights input").isChecked(), false);
    checks.push("Tool draft survives a full reload; consent is never restored");
    await page.keyboard.press("Escape");
    await reloadedTool.waitFor({ state: "hidden" });
    await page.locator("#music-island-prompt").fill(prompt);
    await page.locator(".music-island-submit-btn:not(:disabled)").dblclick();
    await page.locator('.music-submission-progress[data-task-id="fixture-new"]').waitFor();
    assert.equal(submitted, true);
    assert.equal(submissions, 1);
    await page.locator(".music-submission-progress h3").filter({ hasText: "Latest generation" }).waitFor();
    assert.ok(receiptQueries >= 2);
    assert.equal(submissions, 1);
    checks.push("Transient receipt failure recovers without a second submission");
    await page.screenshot({ path: resolve(out, "integration-generating-fixture.png"), fullPage: true, animations: "disabled" });
    completed = true;
    await page.locator(".music-submission-actions button:not(:disabled)").first().waitFor({ timeout: 15000 });
    assert.equal(await page.evaluate(async (path) => (await import(path)).useMusicStore.getState().isPlaying, storePath), false);
    await page.locator(".music-submission-actions > div > button").first().click();
    await page.waitForFunction(() => {
        const s = window.__musicStore.getState();
        return s.isPlaying && s.playingTaskId === "fixture-new:0" && s.audioElement?.readyState === 4;
    });
    await page.evaluate(async (path) => {
        const s = (await import(path)).useMusicStore.getState();
        window.__integrationAudio = s.audioElement;
        s.audioElement.currentTime = 5;
    }, storePath);
    await page.waitForFunction(() => !window.__integrationAudio.seeking && window.__integrationAudio.currentTime >= 4.9 && window.__integrationAudio.currentTime < 8, null, { timeout: 2000 });
    await page.locator(".music-submission-actions > div > button").nth(1).click();
    await page.locator(".music-expanded-shell").waitFor();
    console.log(
        "Fullscreen playback",
        await page.evaluate(async (path) => {
            const s = (await import(path)).useMusicStore.getState();
            return {
                same: s.audioElement === window.__integrationAudio,
                time: s.audioElement?.currentTime,
                playing: s.isPlaying,
                buffering: s.buffering,
                error: s.playbackError,
                id: s.playingTaskId,
                duration: s.audioElement?.duration,
                readyState: s.audioElement?.readyState,
            };
        }, storePath),
    );
    assert.equal(
        await page.evaluate(() => {
            const s = window.__musicStore.getState();
            return s.audioElement === window.__integrationAudio && s.audioElement.currentTime >= 4.9 && s.isPlaying;
        }),
        true,
    );
    await page.screenshot({ path: resolve(out, "integration-player-fixture.png"), fullPage: true, animations: "disabled" });
    await page.locator(".music-expanded-top button").click();
    await page.locator(".music-expanded-shell").waitFor({ state: "hidden" });
    checks.push("Submission follows its receipt instead of old library track; completion does not autoplay; explicit play + fullscreen share native Audio and position");
    await page.evaluate(() => {
        history.pushState(null, "", "/toolbox/music/tracks/fixture-new/0");
        dispatchEvent(new PopStateEvent("popstate"));
    });
    await page.locator(".plugin-music-track-page").waitFor();
    assert.equal(await page.evaluate(async (path) => (await import(path)).useMusicStore.getState().audioElement === window.__integrationAudio, storePath), true);
    await page.evaluate(() => {
        history.pushState(null, "", "/toolbox/music");
        dispatchEvent(new PopStateEvent("popstate"));
    });
    await page.locator("#music-island-prompt").waitFor();
    assert.equal(await page.locator("#music-island-prompt").inputValue(), prompt);
    assert.equal(await page.evaluate(async (path) => (await import(path)).useMusicStore.getState().audioElement === window.__integrationAudio, storePath), true);
    checks.push("SPA detail round-trip preserves draft and Audio instance");
    await page.evaluate(async (path) => {
        const store = (await import(path)).useMusicStore;
        store.getState().ensureUser("fixture-other-user");
    }, storePath);
    assert.equal(
        await page.evaluate(async (path) => {
            const s = (await import(path)).useMusicStore.getState();
            return s.audioElement === null && !s.isPlaying && !s.latestSubmittedTaskId && !s.draft.prompt;
        }, storePath),
        true,
    );
    checks.push("Account-scope change clears Audio, submitted task and previous draft");
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    writeFileSync(resolve(out, "integration-results.json"), JSON.stringify({ checks, submissions, writes, errors, fixtures: true }, null, 2));
    console.log(JSON.stringify({ checks, submissions, writes, errors }, null, 2));
    await context.close();
} finally {
    await browser.close();
}
