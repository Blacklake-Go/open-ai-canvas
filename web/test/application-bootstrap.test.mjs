import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";

import { isIsolatedPrevisRepro } from "../src/lib/dev-repro";

// Execute the real entry point; replace only its font, network and UI side effects.
async function prepareEntry(dev, pathname, locale = "en-US") {
    const build = await Bun.build({
        entrypoints: [fileURLToPath(new URL("../src/main.tsx", import.meta.url))],
        target: "browser",
        format: "iife",
        define: { "import.meta.env.DEV": JSON.stringify(dev), "import.meta.env.PROD": JSON.stringify(!dev) },
        plugins: [
            {
                name: "entry-side-effects",
                setup(builder) {
                    builder.onResolve(
                        {
                            filter: /^(@fontsource-variable\/|virtual:supdance-interface:common$|@\/services\/(appearance-bootstrap|api\/auth-session-prefetch)$|@\/i18n\/(runtime-catalogs|locale-preference)$|@\/supdance\/plugins\/i18n\/(locale-pack-loaders|store)$|\.\/(welcome-)?application$)/,
                        },
                        ({ path }) => ({ path, namespace: "entry-test" }),
                    );
                    builder.onLoad({ filter: /.*/, namespace: "entry-test" }, ({ path }) => {
                        if (path.startsWith("@fontsource-variable/")) return { contents: "", loader: "js" };
                        if (path === "@/services/api/auth-session-prefetch") return { contents: "export function beginAuthSessionPrefetch() { authPrefetched = true; }", loader: "js" };
                        if (path === "virtual:supdance-interface:common") {
                            return { contents: "export function prepareStartupInterface() { return translationsReady; }", loader: "js" };
                        }
                        if (path === "@/i18n/runtime-catalogs") {
                            return { contents: "export function loadRuntimeCatalog(code) { requestedCatalogs.push(code); return catalogsReady; }", loader: "js" };
                        }
                        if (path === "@/i18n/locale-preference") {
                            return { contents: "export function readLocalePreference() { return locale; }", loader: "js" };
                        }
                        if (path === "@/supdance/plugins/i18n/locale-pack-loaders") {
                            return { contents: "export function preloadSupDanceLocalePack(code) { requestedLocales.push(code); return localePackReady; }", loader: "js" };
                        }
                        if (path === "@/supdance/plugins/i18n/store") {
                            return { contents: "export function prepareSupDanceLocales(codes) { installedLocales.push(...codes); }", loader: "js" };
                        }
                        if (path === "@/services/appearance-bootstrap") {
                            return { contents: 'export function bootstrapAppearance() { events.push("appearance"); appearanceStarted(); return appearanceReady; }', loader: "js" };
                        }
                        return { contents: `export function startApplication() { events.push(${JSON.stringify(path)}); entryLoaded(); }`, loader: "js" };
                    });
                },
            },
        ],
    });
    expect(build.success).toBe(true);

    const events = [];
    const requestedLocales = [];
    const requestedCatalogs = [];
    let resolveCatalogs;
    const catalogsReady = new Promise((resolve) => (resolveCatalogs = resolve));
    if (locale === "en-US") resolveCatalogs();
    const installedLocales = [];
    let resolveTranslations;
    let resolveAppearance;
    let resolveLocalePack;
    let appearanceStarted;
    let entryLoaded;
    const translationsReady = new Promise((resolve) => (resolveTranslations = resolve));
    const localePackReady = locale === "en-US" ? Promise.resolve() : new Promise((resolve) => (resolveLocalePack = resolve));
    const appearanceReady = new Promise((resolve) => (resolveAppearance = resolve));
    const started = new Promise((resolve) => (appearanceStarted = resolve));
    const loaded = new Promise((resolve) => (entryLoaded = resolve));
    const context = {
        window: { location: { pathname } },
        events,
        locale,
        requestedLocales,
        requestedCatalogs,
        catalogsReady,
        installedLocales,
        localePackReady,
        translationsReady,
        appearanceReady,
        appearanceStarted,
        entryLoaded,
        authPrefetched: false,
    };
    runInNewContext(await build.outputs[0].text(), context);
    return { events, requestedLocales, requestedCatalogs, resolveCatalogs, installedLocales, resolveLocalePack, resolveTranslations, resolveAppearance, started, loaded, authPrefetched: context.authPrefetched };
}

test("startup requests the selected language immediately and waits for it before mounting", async () => {
    const entry = await prepareEntry(false, "/", "de-DE");
    expect(entry.authPrefetched).toBe(true);
    expect(entry.requestedLocales).toEqual(["de-DE"]);
    expect(entry.requestedCatalogs).toEqual(["en-US", "zh-CN", "de-DE"]);
    entry.resolveTranslations();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(entry.events).toEqual([]);
    entry.resolveLocalePack();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(entry.events).toEqual([]);
    entry.resolveCatalogs();
    await Promise.all([entry.started, entry.loaded]);
    expect(entry.installedLocales).toEqual(["de-DE"]);
    entry.resolveAppearance();
});

test("DEV previs lab loads without calling the appearance backend", async () => {
    const entry = await prepareEntry(true, "/dev/previs-repro");
    entry.resolveTranslations();
    await entry.loaded;
    expect(entry.events).toEqual(["./application"]);
});

for (const [dev, pathname] of [
    [false, "/dev/previs-repro"],
    [true, "/login"],
    [false, "/login"],
    [true, "/dev/previs-repro/"],
    [true, "/dev/previs-repro-other"],
]) {
    test(`appearance loads in parallel with normal startup: dev=${dev} path=${pathname}`, async () => {
        const entry = await prepareEntry(dev, pathname);
        expect(entry.authPrefetched).toBe(false);
        expect(entry.events).toEqual([]);
        entry.resolveTranslations();
        await Promise.all([entry.started, entry.loaded]);
        expect(entry.events.sort()).toEqual(["./application", "appearance"]);
        entry.resolveAppearance();
    });
}

for (const pathname of ["/welcome", "/welcome/"]) {
    test(`public film entry remains independent: ${pathname}`, async () => {
        const entry = await prepareEntry(false, pathname);
        entry.resolveTranslations();
        await Promise.all([entry.started, entry.loaded]);
        // 欢迎页沿用站点外观（#683），但外观请求不阻塞欢迎页入口加载。
        expect(entry.events.sort()).toEqual(["./welcome-application", "appearance"]);
        entry.resolveAppearance();
    });
}

test("provider isolation shares the exact DEV-only route boundary", () => {
    expect(isIsolatedPrevisRepro(true, "/dev/previs-repro")).toBe(true);
    expect(isIsolatedPrevisRepro(false, "/dev/previs-repro")).toBe(false);
    for (const path of ["/", "/login", "/dev/previs-repro/", "/dev/previs-repro-other"]) {
        expect(isIsolatedPrevisRepro(true, path)).toBe(false);
    }
});
