export const SUPDANCE_FOOTER_COMPANY = "Blacklake Global LLC";
export const SUPDANCE_FOOTER_COPYRIGHT = "© 2026 Blacklake Global LLC. All rights reserved.";

export function resolvePublicFooterCopyright(value) {
    const copyright = value?.trim();
    return copyright && !/^© \d{4} supdance \(supdance\.com\)\. 保留所有权利。$/i.test(copyright) ? copyright : SUPDANCE_FOOTER_COPYRIGHT;
}

const navigation = {
    studio: ["/toolbox/image", "/toolbox/video", "/toolbox/music", "/assets", "/skills", "/plugins"],
    production: ["/canvas", "/projects", "/create", "/ecommerce", "/tasks", "/about"],
    support: ["/terms", "/privacy", "/aup", "/legal", "/pricing.html", "/mcp", "/html/refund"],
};

function safeExternalHref(raw) {
    try {
        const url = new URL(raw);
        if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch {}
    return "";
}

export function isPublicFooterVisible(config, pagePath) {
    return config.enabled !== false && !config.sitePages?.some((page) => page.path === pagePath && page.showFooter === false);
}

export function renderPublicFooter(footer, content, config, locale, { embedded = false, assetOrigin = "" } = {}) {
    const document = footer.ownerDocument;
    const language = Object.hasOwn(content.copy, locale) ? locale : "en-US";
    const copy = content.copy[language];
    const labels = content.navigationLabels[language];
    const cfg = { ...content.defaults, ...config };
    const configuredCopy = (field, value) => (!value || value === content.legacy[field] ? copy[field] : value);
    const openCategories = new Set([...footer.querySelectorAll("[data-model-category] > details[open]")].map((node) => node.parentElement.dataset.modelCategory));

    function element(tag, text, className) {
        const node = document.createElement(tag);
        if (text) node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    function link(text, href, className) {
        const node = element("a", text, className);
        node.setAttribute("href", href);
        if (href.startsWith("http")) {
            node.target = "_blank";
            node.rel = "noopener noreferrer";
        } else if (embedded) {
            node.target = "_top";
        }
        return node;
    }

    function section(title, kind) {
        const node = element("section");
        node.dataset.footerLinkSection = "";
        node.dataset.footerSection = kind;
        node.append(element("h2", title, "supdance-footer-heading"));
        return node;
    }

    function appendLink(list, anchor) {
        const item = element("li");
        item.append(anchor);
        list.append(item);
    }

    const email = cfg.supportEmail;
    const emailHref = "mailto:" + email;
    const brand = element("div", "", "supdance-footer-brand");
    const home = link("", "/", "supdance-footer-home");
    home.setAttribute("aria-label", `${cfg.brandName} · ${copy.home}`);
    const logo = element("img", "", "supdance-footer-logo");
    logo.src = assetOrigin + "/supdance-footer-logo.png";
    logo.alt = cfg.brandName;
    logo.width = 1000;
    logo.height = 220;
    const brandMark = cfg.brandName.toLowerCase() === "supdance" ? logo : element("strong", cfg.brandName);
    home.append(brandMark, element("span", configuredCopy("slogan", cfg.brandSlogan), "supdance-footer-slogan"));
    brand.append(home, element("p", configuredCopy("vision", cfg.brandVision), "supdance-footer-vision"));
    const company = element("p", SUPDANCE_FOOTER_COMPANY, "supdance-footer-company notranslate");
    company.translate = false;
    brand.append(company);
    if (email) brand.append(link(email, emailHref, "supdance-footer-email"));

    const socialList = element("div", "", "supdance-footer-social-list");
    const order = [...content.socialOrder, ...content.chatOrder];
    const rank = (id) => (order.includes(id) ? order.indexOf(id) : content.socialOrder.length - 0.5);
    const socialLinks = new Map();
    for (const item of cfg.socialLinks) {
        const key = item.id.toLowerCase();
        const id = Object.hasOwn(content.socialAliases, key) ? content.socialAliases[key] : key;
        if (safeExternalHref(item.href)) socialLinks.set(id, item);
    }
    if (!socialLinks.has("wechat-channels")) {
        socialLinks.set("wechat-channels", { name: copy.wechatChannels, handle: "", href: "" });
    }
    if (!cfg.socialLinks.some(({ id }) => id.toLowerCase() === "tiktok")) {
        socialLinks.set("tiktok", content.tiktok);
    }
    const icons = new Set(["x", "youtube", "instagram", "xiaohongshu", "qq", "threads", "discord", "reddit", "tiktok", "wechat-channels"]);
    for (const [id, item] of [...socialLinks].sort(([a], [b]) => rank(a) - rank(b))) {
        const href = safeExternalHref(item.href);
        const label = id === "wechat-channels" ? copy.wechatChannels : (item.handle ? `${item.name} (${item.handle})` : item.name).replace("QQ 交流群", copy.qqGroup).replace("SupDance 官方群", copy.qqOfficial).replace("小红书 (RED)", copy.red);
        const node = href ? link("", href, "supdance-footer-channel") : element("span", "", "supdance-footer-channel");
        if (!href) node.setAttribute("role", "img");
        node.dataset.social = id;
        node.setAttribute("aria-label", label);
        node.title = label;
        if (icons.has(id)) {
            const ns = "http://www.w3.org/2000/svg";
            const svg = document.createElementNS(ns, "svg");
            const use = document.createElementNS(ns, "use");
            svg.setAttribute("viewBox", "0 0 24 24");
            svg.setAttribute("width", "17");
            svg.setAttribute("height", "17");
            svg.setAttribute("aria-hidden", "true");
            svg.setAttribute("fill", "currentColor");
            use.setAttribute("href", assetOrigin + "/supdance-social-icons.svg#" + id);
            svg.append(use);
            node.append(svg);
        } else {
            node.textContent = id.slice(0, 2).toUpperCase();
        }
        socialList.append(node);
    }
    const channels = element("div", "", "supdance-footer-channels");
    channels.append(element("p", configuredCopy("channels", cfg.officialChannelsText)), socialList);
    brand.append(channels);

    function navigationSection(kind) {
        const block = section(copy[kind], kind);
        const list = element("ul");
        for (const [index, href] of navigation[kind].entries()) appendLink(list, link(labels[kind][index], href));
        if (kind === "support") {
            if (email) appendLink(list, link(labels.contact, emailHref));
            appendLink(list, link(labels.safety, "mailto:safety@supdance.com"));
        }
        block.append(list);
        return block;
    }

    const models = element("div");
    models.dataset.footerDiscovery = "models";
    models.dataset.footerModelColumns = "";
    const modelsByCategory = new Map(content.models.map((model) => [model.category, model]));
    for (const [column, categories] of Object.entries(content.modelColumns)) {
        const modelColumn = element("div");
        modelColumn.dataset.footerModelColumn = column;
        for (const category of categories) {
            const model = modelsByCategory.get(category);
            const block = section(copy[category], category);
            block.dataset.modelCategory = category;
            const modelList = element("ul");
            const featured = link("", model.href, "supdance-footer-model");
            for (const name of model.featured) {
                const field = element("span", name);
                field.dataset.featuredModel = "";
                featured.append(field);
            }
            appendLink(modelList, featured);

            const allModels = element("details", "", "supdance-footer-all-models");
            allModels.dataset.footerAllModels = "";
            allModels.open = openCategories.has(category);
            const summary = element("summary", copy.moreModels);
            summary.setAttribute("aria-label", copy[category] + " · " + copy.moreModels);
            const brandList = element("ul");
            for (const { brand: name, models: names } of model.brands) {
                const brandItem = element("li");
                brandItem.dataset.modelBrand = name;
                const brandModels = element("ul");
                for (const modelName of names) brandModels.append(element("li", modelName));
                brandItem.append(element("strong", name), brandModels);
                brandList.append(brandItem);
            }
            allModels.append(summary, brandList);
            block.append(modelList, allModels);
            modelColumn.append(block);
        }
        models.append(modelColumn);
    }

    const integrations = section(copy.integrations, "integrations");
    integrations.dataset.footerDiscovery = "mcp";
    const integrationLinks = element("ul");
    for (const { id, label } of content.connections.flat()) appendLink(integrationLinks, link(label, "/integrations?platform=" + id));
    integrations.append(integrationLinks);

    const grid = element("div", "", "supdance-footer-grid");
    grid.append(brand, navigationSection("studio"), navigationSection("production"), models, integrations, navigationSection("support"));
    const bottom = element("div", "", "supdance-footer-bottom");
    const copyright = element("span", resolvePublicFooterCopyright(cfg.copyrightText));
    copyright.translate = false;
    bottom.append(copyright);
    const container = element("div", "", "supdance-footer-container");
    container.append(grid, bottom);
    footer.dataset.publicSiteFooter = "";
    footer.setAttribute("data-i18n-ignore", "true");
    footer.replaceChildren(container);
}
