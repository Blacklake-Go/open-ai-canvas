import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { ABOUT_CANONICAL_URL } from "../src/supdance/pages/public-copy/routes";

export function renderAboutEntry(indexHtml: string): string {
    return indexHtml
        .replace(/(<link rel="canonical" href=")[^"]+/, `$1${ABOUT_CANONICAL_URL}`)
        .replace(/(<meta property="og:url" content=")[^"]+/, `$1${ABOUT_CANONICAL_URL}`);
}

export function aboutEntry(): Plugin {
    return {
        name: "supdance-about-entry",
        apply: "build",
        writeBundle(options) {
            if (!options.dir) return;
            const indexHtml = readFileSync(resolve(options.dir, "index.html"), "utf8");
            writeFileSync(resolve(options.dir, "_about-entry.html"), renderAboutEntry(indexHtml));
        },
    };
}
