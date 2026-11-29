export const ABOUT_PATH = "/about";
export const ABOUT_CANONICAL_URL = `https://www.supdance.com${ABOUT_PATH}`;
export const ABOUT_LEGACY_PATHS = ["/html/about", "/p/about", "/about.html"] as const;

export function canonicalizeAboutPath(pathname: string): string {
    const normalized = pathname.toLowerCase().replace(/\/+$/, "");
    return normalized === ABOUT_PATH || ABOUT_LEGACY_PATHS.some((path) => path === normalized) ? ABOUT_PATH : pathname;
}

export function canonicalizeAboutHref(href: string): string {
    const match = /^(?:(?:https?:)?\/\/(?:www\.)?supdance\.com)?(\/(?!\/)[^?#]*)(.*)$/i.exec(href.trim());
    if (!match || canonicalizeAboutPath(match[1]) !== ABOUT_PATH) return href;
    return ABOUT_PATH + match[2];
}
