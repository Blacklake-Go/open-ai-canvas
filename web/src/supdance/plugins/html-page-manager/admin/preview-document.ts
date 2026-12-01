import content from "../../../../../public/supdance-footer-content.json";
import { isPublicFooterVisible, renderPublicFooter } from "../../../../../public/supdance-footer-view.js";
import { bindPublicHeaderMenu, findAuthoredPageChrome, hideAuthoredElement, isPublicHeaderVisible, renderPublicHeader } from "../../../../../public/supdance-header-view.js";
import type { HtmlSiteFooterConfig } from "../types";

interface ChromePreview {
    config: HtmlSiteFooterConfig;
    locale: string;
    path: string;
    origin: string;
}

/** Build an isolated preview without changing stored or exported HTML. */
export function buildPreviewDocument(html: string, theme: "light" | "dark", chrome?: ChromePreview): string {
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.documentElement.dataset.theme = theme;
    doc.documentElement.style.colorScheme = theme;
    // Opaque-origin frames use transient storage for template theme controls.
    // No host cookies or persistent browser storage are exposed to page scripts.
    const bootstrap = doc.createElement("script");
    bootstrap.textContent = `(() => {
        for (const name of ["localStorage", "sessionStorage"]) {
            const values = new Map();
            Object.defineProperty(window, name, { configurable: true, value: {
                get length() { return values.size; },
                key(index) { return [...values.keys()][index] ?? null; },
                getItem(key) { return values.get(String(key)) ?? null; },
                setItem(key, value) { values.set(String(key), String(value)); },
                removeItem(key) { values.delete(String(key)); },
                clear() { values.clear(); }
            }});
        }
    })();`;
    doc.head.prepend(bootstrap);
    if (chrome) {
        const { config, locale, path, origin } = chrome;
        const authored = findAuthoredPageChrome(doc, path);
        const headerVisible = isPublicHeaderVisible(config, path);
        const keepAboutHeader = path === "/about" && authored.header && headerVisible;
        hideAuthoredElement(authored.footer);
        if (!keepAboutHeader) {
            hideAuthoredElement(authored.header);
            hideAuthoredElement(authored.aboutDrawer);
        }
        function addStyles(path: string) {
            const stylesheet = doc.createElement("link");
            stylesheet.rel = "stylesheet";
            stylesheet.href = new URL(path, origin).href;
            doc.head.append(stylesheet);
        }
        if (headerVisible && !keepAboutHeader) {
            const header = doc.createElement("header");
            header.className = "sd-public-header";
            renderPublicHeader(header, content, config, locale, path, { embedded: true, assetOrigin: origin, theme });
            addStyles("/supdance-header.css");
            doc.body.prepend(header);
            const menu = doc.createElement("script");
            menu.textContent = `(${bindPublicHeaderMenu.toString()})(document.querySelector("[data-public-site-header]"));`;
            doc.body.append(menu);
        }
        if (isPublicFooterVisible(config, path)) {
            const footer = doc.createElement("footer");
            footer.className = "supdance-site-footer";
            renderPublicFooter(footer, content, config, locale, { embedded: true, assetOrigin: origin });
            addStyles("/supdance-footer-static.css");
            doc.body.append(footer);
        }
    }
    return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
}
