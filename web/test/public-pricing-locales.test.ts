import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { Window } from "happy-dom";
import { SUPPORTED_LOCALES } from "../src/i18n/locales";
import { HTML_ADMIN_I18N_ENTRIES } from "../src/supdance/plugins/i18n/locales/html-admin";
import footerContent from "../public/supdance-footer-content.json";

const html = readFileSync(new URL("../public/pricing.html", import.meta.url), "utf8");
const script = readFileSync(new URL("../public/pricing-i18n.js", import.meta.url), "utf8");
const footerEnhancement = readFileSync(new URL("../public/supdance-footer-static.js", import.meta.url), "utf8");

test("the unified footer adds localized discovery links and shows video channels before chat", async () => {
    const window = new Window({ url: "https://example.com/pricing.html?lang=ja-JP" });
    try {
        window.document.write(html);
        window.document.documentElement.lang = "ja-JP";
        const footer = window.document.getElementById("supdance-about-footer")!;
        const { promise, resolve } = Promise.withResolvers<void>();
        const observer = new window.MutationObserver(() => {
            if (footer.querySelector('[data-footer-discovery="mcp"]')) {
                observer.disconnect();
                resolve();
            }
        });
        observer.observe(footer, { childList: true, subtree: true });
        Object.defineProperty(window.document, "currentScript", { value: window.document.querySelector('script[src="/supdance-footer-static.js"]') });
        runInNewContext(footerEnhancement, {
            document: window.document,
            location: window.location,
            MutationObserver: window.MutationObserver,
            URL,
            fetch: async (url: string) => ({
                ok: true,
                json: async () =>
                    url.endsWith(".json")
                        ? footerContent
                        : {
                              data: {
                                  siteFooter: {
                                      brandSlogan: "Custom brand",
                                      socialLinks: [
                                          { id: "qq", name: "QQ", href: "https://qm.qq.com/q/example" },
                                          { id: "x", name: "X", href: "https://x.com/example" },
                                      ],
                                  },
                              },
                          },
            }),
        });
        await promise;
        expect(footer.querySelector("#sd-ft-brand-slogan")?.textContent).toBe("Custom brand");
        expect(footer.querySelectorAll("[data-footer-link-section]")).toHaveLength(8);
        expect(footer.querySelector("#sd-ft-social-list")?.closest("[data-footer-link-section]")).toBeNull();
        expect([...footer.querySelectorAll(".sd-col-heading")].map((heading) => heading.textContent)).toEqual([footerContent.copy["ja-JP"].studio, footerContent.copy["ja-JP"].production, footerContent.copy["ja-JP"].support]);
        const catalogue = footer.querySelector('[data-footer-discovery="models"]')!;
        expect(catalogue.querySelector(":scope > h2")).toBeNull();
        const featuredColumns = [...catalogue.querySelectorAll("[data-footer-model-column]")];
        expect(featuredColumns.map((column) => [...column.querySelectorAll("[data-model-category] > h2")].map((item) => item.textContent))).toEqual([
            ["画像モデル", "動画モデル"],
            ["テキストモデル", "音楽モデル"],
        ]);
        const categories = featuredColumns.flatMap((column) => [...column.querySelectorAll("[data-model-category]")]);
        const featuredModels = categories.map((category) => [...category.querySelectorAll("[data-featured-model]")].map((model) => model.textContent));
        expect(featuredModels).toEqual(Object.values(footerContent.modelColumns).flatMap((categories) => categories.map((category) => footerContent.models.find((model) => model.category === category)?.featured)));
        for (const category of categories) {
            const details = category.querySelector("details[data-footer-all-models]")!;
            expect(details.hasAttribute("open")).toBe(false);
            expect(details.querySelector("summary")?.textContent).toBe("その他のモデル");
        }
        for (const brand of catalogue.querySelectorAll("[data-model-brand]")) {
            expect(brand.querySelectorAll("ul > li").length).toBeLessThanOrEqual(5);
        }
        expect(catalogue.querySelector('[data-model-category="music"] details')?.textContent).toContain("MiniMax Music 2.5");
        expect([...footer.querySelectorAll("#sd-ft-social-list [data-social]")].map((item) => item.getAttribute("data-social"))).toEqual(["x", "wechat-channels", "qq"]);
        expect(footer.querySelector('[data-social="wechat-channels"]')?.tagName).toBe("SPAN");
        expect(footer.querySelectorAll('[data-footer-discovery="mcp"] a')).toHaveLength(9);
        expect(footer.querySelector('[data-footer-discovery="mcp"] h3')).toBeNull();
    } finally {
        await window.happyDOM.close();
    }
});

