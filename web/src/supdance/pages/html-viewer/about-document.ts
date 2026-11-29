import { useEffect } from "react";
import { ABOUT_CANONICAL_URL, ABOUT_PATH, canonicalizeAboutPath } from "../public-copy/routes";
import interactionStyles from "./about-interactions.css?raw";

export function prepareAboutDocument(html: string, origin: string): string {
    const document = new DOMParser().parseFromString(html, "text/html");
    const base = new URL("/", origin);
    const baseElement = document.querySelector("base");
    if (baseElement) {
        baseElement.href = base.href;
        baseElement.removeAttribute("target");
    }

    for (const link of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
        const href = link.getAttribute("href")?.trim();
        if (!href) continue;

        let url: URL;
        try {
            url = new URL(href, href.startsWith("#") ? new URL(ABOUT_PATH, base) : base);
        } catch {
            link.removeAttribute("href");
            continue;
        }

        if (url.protocol === "mailto:") {
            link.target = "_top";
            continue;
        }
        if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) {
            link.removeAttribute("href");
            continue;
        }

        const isMainSite = url.origin === origin || url.host === "www.supdance.com" || url.host === "supdance.com";
        if (isMainSite) {
            const path = canonicalizeAboutPath(url.pathname);
            link.href = path + url.search + url.hash;
            link.target = "_top";
            if (href.startsWith("#") && url.hash) link.dataset.aboutSection = url.hash;
        } else {
            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
        }
    }

    const styles = document.createElement("style");
    styles.textContent = interactionStyles;
    document.head.append(styles);
    if (document.querySelector(".site-footer")) {
        const footerScript = document.createElement("script");
        footerScript.src = "/supdance-footer-static.js";
        footerScript.dataset.page = ABOUT_PATH;
        footerScript.defer = true;
        document.head.append(footerScript);
    }
    return "<!doctype html>\n" + document.documentElement.outerHTML;
}

export function scrollAboutSection(document: Document, hash: string): void {
    if (!hash) {
        document.defaultView?.scrollTo(0, 0);
        return;
    }
    try {
        document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
    } catch {
        // A malformed percent escape cannot identify a section.
    }
}

export function bindAboutInteractions(document: Document): () => void {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const language = document.getElementById("lang-trigger");
    const menu = document.getElementById("mobile-menu-btn");
    menu?.setAttribute("aria-controls", "mobile-drawer");

    document.addEventListener(
        "click",
        (event) => {
            const target = event.target as Element | null;
            if (target?.closest(".language-menu-option")) language?.focus();
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const section = target?.closest<HTMLAnchorElement>("a[data-about-section]")?.dataset.aboutSection;
            if (!section) return;
            event.preventDefault();
            if (window.location.hash === section) scrollAboutSection(document, section);
            else window.location.hash = section;
        },
        options,
    );

    document.addEventListener(
        "keydown",
        (event) => {
            if (event.key === "Escape" && !event.defaultPrevented && menu?.getAttribute("aria-expanded") === "true" && language?.getAttribute("aria-expanded") !== "true") {
                menu.click();
                menu.focus();
            }

            const target = event.target as Element | null;
            if (!target?.matches(".suite-tab, .language-menu-option")) return;
            const tab = target.matches(".suite-tab");
            const items = Array.from(document.querySelectorAll<HTMLButtonElement>(tab ? ".suite-tab" : ".language-menu-option"));
            const index = items.indexOf(target as HTMLButtonElement);
            const previous = event.key === (tab ? "ArrowLeft" : "ArrowUp");
            const next = event.key === (tab ? "ArrowRight" : "ArrowDown");
            if (!previous && !next && event.key !== "Home" && event.key !== "End") return;
            event.preventDefault();
            const offset = previous ? -1 : 1;
            const selected = items[event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (index + offset + items.length) % items.length];
            selected?.focus();
            if (tab) selected?.click();
        },
        { ...options, capture: true },
    );

    return () => controller.abort();
}

export function useAboutCanonical(active: boolean): void {
    useEffect(() => {
        if (!active) return;
        const tags = [
            [document.querySelector('link[rel="canonical"]'), "href"],
            [document.querySelector('meta[property="og:url"]'), "content"],
        ] as const;
        const previous = tags.map(([tag, attribute]) => {
            const value = tag?.getAttribute(attribute);
            tag?.setAttribute(attribute, ABOUT_CANONICAL_URL);
            return value;
        });
        return () => {
            tags.forEach(([tag, attribute], index) => {
                if (tag?.getAttribute(attribute) !== ABOUT_CANONICAL_URL) return;
                const value = previous[index];
                if (value == null) tag.removeAttribute(attribute);
                else tag.setAttribute(attribute, value);
            });
        };
    }, [active]);
}
