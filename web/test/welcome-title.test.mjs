import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("welcome entry loads configured appearance", async () => {
    let calls = 0;
    const imports = [];
    const main = source("../src/main.tsx")
        .replace(/^import .*;\r?\n/gm, "")
        .replace(/import\.meta\.env\.DEV/g, "false")
        .replace(/import\.meta\.env\.PROD/g, "true")
        .replace(/import\(/g, "loadModule(");
    vm.runInNewContext(main, {
        window: { location: { pathname: "/welcome" } },
        reportStartupLoadFailure(error) {
            throw error;
        },
        isIsolatedPrevisRepro: () => false,
        isGuestWorkspacePath: () => false,
        DEFAULT_LOCALE: "en-US",
        readLocalePreference: () => "en-US",
        loadRuntimeCatalog: () => undefined,
        preloadSupDanceLocalePack: () => undefined,
        prepareStartupInterface: () => Promise.resolve(),
        withModuleLoadPriority: (_priority, load) => load(),
        loadModule: async (name) => {
            imports.push(name);
            if (name === "@/supdance/plugins/i18n/store") return { prepareSupDanceLocales() {} };
            if (name === "@/services/appearance-bootstrap") return { bootstrapAppearance: () => calls++ };
            return { startApplication() {} };
        },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(calls, 1, "welcome entry must bootstrap appearance");
    assert.deepEqual(imports, ["@/supdance/plugins/i18n/store", "./welcome-application", "@/services/appearance-bootstrap"]);
});

test("welcome effects preserve configured SEO title", () => {
    const page = source("../src/pages/welcome/index.tsx");
    // Run the actual mount effects with inert motion/scroll listeners.
    const effects = [...page.matchAll(/useEffect\(\(\) => \{([\s\S]*?)\n    \}, \[([^\]]*)\]\);/g)].filter((match) => match[2] === "");
    assert.ok(effects.length > 0);
    for (const title of ["Custom SEO Title", "Custom Site Name"]) {
        const document = { title };
        for (const [, body] of effects) {
            vm.runInNewContext(`(() => {${body}\n})()`, {
                document,
                window: { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} },
                storyRef: { current: null },
                restorePickerFocus: { current: false },
                dialogRef: { current: null },
                setReduced() {},
                setLook() {},
                getWelcomeLook() {},
            });
        }
        assert.equal(document.title, title, "welcome must preserve appearance metadata title");
    }
});