test("standalone pricing renders the saved social URLs and brand symbols", async () => {
    const window = new Window({ url: "https://example.com/pricing.html" });
    try {
        window.document.write(html);
        const footerScript = [...window.document.scripts].find((candidate) => candidate.textContent?.includes("/site-footer"))!.textContent!;
        const socialLinks = [
            { id: "threads", name: "Threads", handle: "@updated", href: "https://www.threads.com/@updated" },
            { id: "discord", name: "Discord", handle: "", href: "https://discord.gg/example" },
            { id: "reddit", name: "Reddit", handle: "r/Supdance_ai", href: "https://www.reddit.com/r/Supdance_ai/" },
            { id: "x", name: "X", handle: "", href: "" },
            { id: "youtube", name: "YouTube", handle: "", href: "data:text/html,invalid" },
        ];
        const { promise, resolve } = Promise.withResolvers<void>();
        window.document.addEventListener("supdance:footer-config-applied", () => resolve());
        runInNewContext(footerScript, {
            document: window.document,
            Event: window.Event,
            URL,
            fetch: async () => ({ ok: true, json: async () => ({ data: { siteFooter: { socialLinks } } }) }),
        });
        await promise;
        const anchors = [...window.document.querySelectorAll("#sd-ft-social-list a")];
        expect(anchors.map((anchor) => anchor.getAttribute("href"))).toEqual(socialLinks.slice(0, 3).map(({ href }) => href));
        expect(anchors.map((anchor) => anchor.querySelector("use")?.getAttribute("href"))).toEqual(socialLinks.slice(0, 3).map(({ id }) => "/supdance-social-icons.svg#" + id));
        expect(anchors.map((anchor) => anchor.getAttribute("aria-label"))).toEqual(["Threads (@updated)", "Discord", "Reddit (r/Supdance_ai)"]);
    } finally {
        await window.happyDOM.close();
    }
});

