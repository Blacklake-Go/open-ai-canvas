import { ABOUT_PATH, canonicalizeAboutHref } from "../public-copy/routes";

export function bindManagedAboutLinks(document: Document, navigate: (href: string) => void): void {
    for (const link of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
        const original = link.getAttribute("href") ?? "";
        const href = canonicalizeAboutHref(original);
        if (href.split(/[?#]/, 1)[0] !== ABOUT_PATH) continue;
        if (href !== original) link.setAttribute("href", href);
        if (link.target !== "_top") continue;

        // The generic HTML sandbox cannot navigate the parent. Keep this exception scoped to About.
        link.addEventListener("click", (event) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            navigate(href);
        });
    }
}
