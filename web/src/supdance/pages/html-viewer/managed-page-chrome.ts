import { matchAppLocale } from "@/i18n/locales";
import { useLocaleStore } from "@/stores/use-locale-store";

const directHtmlPages = new Set(["about", "terms", "privacy", "aup", "legal"]);

export function getManagedPublicPagePath(slug: string): string {
    return directHtmlPages.has(slug) ? "/" + slug : "/html/" + encodeURIComponent(slug);
}

export function appendPublicChromeScript(document: Document, pagePath: string, origin: string): void {
    const script = document.createElement("script");
    script.src = new URL("/supdance-footer-static.js", origin).href;
    script.dataset.page = pagePath;
    script.dataset.supdanceChromeBridge = "";
    script.defer = true;
    document.head.append(script);
}

export function prepareManagedPageChrome(html: string, slug: string, origin: string): string {
    const document = new DOMParser().parseFromString(html, "text/html");
    appendPublicChromeScript(document, getManagedPublicPagePath(slug), origin);
    return "<!doctype html>\n" + document.documentElement.outerHTML;
}

export function bindManagedPageChrome(frame: HTMLIFrameElement): () => void {
    const origin = window.location.origin;
    const receive = (event: MessageEvent) => {
        if (event.origin !== origin || event.source !== frame.contentWindow || frame.contentDocument?.URL !== "about:srcdoc") return;
        if (event.data?.type === "supdance:managed-chrome-language") {
            const locale = typeof event.data.locale === "string" && matchAppLocale(event.data.locale);
            if (!locale || !frame.contentDocument.querySelector("[data-public-site-header]")) return;
            const url = new URL(window.location.href);
            url.searchParams.set("lang", locale);
            useLocaleStore.getState().setLocale(locale);
            window.location.assign(url.href);
            return;
        }
        if (event.data?.type !== "supdance:managed-chrome-navigation") return;
        const href: unknown = event.data.href;
        if (typeof href !== "string") return;
        const links = frame.contentDocument.querySelectorAll(':is([data-public-site-header], [data-public-site-footer]) a[target="_top"]');
        const link = Array.from(links).some((anchor) => anchor.getAttribute("href") === href);
        if (!link) return;
        // A verified chrome link can navigate before other document resources finish loading.
        try {
            const url = new URL(href, origin);
            if ((href.startsWith("/") && url.origin === origin) || (url.protocol === "mailto:" && /^mailto:[^\s]+@[^\s]+$/.test(href))) window.location.assign(url.href);
        } catch {
            // Ignore malformed destinations.
        }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
}