describe("standalone pricing native languages", () => {
    test("a first visit uses English even with a Chinese browser preference", async () => {
        const window = new Window({ url: "https://example.com/pricing.html" });
        try {
            window.document.write(html);
            expect(window.document.documentElement.lang).toBe("en-US");
            expect(window.document.querySelector("h1")!.textContent!.trim()).toBe("SupDance ONE Pricing");
            expect(window.document.querySelector("main")!.textContent).not.toMatch(/\p{Script=Han}/u);
            expect((window.document.getElementById("language-select") as unknown as HTMLSelectElement).value).toBe("en-US");
            runInNewContext(script, {
                document: window.document,
                NodeFilter: window.NodeFilter,
                localStorage: window.localStorage,
                URLSearchParams,
                location: window.location,
                navigator: { languages: ["zh-CN"] },
            });
            expect(window.document.documentElement.lang).toBe("en-US");
            expect(window.document.title).toContain("Pricing");
        } finally {
            await window.happyDOM.close();
        }
    });
    test("deep links follow language changes even when storage is restricted", async () => {
        const window = new Window({ url: "https://example.com/pricing.html?lang=fr-FR&from=footer#models" });
        try {
            window.document.write(html);
            runInNewContext(script, {
                document: window.document,
                NodeFilter: window.NodeFilter,
                localStorage: {
                    getItem() {
                        throw new Error("blocked");
                    },
                    setItem() {
                        throw new Error("blocked");
                    },
                },
                URL,
                URLSearchParams,
                location: window.location,
                history: window.history,
                navigator: { languages: ["zh-CN"] },
            });
            expect(window.document.documentElement.lang).toBe("fr-FR");
            const selector = window.document.getElementById("language-select") as unknown as HTMLSelectElement;
            selector.value = "es-ES";
            selector.dispatchEvent(new window.Event("change"));
            expect(window.document.documentElement.lang).toBe("es-ES");
            expect(window.location.search).toBe("?lang=es-ES&from=footer");
            expect(window.location.hash).toBe("#models");
        } finally {
            await window.happyDOM.close();
        }
    });
    for (const { code } of SUPPORTED_LOCALES) {
        test(`${code} translates the real page without changing model identifiers or monetary cells`, async () => {
            const window = new Window({ url: "http://localhost/pricing.html" });
            try {
                window.document.write(html);
                const selector = window.document.getElementById("language-select") as unknown as HTMLSelectElement;
                expect(Array.from(selector.options, (option) => option.value)).toEqual(SUPPORTED_LOCALES.map((locale) => locale.code));
                const cells = [...window.document.querySelectorAll("td")];
                const original = cells.map((cell) => cell.textContent);
                const localizedCells = cells.map((cell) => cell.innerHTML.includes("<!--pricing-source:"));
                window.localStorage.setItem("yingce:locale", JSON.stringify({ state: { locale: code }, version: 0 }));
                runInNewContext(script, {
                    document: window.document,
                    NodeFilter: window.NodeFilter,
                    localStorage: window.localStorage,
                    URLSearchParams,
                    location: { search: "" },
                    navigator: { languages: ["zh-CN"] },
                });
                expect(window.document.documentElement.lang).toBe(code);
                expect(selector.value).toBe(code);
                expect(window.document.querySelector("h1")!.textContent).toContain("SupDance ONE");
                for (const [id, key] of [
                    ["sd-ft-brand-slogan", "public.footer.brand_slogan"],
                    ["sd-ft-brand-vision", "public.footer.brand_vision"],
                    ["sd-ft-social-label", "public.footer.official_channels"],
                ]) {
                    const entry = HTML_ADMIN_I18N_ENTRIES.find((item) => item.key === key)!;
                    const element = window.document.getElementById(id)!;
                    expect(element.textContent).toBe(entry.translations[code]);
                    // The real page applies server footer settings after the initial render.
                    element.textContent = entry.sourceText;
                    window.document.dispatchEvent(new window.Event("supdance:footer-config-applied"));
                    expect(element.textContent).toBe(entry.translations[code]);
                }
                for (let index = 0; index < cells.length; index++) {
                    if (!localizedCells[index]) expect(cells[index]?.textContent).toBe(original[index]);
                }
                if (["en-US", "fr-FR", "de-DE", "ko-KR"].includes(code)) {
                    const walker = window.document.createTreeWalker(window.document.body, window.NodeFilter.SHOW_TEXT);
                    const leftovers: string[] = [];
                    while (walker.nextNode()) {
                        const node = walker.currentNode;
                        if (node.parentElement?.closest("main, header") && !node.parentElement.closest("select, script, style") && /\p{Script=Han}/u.test(node.nodeValue || "")) leftovers.push(node.nodeValue || "");
                    }
                    expect(leftovers).toEqual([]);
                }
                selector.value = "zh-CN";
                selector.dispatchEvent(new window.Event("change"));
                expect(window.document.querySelector("h1")!.textContent).toContain("价目表");
                selector.value = "en-US";
                selector.dispatchEvent(new window.Event("change"));
                expect(cells.map((cell) => cell.textContent)).toEqual(original);
                const registration = window.document.getElementById("sd-ft-icp")!;
                registration.textContent = "备案编号：沪ICP备2026050086号-2";
                window.document.dispatchEvent(new window.Event("supdance:footer-config-applied"));
                expect(registration.textContent).toBe("ICP registration · 沪ICP备2026050086号-2");
                selector.value = "fr-FR";
                selector.dispatchEvent(new window.Event("change"));
                expect(registration.textContent).toBe("Enregistrement ICP · 沪ICP备2026050086号-2");
                const customVision = "工作室自定义介绍 — preserve my wording";
                window.document.getElementById("sd-ft-brand-vision")!.textContent = customVision;
                window.document.dispatchEvent(new window.Event("supdance:footer-config-applied"));
                selector.value = code;
                selector.dispatchEvent(new window.Event("change"));
                expect(window.document.getElementById("sd-ft-brand-vision")!.textContent).toBe(customVision);
            } finally {
                await window.happyDOM.close();
            }
        });
    }
});
