import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { bindManagedAboutLinks } from "@/supdance/pages/html-viewer/managed-about-links";
import { ABOUT_LEGACY_PATHS, ABOUT_PATH, canonicalizeAboutHref, canonicalizeAboutPath } from "@/supdance/pages/public-copy/routes";
import { renderAboutEntry } from "../build/about-entry";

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
