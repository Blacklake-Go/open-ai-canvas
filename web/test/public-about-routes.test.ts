import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Window } from "happy-dom";
import { bindManagedAboutLinks } from "@/supdance/pages/html-viewer/managed-about-links";
import { ABOUT_LEGACY_PATHS, ABOUT_PATH, canonicalizeAboutHref, canonicalizeAboutPath } from "@/supdance/pages/public-copy/routes";
import { renderAboutEntry } from "../build/about-entry";

test("release guard rejects stale HTML, missing assets and incomplete build manifests", () => {
    const root = mkdtempSync(join(tmpdir(), "about-entry-guard-"));
    const index =
        '<link rel="canonical" href="https://www.supdance.com/">\n<meta property="og:url" content="https://www.supdance.com/">\n<script type="module" crossorigin src="/assets/index-fresh.js"></script>\n<div id="root"></div>\n<section id="boot-recovery" role="status"></section>';
    const verifyScript = new URL("../../scripts/verify-about-web-entries.sh", import.meta.url).pathname;
    const verify = (...args: string[]) => Bun.spawnSync(["sh", verifyScript, root, ...args]);
    try {
        writeFileSync(join(root, "index.html"), index);
        const about = join(root, "_about-entry.html");
        expect(verify().exitCode).toBe(1);
        writeFileSync(about, renderAboutEntry(index).replace("index-fresh.js", "index-stale.js"));
        expect(verify().stderr.toString()).toContain("entries must differ only");
        writeFileSync(about, renderAboutEntry(index));
        expect(verify().stderr.toString()).toContain("missing asset");
        mkdirSync(join(root, "assets"));
        writeFileSync(join(root, "assets/index-fresh.js"), "export {};");
        expect(verify().exitCode).toBe(0);
        const manifest = join(root, "assets.sha256");
        const hash = "a".repeat(64);
        writeFileSync(manifest, `${hash}  assets/index-stale.js\n`);
        expect(verify(root, manifest).stderr.toString()).toContain("asset not in build manifest");
        const chunk = "vendor-antd~application~user-layout-A1b2.js";
        writeFileSync(join(root, "assets", chunk), "export {};");
        const withVendor = `${index}\n<link rel="modulepreload" crossorigin href="/assets/${chunk}">`;
        writeFileSync(join(root, "index.html"), withVendor);
        writeFileSync(about, renderAboutEntry(withVendor));
        const validManifest = `${hash}  assets/index-fresh.js\n${hash}  assets/${chunk}\n`;
        writeFileSync(manifest, validManifest);
        expect(verify(root, manifest).exitCode).toBe(0);
        writeFileSync(manifest, `${validManifest}${hash}  assets/../index.html\n`);
        expect(verify(root, manifest).stderr.toString()).toContain("invalid build asset manifest");
        writeFileSync(manifest, validManifest);
        const staleInline = `${index}\n<script>const preloads = ["assets/index-stale.js"];</script>`;
        writeFileSync(join(root, "index.html"), staleInline);
        writeFileSync(about, renderAboutEntry(staleInline));
        expect(verify(root, manifest).stderr.toString()).toContain("missing asset: /assets/index-stale.js");
        writeFileSync(join(root, "assets/index-stale.js"), "export {};");
        expect(verify(root, manifest).stderr.toString()).toContain("asset not in build manifest: /assets/index-stale.js");
        for (const [legacy, diagnostic] of [
            [`${index}\n<div data-home-start></div>`, "retired startup draft screen"],
            [`${index}\n<div data-home-first-screen></div>`, "retired startup draft screen"],
            [`${index}\n<div>Talk through your ideas with SupDance</div>`, "retired startup draft screen"],
            [index.replace('<div id="root"></div>', '<div id="root">Placeholder</div>'), "empty application mount"],
            [index.replace('id="boot-recovery"', 'id="old-notice"'), "missing the startup recovery notice"],
        ]) {
            writeFileSync(join(root, "index.html"), legacy);
            writeFileSync(about, renderAboutEntry(legacy));
            expect(verify(root, manifest).stderr.toString()).toContain(diagnostic);
        }
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test("all old public About routes point to the same page", () => {
    expect(ABOUT_LEGACY_PATHS).toEqual(["/html/about", "/p/about", "/about.html"]);
    for (const path of ABOUT_LEGACY_PATHS) {
        expect(canonicalizeAboutPath(path)).toBe(ABOUT_PATH);
        expect(canonicalizeAboutPath(path.toUpperCase() + "/")).toBe(ABOUT_PATH);
    }
    expect(canonicalizeAboutPath("/about/")).toBe(ABOUT_PATH);
    expect(canonicalizeAboutPath(ABOUT_PATH)).toBe(ABOUT_PATH);
    expect(canonicalizeAboutPath("/html/about/team")).toBe("/html/about/team");
});

test("stored About links keep queries and anchors without rewriting other hosts", () => {
    const suffix = "?lang=ja-JP&utm_source=footer#architecture";
    expect(canonicalizeAboutHref("/p/about" + suffix)).toBe(ABOUT_PATH + suffix);
    expect(canonicalizeAboutHref("https://www.supdance.com/about.html/" + suffix)).toBe(ABOUT_PATH + suffix);
    expect(canonicalizeAboutHref("  /html/about" + suffix + "  ")).toBe(ABOUT_PATH + suffix);
    expect(canonicalizeAboutHref("//supdance.com/html/about" + suffix)).toBe(ABOUT_PATH + suffix);
    for (const href of ["https://one.supdance.com/zh/about#models", "//one.supdance.com/about", "https://www.supdance.com.example/about", "/html/about/team"]) {
        expect(canonicalizeAboutHref(href)).toBe(href);
    }
});

test("the About HTML response advertises the canonical page without requiring JavaScript", async () => {
    const indexHtml = await Bun.file(new URL("../index.html", import.meta.url)).text();
    const aboutHtml = renderAboutEntry(indexHtml);
    expect(aboutHtml).toContain('<link rel="canonical" href="https://www.supdance.com/about"');
    expect(aboutHtml).toContain('<meta property="og:url" content="https://www.supdance.com/about"');
});

test("the About entry uses the same compiled frontend as the other public pages", () => {
    const indexHtml = [
        '<link rel="canonical" href="https://www.supdance.com/">',
        '<meta property="og:url" content="https://www.supdance.com/">',
        '<script type="module" crossorigin src="/assets/index-release.js"></script>',
        '<link rel="modulepreload" crossorigin href="/assets/router-release.js">',
    ].join("\n");
    expect(renderAboutEntry(indexHtml)).toBe(indexHtml.replaceAll('https://www.supdance.com/"', 'https://www.supdance.com/about"'));
});

test("managed pages open legacy About links at the canonical top-level address", async () => {
    const window = new Window({ url: "https://www.supdance.com/html/refund" });
    try {
        window.document.body.innerHTML = '<a href="https://www.supdance.com/html/about?lang=de-DE#suite" target="_top">About</a><a href="/terms" target="_top">Terms</a>';
        const [about, terms] = window.document.querySelectorAll("a");
        const visited: string[] = [];
        bindManagedAboutLinks(window.document as unknown as Document, (href) => visited.push(href));
        expect(about.getAttribute("href")).toBe("/about?lang=de-DE#suite");
        expect(terms.getAttribute("href")).toBe("/terms");
        about.click();
        expect(visited).toEqual(["/about?lang=de-DE#suite"]);
    } finally {
        await window.happyDOM.close();
    }
});
