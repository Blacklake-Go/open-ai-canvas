import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

// Deterministic browser-only capabilities: never presented as configured live models.
const origin = process.argv[2] || "http://127.0.0.1:3016";
const out = resolve(import.meta.dir, "../../.local/screens/music");
mkdirSync(out, { recursive: true });
const base = {
    modes: ["simple", "custom"],
    minDuration: 0,
    maxDuration: 0,
    formats: ["mp3"],
    maxPromptChars: 1500,
    maxLyricsChars: 3000,
    costPerSecondMicrocredits: 0,
    stemSeparation: false,
    available: true,
    lyricsSupported: true,
    instrumentalSupported: true,
    styleSupported: true,
    titleSupported: true,
};
const capabilities = [
    { ...base, id: "fixture::alpha", name: "Fixture Alpha", version: "1", lyricsSupported: false },
    { ...base, id: "fixture::beta", name: "Fixture Beta", version: "2", modes: ["custom"] },
    { ...base, id: "fixture::offline", name: "Fixture Offline", version: "3", available: false, unavailableReason: "Fixture unavailable" },
];
const browser = await chromium.launch({ channel: "chrome" });
const results = [];
try {
    for (const theme of ["dark", "light"]) {
        for (const width of [1440, 1280, 1024]) {
            const context = await browser.newContext({ viewport: { width, height: width === 1440 ? 900 : 720 }, reducedMotion: "no-preference" });
            await context.addInitScript((theme) => {
                localStorage.setItem("yingce:theme_store", JSON.stringify({ state: { theme }, version: 0 }));
                localStorage.setItem("yingce:locale", JSON.stringify({ state: { locale: "zh-CN" }, version: 0 }));
                window.__musicAnimations = [];
                document.addEventListener("animationstart", (event) => {
                    if (event.target.closest?.(".plugin-music-generation")) window.__musicAnimations.push(event.animationName);
                });
            }, theme);
            const page = await context.newPage();
            page.setDefaultTimeout(20000);
            console.log(`Starting ${theme}/${width}`);
            const errors = [],
                forbiddenWrites = [],
                quotes = [];
            page.on("pageerror", (error) => errors.push(error.message));
            await page.route("**/api/v1/supdance/music/**", async (route) => {
                const request = route.request();
                const path = new URL(request.url()).pathname;
                let data;
                if (path.endsWith("/capabilities")) data = capabilities;
                else if (path.endsWith("/cover-config")) data = { enabled: false, defaultModel: "", models: [], allowUpload: false };
                else if (path.endsWith("/tasks") && request.method() === "GET") data = { items: [], total: 0 };
                else if (path.endsWith("/quote")) {
                    quotes.push(request.postDataJSON());
                    data = { amountMicrocredits: 1000000, currency: "credits", billingMode: "per_call" };
                } else {
                    if (request.method() !== "GET") forbiddenWrites.push(path);
                    return route.abort();
                }
                return route.fulfill({ json: { code: 0, data, msg: "ok" } });
            });
            await page.goto(`${origin}/toolbox/music`, { waitUntil: "domcontentloaded" });
            const skills = page.locator(".music-island-toolbar").getByRole("button", { name: "技能", exact: true });
            await skills.waitFor({ timeout: 90000 });
            await page.waitForFunction(() => !document.querySelector('.music-island-toolbar button[aria-label="技能"]')?.disabled);
            const islandBefore = await page.locator(".music-island-shell").boundingBox();
            await skills.click();
            const dialog = page.getByRole("dialog");
            await dialog.waitFor();
            await dialog.locator(".music-skills-popover").waitFor();
            assert.equal(await dialog.locator(".music-skill-row").count(), 12);
            assert.equal(await dialog.evaluate((el) => !!el.closest(".music-island-shell")), false, "Overlay must escape island DOM");
            // Layout width is invariant during the origin-linked CSS scale animation.
            const bounds = await dialog.evaluate((el) => ({ width: el.offsetWidth, height: el.offsetHeight }));
            assert.ok(bounds.width > (width === 1440 ? 700 : 340), "Roomy page-level overlay");
            await dialog.locator('input[type="search"]').fill("zzzz-not-a-real-style");
            assert.equal(await dialog.locator(".music-skill-row").count(), 0);
            await dialog.getByRole("status").waitFor();
            await dialog.locator('input[type="search"]').fill("");
            assert.equal(await dialog.locator(".music-skill-row").count(), 12);
            for (let tab = 0; tab < 10; tab++) {
                await page.keyboard.press("Tab");
                assert.ok(await page.evaluate(() => !!document.activeElement?.closest(".ant-modal-wrap")), "Modal traps keyboard focus");
            }
            await page.screenshot({ path: resolve(out, `music-skills-${theme}-${width}.png`), animations: "disabled", fullPage: true });
            const overflowedCards = await dialog.locator(".music-skill-row").evaluateAll((rows) => rows.filter((row) => row.querySelector(".music-skill-body").getBoundingClientRect().bottom > row.getBoundingClientRect().bottom + 1).length);
            assert.equal(overflowedCards, 0, "Descriptions and usage stay inside each card");
            assert.equal(await dialog.locator(".music-skills-popover").evaluate((el) => getComputedStyle(el).position), "static");
            await page.keyboard.press("Escape");
            await dialog.waitFor({ state: "hidden" });
            console.log(`${theme}/${width}: skills closed`);
            await page
                .waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "技能")
                .catch((error) => {
                    throw new Error(`Skills trigger focus was not restored: ${error.message}`);
                });
            assert.equal((await page.locator(".music-island-shell").boundingBox()).height, islandBefore.height);
            await skills.click();
            await dialog.locator(".music-skills-extra-btn").first().click();
            const builder = page.getByRole("dialog").filter({ has: page.locator(".music-builder-fields") });
            await builder.waitFor();
            await page.keyboard.press("Escape");
            await builder.waitFor({ state: "hidden" });
            await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "技能");
            // Apply a genuine bundled template without creating a generation task.
            await skills.click();
            await dialog.locator(".music-skill-apply").first().click();
            await dialog.waitFor({ state: "hidden" });
            assert.ok((await page.locator("#music-island-prompt").inputValue()).length > 0);
            const toolbar = page.locator(".music-island-toolbar");
            await toolbar.getByRole("button", { name: width < 1280 ? "创作条件" : "音乐模型", exact: true }).click();
            await dialog.locator(".music-creation-model-list").waitFor();
            const beta = dialog.locator(".music-creation-model-option").filter({ hasText: "Fixture Beta" });
            const offline = dialog.locator(".music-creation-model-option").filter({ hasText: "Fixture Offline" });
            assert.ok(await beta.isDisabled(), "Incompatible model disabled in prompt mode");
            assert.ok(await offline.isDisabled(), "Unavailable model disabled");
            const modelSearch = dialog.locator('.music-creation-model-catalog input[type="search"]');
            await modelSearch.fill("beta");
            assert.equal(await dialog.locator(".music-creation-model-option").count(), 1);
            await modelSearch.fill("no-matching-fixture");
            assert.equal(await dialog.locator(".music-creation-model-option").count(), 0);
            assert.ok(await dialog.getByText("没有匹配的模型", { exact: true }).isVisible());
            await modelSearch.fill("");
            await page.screenshot({ path: resolve(out, `music-models-${theme}-${width}.png`), animations: "disabled", fullPage: true });
            await page.keyboard.press("Escape");
            await dialog.waitFor({ state: "hidden" });
            await page.locator('.music-mode-capsule[data-mode="custom"]').click();
            await toolbar.getByRole("button", { name: width < 1280 ? "创作条件" : "音乐模型", exact: true }).click();
            await dialog.locator(".music-creation-model-list").waitFor();
            assert.equal(await beta.isDisabled(), false, "Compatible model unlocked in custom mode");
            await beta.click();
            await page.keyboard.press("Escape");
            await dialog.waitFor({ state: "hidden" });
            await page.locator('.music-mode-capsule[data-mode="simple"]').click();
            if (width <= 1279) {
                await page.getByRole("button", { name: "创作条件", exact: true }).click();
                await dialog.locator('[data-music-control="lyrics"]').click();
            } else await page.locator('.music-island-toolbar [data-music-control="lyrics"]').click();
            const lyrics = page.locator('.music-lyrics-workspace-modal [role="dialog"]');
            await lyrics.waitFor();
            assert.equal(await page.locator('.music-mode-capsule[data-mode="custom"]').getAttribute("aria-pressed"), "true");
            const lyricText = "这是浏览器回归中的完整歌词草稿\n保留段落与换行，不发起真实生成";
            await lyrics.locator("textarea").first().fill(lyricText);
            await page.screenshot({ path: resolve(out, `music-lyrics-${theme}-${width}.png`), animations: "disabled", fullPage: true });
            await page.keyboard.press("Escape");
            await lyrics.waitFor({ state: "hidden" });
            await page.waitForFunction(() => ["lyrics", "conditions"].includes(document.activeElement?.getAttribute("data-music-control")));
            if (width <= 1279) await page.getByRole("button", { name: "创作条件", exact: true }).click();
            else await page.locator('.music-island-toolbar [data-music-control="model"]').click();
            assert.equal(await dialog.getByRole("button", { name: /Fixture Beta/ }).getAttribute("aria-pressed"), "true", "Explicit lyrics action selects a lyric-capable model");
            await page.keyboard.press("Escape");
            await dialog.waitFor({ state: "hidden" });
            if (width <= 1279) {
                await page.getByRole("button", { name: "创作条件", exact: true }).click();
                await dialog.locator('[data-music-control="lyrics"]').click();
            } else await page.locator('.music-island-toolbar [data-music-control="lyrics"]').click();
            await lyrics.waitFor();
            assert.equal(await lyrics.locator("textarea").first().inputValue(), lyricText, "Closing and reopening preserves the complete lyric draft");
            await page.keyboard.press("Escape");
            await lyrics.waitFor({ state: "hidden" });
            const animations = await page.evaluate(() => window.__musicAnimations);
            assert.ok(
                animations.some((name) => /zoom/i.test(name)),
                `Expected zoom animation, saw: ${animations.join(", ")}`,
            );
            assert.deepEqual(forbiddenWrites, [], "Never submit/upload/generate during overlay checks");
            assert.deepEqual(errors, [], "No runtime exceptions");
            results.push({ theme, width, fixture: true, height: islandBefore.height, modalWidth: bounds.width, animations: await page.evaluate(() => [...new Set(window.__musicAnimations)]), quotes });
            await context.close();
        }
    }
    writeFileSync(resolve(out, "creation-overlay-results.json"), JSON.stringify(results, null, 2));
    console.log(JSON.stringify({ passed: true, cases: results.length, results }, null, 2));
} finally {
    await browser.close();
}
