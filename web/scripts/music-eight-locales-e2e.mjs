import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { musicIslandDefinitions } from "../src/supdance/plugins/i18n/locales/music-island.ts";
import { BUILTIN_I18N_ENTRIES } from "../src/supdance/plugins/i18n/locales/index.ts";
import interfaceCatalogs from "../src/i18n/messages/interface.json";
const dictionary = new Map(BUILTIN_I18N_ENTRIES.map((entry) => [entry.key, entry.translations]));

const origin = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://127.0.0.1:3016";
const diagnostic = process.argv.includes("--diagnostic");
const previewSession = await (await fetch(`${origin}/api/auth/session`)).json();
const previewUser = previewSession.data?.user;
assert.equal(previewUser?.id, "dev-preview-admin", "Use the isolated preview identity, never a real signed-in account");
const locales = ["zh-CN", "en-US", "zh-TW", "ja-JP", "ko-KR", "es-ES", "fr-FR", "de-DE"];
const modes = ["simple", "custom", "instrumental"];
const tools = ["remix", "persona", "stems", "reference", "region"];
const out = resolve(import.meta.dir, "../../.local/screens/music");
mkdirSync(out, { recursive: true });
const base = {
    minDuration: 0,
    maxDuration: 0,
    formats: ["mp3"],
    maxPromptChars: 1500,
    maxLyricsChars: 3000,
    costPerSecondMicrocredits: 0,
    stemSeparation: true,
    available: true,
    lyricsSupported: true,
    instrumentalSupported: true,
    styleSupported: true,
    titleSupported: true,
};
// Browser fixtures only. No model submission, upload, AI action or playback is allowed.
const capabilities = [
    { ...base, id: "fixture::music", name: "Fixture Music Model", version: "v1", modes: ["simple", "custom"] },
    { ...base, id: "fixture::tools", name: "Fixture Audio Tools", version: "v1", modes: [], operations: ["remix", "persona", "stems", "reference", "region"] },
    { ...base, id: "fixture::offline", name: "Fixture Offline Model", version: "v1", modes: ["simple", "custom"], available: false, unavailableReason: "Model currently unavailable on upstream Koyosim account tier" },
];
const browser = await chromium.launch({ channel: "chrome" });
const results = [];
const issues = [];
const overlays = [];
const t = (key, locale) => dictionary.get(key)?.[locale] || key;
async function checkDialog(page, dialog, locale, theme, width, kind) {
    await dialog.waitFor();
    await dialog.screenshot({ animations: "disabled" });
    const layout = await dialog.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { width: rect.width, outside: Math.max(0, -rect.left, rect.right - innerWidth), overflow: element.scrollWidth - element.clientWidth };
    });
    if (layout.outside > 1 || layout.overflow > 1) {
        await dialog.screenshot({ path: resolve(out, `overflow-${locale}-${theme}-${width}-${kind}.png`), animations: "disabled" });
        console.log(
            await dialog.evaluate((element) =>
                [...element.querySelectorAll("*")]
                    .filter((child) => child.getBoundingClientRect().right > element.getBoundingClientRect().right)
                    .map((child) => ({ className: child.className, text: child.textContent?.slice(0, 90), right: child.getBoundingClientRect().right, width: child.clientWidth, scrollWidth: child.scrollWidth })),
            ),
        );
    }
    assert.ok(layout.outside <= 1 && layout.overflow <= 1, `${locale}/${theme}/${width}/${kind}: ${JSON.stringify(layout)}`);
    overlays.push({ locale, theme, viewport: width, kind, ...layout });
    console.log(`${locale}/${theme}/${width}: ${kind} checked`);
}
try {
    for (const locale of locales) {
        if (process.env.MUSIC_TEST_LOCALE && process.env.MUSIC_TEST_LOCALE !== locale) continue;
        for (const theme of ["dark", "light"]) {
            const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: process.env.MUSIC_REDUCED_MOTION || "no-preference" });
            await context.addInitScript(
                ({ locale, theme }) => {
                    localStorage.setItem("yingce:theme_store", JSON.stringify({ state: { theme }, version: 0 }));
                    localStorage.setItem("yingce:locale", JSON.stringify({ state: { locale }, version: 0 }));
                },
                { locale, theme },
            );
            const page = await context.newPage();
            page.setDefaultTimeout(15000);
            const errors = [],
                writes = [];
            page.on("pageerror", (error) => errors.push(error.message));
            await page.route("**/api/**", async (route) => {
                if (route.request().method() === "GET") return route.continue();
                // Locale activation synchronizes a preference. Mock it; never persist it.
                if (route.request().method() === "PUT" && new URL(route.request().url()).pathname === "/api/auth/email-center/language") {
                    return route.fulfill({ json: { code: 0, data: { user: { ...previewUser, preferredLocale: locale } }, msg: "ok" } });
                }
                writes.push(new URL(route.request().url()).pathname);
                return route.abort();
            });
            await page.route("**/api/wallet?**", (route) =>
                route.fulfill({ json: { code: 0, data: { account: { userId: previewUser.id, availableMicrocredits: 100000000, imageAvailableMicrocredits: 0, videoAvailableMicrocredits: 0 }, policy: {}, items: [] } } }),
            );
            await page.route("**/api/traffic/events", (route) => route.fulfill({ json: { code: 0, data: {} } }));
            await page.route("**/api/v1/official-assets?**", (route) => route.fulfill({ json: { code: 0, data: { items: [], kindCounts: {}, categoryCounts: {}, page: 1, pageSize: 24, total: 0, hasMore: false } } }));
            await page.route("**/api/v1/supdance/music/**", async (route) => {
                const request = route.request(),
                    path = new URL(request.url()).pathname;
                let data;
                if (path.endsWith("/capabilities")) data = capabilities;
                else if (path.endsWith("/cover-config")) data = { enabled: false, defaultModel: "", models: [], allowUpload: false };
                else if (path.endsWith("/tasks") && request.method() === "GET") data = { items: [], total: 0 };
                else if (path.endsWith("/quote")) data = { amountMicrocredits: 1000000, currency: "credits", billingMode: "per_call" };
                else {
                    if (request.method() !== "GET") writes.push(path);
                    return route.abort();
                }
                return route.fulfill({ json: { code: 0, data, msg: "ok" } });
            });
            await page.goto(`${origin}/toolbox/music`, { waitUntil: "domcontentloaded" });
            await page.locator("[data-music-skills-trigger]").waitFor({ timeout: 90000 });
            const expected = musicIslandDefinitions.find(([key]) => key === "island_skills")[locales.indexOf(locale) + 1];
            await page.waitForFunction((expected) => document.querySelector("[data-music-skills-trigger]")?.textContent === expected, expected);
            await page.waitForFunction(() => !document.querySelector("[data-music-skills-trigger]")?.disabled);
            for (const width of [1440, 1024, 390, 320].filter((width) => !process.env.MUSIC_TEST_WIDTH || width === Number(process.env.MUSIC_TEST_WIDTH))) {
                await page.setViewportSize({ width, height: 1000 });
                await page.waitForFunction((height) => document.querySelector(".music-island-shell")?.offsetHeight === height, width <= 640 ? 276 : 240);
                const measurements = [];
                for (const mode of modes) {
                    await page.locator(`.music-mode-capsule[data-mode="${mode}"]`).click();
                    await page.locator(`.music-island-shell[data-island-mode="${mode}"]`).waitFor();
                    const layout = await page.locator(".music-island-shell").evaluate((shell) => {
                        const rect = shell.getBoundingClientRect(),
                            left = shell.querySelector(".music-island-toolbar-left"),
                            right = shell.querySelector(".music-island-toolbar-right");
                        const l = left.getBoundingClientRect(),
                            r = right.getBoundingClientRect();
                        const submit = shell.querySelector("[type=submit]").getBoundingClientRect();
                        const modes = shell.querySelector(".music-mode-capsules");
                        return {
                            modeOverflow: modes.scrollWidth - modes.clientWidth,
                            mode: shell.dataset.islandMode,
                            height: rect.height,
                            width: rect.width,
                            overflow: document.documentElement.scrollWidth - innerWidth,
                            toolbarOverlap: Math.max(0, l.left + left.scrollWidth - r.left),
                            submitOutside: Math.max(0, submit.right - rect.right),
                            leftOutside: Math.max(0, rect.left - l.left),
                        };
                    });
                    if (width >= 1024) assert.ok(layout.modeOverflow <= 1, "Desktop mode buttons must be visible without scrolling");
                    if (layout.overflow > 1 || layout.toolbarOverlap > 1 || layout.submitOutside > 1 || layout.leftOutside > 1) issues.push({ locale, theme, viewport: width, ...layout });
                    measurements.push(layout);
                }
                assert.ok(Math.max(...measurements.map((m) => m.height)) - Math.min(...measurements.map((m) => m.height)) <= 1, `${locale}/${theme}/${width}: three primary modes must have equal height: ${JSON.stringify(measurements)}`);
                results.push({ locale, theme, viewport: width, measurements });
                for (const tool of tools) {
                    const trigger = page.locator(`[data-music-tool="${tool}"]`);
                    await trigger.click();
                    const toolDialog = page.locator('[role="dialog"]:visible').filter({ has: page.locator(".music-advanced") });
                    await checkDialog(page, toolDialog, locale, theme, width, `tool-${tool}`);
                    assert.equal(await toolDialog.locator(".music-tool-footer button").last().isDisabled(), true, "No source/rights: tool cannot submit");
                    await page.keyboard.press("Escape");
                    await toolDialog.waitFor({ state: "hidden" });
                    await page.waitForFunction((tool) => document.activeElement?.getAttribute("data-music-tool") === tool, tool);
                }
                if (width === 1024) continue;
                await page.locator('.music-mode-capsule[data-mode="simple"]').click();
                const skills = page.locator("[data-music-skills-trigger]");
                assert.equal(await skills.getAttribute("aria-label"), t("music.island_skills", locale));
                await skills.click();
                const dialog = page.locator('.music-creation-modal [role="dialog"]:visible');
                await checkDialog(page, dialog, locale, theme, width, "skills");
                assert.equal(await dialog.locator(".music-skill-row").count(), 12);
                assert.equal(await dialog.locator(".ant-modal-close").getAttribute("aria-label"), t("common.close", locale));
                const search = dialog.locator(".music-skills-search input");
                await search.fill(t("music.pattern_rain", locale));
                assert.equal(await dialog.locator(".music-skill-row").count(), 1);
                await search.fill("");
                if (theme === "dark" && width === 390) await page.screenshot({ path: resolve(out, `eight-${locale}-skills.png`), animations: "disabled", fullPage: true });
                await page.keyboard.press("Escape");
                await dialog.waitFor({ state: "hidden" });
                await page.waitForFunction(() => document.activeElement?.hasAttribute("data-music-skills-trigger"));
                const openModels = async () => {
                    await page.locator(`.music-island-toolbar [data-music-control="${width < 1280 ? "conditions" : "model"}"]`).click();
                    await dialog.locator(".music-creation-model-list").waitFor();
                };
                await openModels();
                await checkDialog(page, dialog, locale, theme, width, "models-and-conditions");
                const offline = dialog.locator(".music-creation-model-option").filter({ hasText: "Fixture Offline Model" });
                assert.ok(await offline.isDisabled());
                assert.equal(await offline.getAttribute("title"), t("music.creation_model_tier_unavailable", locale));
                assert.equal(await offline.locator("small").textContent(), t("music.creation_model_tier_unavailable", locale));
                if (theme === "dark" && width === 320) await page.screenshot({ path: resolve(out, `eight-${locale}-conditions.png`), animations: "disabled", fullPage: true });
                await page.keyboard.press("Escape");
                await dialog.waitFor({ state: "hidden" });
                await page.locator(".music-island-plus-btn").click();
                const builder = page.getByRole("dialog").filter({ has: page.locator(".music-builder-fields") });
                await checkDialog(page, builder, locale, theme, width, "style-builder");
                assert.equal(await builder.locator(".music-builder-fields textarea").count(), 6);
                await page.keyboard.press("Escape");
                await builder.waitFor({ state: "hidden" });
                const openLyrics = async () => {
                    if (width < 1280) await page.locator('.music-island-toolbar [data-music-control="conditions"]').click();
                    await page.locator(`${width < 1280 ? ".music-creation-modal" : ".music-island-toolbar"} [data-music-control="lyrics"]`).click();
                };
                await openLyrics();
                const lyrics = page.locator('.music-lyrics-workspace-modal [role="dialog"]');
                await checkDialog(page, lyrics, locale, theme, width, "lyrics");
                const draft = ["[Verse 1]", "Meine Zeile / 我写的歌詞 🌙", "[Chorus]", "Été"].join("\n");
                await lyrics.locator("textarea").first().fill(draft);
                await page.keyboard.press("Escape");
                await lyrics.waitFor({ state: "hidden" });
                await openLyrics();
                await lyrics.waitFor();
                assert.equal(await lyrics.locator("textarea").first().inputValue(), draft, "Never translate or truncate the user lyric draft");
                await page.keyboard.press("Escape");
                await lyrics.waitFor({ state: "hidden" });
                await page.locator('[data-music-tool="remix"]').click();
                const remixDialog = page.locator('[role="dialog"]:visible').filter({ has: page.locator(".music-advanced") });
                await remixDialog.locator(".music-tool-actions button").first().click();
                const assets = page.getByRole("dialog").filter({ has: page.locator(".asset-picker-shell") });
                await checkDialog(page, assets, locale, theme, width, "audio-assets");
                const assetTabs = assets.locator('[role="tablist"]');
                assert.equal(await assetTabs.getAttribute("aria-label"), interfaceCatalogs[locale]["managedUi.73c3b722"]);
                const official = assetTabs.locator('[role="tab"]').nth(1);
                assert.equal(await official.locator("span").textContent(), interfaceCatalogs[locale]["managedUi.c4bba404"]);
                await official.click();
                await assets.locator(".asset-picker-empty").waitFor();
                await page.keyboard.press("Escape");
                await assets.waitFor({ state: "hidden" });
                assert.equal(await remixDialog.isVisible(), true, "Nested asset dialog must preserve the parent tool");
                await page.keyboard.press("Escape");
                await remixDialog.waitFor({ state: "hidden" });
            }
            assert.deepEqual(errors, [], `${locale}/${theme}: no runtime exceptions`);
            assert.deepEqual(writes, [], "Never submit a paid or persistent action");
            await context.close();
            console.log(`${locale}/${theme}: three modes + five tools checked`);
        }
    }
    const reportName = process.env.MUSIC_REDUCED_MOTION === "reduce" ? "eight-locales-reduced-results.json" : "eight-locales-results.json";
    writeFileSync(
        resolve(out, reportName),
        JSON.stringify({ passed: !issues.length, reducedMotion: process.env.MUSIC_REDUCED_MOTION || "no-preference", cases: results.length, modeChecks: results.length * modes.length, overlayChecks: overlays.length, issues, results, overlays }, null, 2),
    );
    console.log(JSON.stringify({ cases: results.length, modeChecks: results.length * modes.length, overlayChecks: overlays.length, issues }, null, 2));
    if (!diagnostic) assert.deepEqual(issues, [], "No overlap or horizontal overflow in any locale");
} finally {
    await browser.close();
}
