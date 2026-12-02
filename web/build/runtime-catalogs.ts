import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import type { Plugin } from "vite";
import { DEFAULT_LOCALE } from "../src/i18n/locales";
import type { LocaleCatalog } from "../src/i18n/runtime-catalogs";

const run = promisify(execFile);

export function runtimeCatalogAssets(): Plugin {
    const paths = new Map<string, string>();
    let root: string;
    let base: string;
    return {
        name: "supdance-runtime-catalogs",
        apply: "build",
        enforce: "pre",
        configResolved(config) {
            root = config.root;
            base = config.base;
        },
        async buildStart() {
            // Bun uses the application's tsconfig paths when reading the authoring catalogs.
            const { stdout } = await run("bun", [resolve(root, "build/read-runtime-catalogs.ts")], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
            const catalogs = JSON.parse(stdout) as Record<string, LocaleCatalog>;
            for (const [code, catalog] of Object.entries(catalogs)) {
                const source = JSON.stringify(catalog);
                const hash = createHash("sha256").update(source).digest("hex").slice(0, 16);
                const fileName = `assets/catalog-${code}-${hash}.json`;
                paths.set(code, fileName);
                this.emitFile({ type: "asset", fileName, source });
            }
        },
        transformIndexHtml: {
            order: "post",
            handler() {
                return [DEFAULT_LOCALE, "zh-CN"].map((locale) => ({
                    tag: "link",
                    attrs: { rel: "preload", as: "fetch", crossorigin: "anonymous", href: base + paths.get(locale) },
                    injectTo: "head-prepend",
                }));
            },
        },
        transform(_source, id) {
            if (!id.replaceAll("\\", "/").endsWith("/src/i18n/runtime-catalogs.ts")) return;
            const urls = Object.fromEntries(paths);
            return `
                import { PageResourceError } from "@/lib/module-preload";
                const paths = ${JSON.stringify(urls)};
                const pending = new Map();
                export const runtimeCatalogs = Object.create(null);
                export function loadRuntimeCatalog(locale) {
                    if (runtimeCatalogs[locale]) return;
                    if (pending.has(locale)) return pending.get(locale);
                    const url = new URL(import.meta.env.BASE_URL + paths[locale], document.baseURI);
                    const download = fetch(url, { signal: AbortSignal.timeout(10000) }).then(async (response) => {
                        if (!response.ok) throw new PageResourceError(url.href, \`Could not load the \${locale} catalog\`, response.status);
                        runtimeCatalogs[locale] = await response.json();
                    }).finally(() => pending.delete(locale));
                    pending.set(locale, download);
                    return download;
                }
            `;
        },
    };
}
