export function appendPublicFooterScript(document: Document, pagePath: string): void {
    const script = document.createElement("script");
    script.src = "/supdance-footer-static.js";
    script.dataset.page = pagePath;
    script.defer = true;
    document.head.append(script);
}

export function prepareManagedSiteFooter(html: string, slug: string): string {
    if (!html.includes("sd-unified-footer")) return html;
    const document = new DOMParser().parseFromString(html, "text/html");
    if (!document.querySelector("footer.sd-unified-footer")) return html;
    appendPublicFooterScript(document, "/html/" + encodeURIComponent(slug));
    return "<!doctype html>\n" + document.documentElement.outerHTML;
}

export function bindManagedSiteFooter(frame: HTMLIFrameElement): () => void {
    const origin = window.location.origin;
    const receive = (event: MessageEvent) => {
        if (event.origin !== origin || event.source !== frame.contentWindow || event.data?.type !== "supdance:managed-footer-navigation") return;
        const href: unknown = event.data.href;
        if (typeof href !== "string") return;
        const footer = frame.contentDocument?.querySelector("footer[data-public-site-footer]");
        const link = footer && Array.from(footer.querySelectorAll('a[target="_top"]')).find((anchor) => anchor.getAttribute("href") === href);
        if (!link) return;
        // Only allow links from the shared footer, including before the iframe load event.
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
