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

export function bindManagedSiteFooter(document: Document, navigate: (href: string) => void): void {
    document.addEventListener("click", (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>('footer[data-public-site-footer] a[target="_top"]');
        const href = anchor?.getAttribute("href") ?? "";
        // Let the shared footer navigate without granting the author document top-navigation.
        const origin = window.location.origin;
        const internal = href.startsWith("/") && URL.canParse(href, origin) && new URL(href, origin).origin === origin;
        if (!internal && !/^mailto:[^\s]+@[^\s]+$/.test(href)) return;
        event.preventDefault();
        navigate(href);
    });
}
