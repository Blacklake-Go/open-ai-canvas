export const defaultHeaderLinks = [
    { label: "", href: "/legal" },
    { label: "", href: "/terms" },
    { label: "", href: "/privacy" },
    { label: "", href: "/aup" },
    { label: "", href: "/html/refund" },
    { label: "", href: "/mcp" },
    { label: "", href: "/pricing.html" },
    { label: "", href: "/about" },
];

const languageNames = {
    "en-US": "English",
    "zh-CN": "简体中文",
    "zh-TW": "繁體中文",
    "es-ES": "Español",
    "fr-FR": "Français",
    "de-DE": "Deutsch",
    "ja-JP": "日本語",
    "ko-KR": "한국어",
};

const controls = {
    "en-US": ["Navigation", "Language", "Dark mode"],
    "zh-CN": ["导航", "语言", "深色模式"],
    "zh-TW": ["導覽", "語言", "深色模式"],
    "es-ES": ["Navegación", "Idioma", "Modo oscuro"],
    "fr-FR": ["Navigation", "Langue", "Mode sombre"],
    "de-DE": ["Navigation", "Sprache", "Dunkler Modus"],
    "ja-JP": ["ナビゲーション", "言語", "ダークモード"],
    "ko-KR": ["탐색", "언어", "다크 모드"],
};

export function isPublicHeaderVisible(config, pagePath) {
    return config.header?.enabled !== false && !config.sitePages?.some((page) => page.path === pagePath && page.showHeader === false);
}

export function findAuthoredPageChrome(document, pagePath) {
    const header =
        document.querySelector("[data-site-header], header.site-header") ?? Array.from(document.querySelectorAll("header")).find((node) => !node.closest("main, aside, article, section") && (pagePath === "/pricing.html" || !node.querySelector("h1")));
    const footer = document.querySelector("[data-site-footer], footer.site-footer, footer#supdance-about-footer, footer.sd-unified-footer, body > footer");
    return { header, footer, aboutDrawer: pagePath === "/about" ? document.getElementById("mobile-drawer") : null };
}

export function hideAuthoredElement(node) {
    if (!node) return;
    node.hidden = true;
    node.style.display = "none";
}

export function bindPublicHeaderMenu(header) {
    const menu = header?.querySelector(".sd-public-header-menu");
    if (!menu) return;
    const setMenuOpen = (open) => {
        header.toggleAttribute("data-menu-open", open);
        menu.setAttribute("aria-expanded", String(open));
    };
    menu.addEventListener("click", () => setMenuOpen(!header.hasAttribute("data-menu-open")));
    header.querySelector(".sd-public-header-inner")?.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && header.hasAttribute("data-menu-open")) {
            setMenuOpen(false);
            menu.focus();
        }
    });
}

export function publicHeaderLinkLabel(content, locale, href) {
    const labels = content.navigationLabels[locale] || content.navigationLabels["en-US"];
    const knownLinks = {
        "/legal": labels.support[3],
        "/terms": labels.support[0],
        "/privacy": labels.support[1],
        "/aup": labels.support[2],
        "/html/refund": labels.support[6],
        "/mcp": labels.support[5],
        "/pricing.html": labels.support[4],
        "/about": labels.production.at(-1),
    };
    return Object.hasOwn(knownLinks, href) ? knownLinks[href] : href;
}

function safeHeaderHref(value) {
    const href = value.trim();
    if (!href || /[\\\r\n\t]/.test(href)) return;
    if (href.startsWith("/") && !href.startsWith("//")) return href;
    try {
        const url = new URL(href);
        if ((url.protocol === "https:" || url.protocol === "http:") && url.hostname && !url.username && !url.password) return url.href;
    } catch {}
}

/** @param {{ embedded?: boolean, assetOrigin?: string, theme?: "light" | "dark", onLocaleChange?: (locale: string) => void, onThemeChange?: (theme: "light" | "dark") => void }} options */
export function renderPublicHeader(header, content, config, locale, pagePath, options = {}) {
    const { embedded = false, assetOrigin = "", theme = "light", onLocaleChange, onThemeChange } = options;
    const document = header.ownerDocument;
    const language = Object.hasOwn(languageNames, locale) ? locale : "en-US";
    const [navigationLabel, languageLabel, themeLabel] = controls[language];
    const active = document.activeElement;
    const restoreLanguage = active?.matches("select") && header.contains(active);
    const restoreTheme = active?.matches(".sd-public-header-theme") && header.contains(active);
    const menuWasOpen = header.hasAttribute("data-menu-open");
    header.dataset.publicSiteHeader = "";
    header.dataset.chromeTheme = theme;
    header.setAttribute("data-i18n-ignore", "true");

    function node(tag, text, className) {
        const element = document.createElement(tag);
        if (text) element.textContent = text;
        if (className) element.className = className;
        return element;
    }

    function link(href, text, className) {
        const anchor = node("a", text, className);
        anchor.setAttribute("href", href);
        if (!href.startsWith("/")) {
            anchor.target = "_blank";
            anchor.rel = "noopener noreferrer";
        } else if (embedded) {
            anchor.target = "_top";
        }
        return anchor;
    }

    const brandName = config.brandName || content.defaults.brandName;
    const brand = link("/", "", "sd-public-header-brand");
    brand.setAttribute("aria-label", `${brandName} · ${content.copy[language].home}`);
    const logo = node("img");
    logo.src = assetOrigin + "/supdance-footer-logo.png";
    logo.alt = brandName;
    logo.width = 1000;
    logo.height = 220;
    brand.append(brandName.toLowerCase() === "supdance" ? logo : node("span", brandName));

    const navigation = node("nav", "", "sd-public-header-nav");
    navigation.id = "sd-public-header-navigation";
    navigation.setAttribute("aria-label", navigationLabel);
    const list = node("ul");
    for (const item of config.header?.links ?? defaultHeaderLinks) {
        const href = safeHeaderHref(item.href);
        if (!href) continue;
        const anchor = link(href, item.label?.trim() || publicHeaderLinkLabel(content, language, href));
        if (href === pagePath) anchor.setAttribute("aria-current", "page");
        const row = node("li");
        row.append(anchor);
        list.append(row);
    }
    navigation.append(list);

    const menu = node("button", navigationLabel, "sd-public-header-menu");
    menu.type = "button";
    menu.setAttribute("aria-controls", navigation.id);
    menu.setAttribute("aria-expanded", String(menuWasOpen));
    const select = node("select", "", "sd-public-header-language");
    select.setAttribute("aria-label", languageLabel);
    for (const [id, name] of Object.entries(languageNames)) {
        const option = node("option", name);
        option.value = id;
        option.selected = id === language;
        select.append(option);
    }
    if (onLocaleChange) select.addEventListener("change", () => onLocaleChange(select.value));
    else select.disabled = true;
    const themeToggle = node("button", theme === "dark" ? "☾" : "☼", "sd-public-header-theme");
    themeToggle.type = "button";
    themeToggle.setAttribute("aria-label", themeLabel);
    themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
    if (onThemeChange) themeToggle.addEventListener("click", () => onThemeChange(theme === "dark" ? "light" : "dark"));
    else themeToggle.disabled = true;
    const actions = node("div", "", "sd-public-header-actions");
    if (list.childElementCount) actions.append(menu);
    actions.append(select, themeToggle);
    const inner = node("div", "", "sd-public-header-inner");
    inner.append(brand, actions);
    if (list.childElementCount) inner.append(navigation);
    header.replaceChildren(inner);
    bindPublicHeaderMenu(header);
    if (restoreLanguage) select.focus();
    if (restoreTheme) themeToggle.focus();
}
