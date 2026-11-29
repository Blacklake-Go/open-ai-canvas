const sources = {
    "/about": {
        footer: ".site-footer",
        grid: ".footer-top",
        links: ".footer-nav-group",
        headings: ".footer-nav-group > h3",
        headingKeys: ["studio", "ecosystem", "support"],
        socials: "#footer-socials",
        socialClass: "social-icon-btn",
        tagline: '[data-i18n="footer.tagline"]',
        channels: ".footer-channels-label",
    },
    "/pricing.html": {
        footer: "#supdance-about-footer",
        grid: ".sd-footer-grid",
        links: ".sd-col-links",
        headings: ".sd-col-heading",
        headingKeys: ["studio", "production", "support"],
        socials: "#sd-ft-social-list",
        socialClass: "sd-social-btn",
        slogan: "#sd-ft-brand-slogan",
        vision: "#sd-ft-brand-vision",
        channels: "#sd-ft-social-label",
    },
    "/welcome/credits.html": {
        footer: ".sd-unified-footer",
        grid: ".sd-uf-grid",
        links: ":scope > :has(> .sd-uf-col-title)",
        headings: ".sd-uf-col-title",
        headingKeys: ["studio", "production", "support"],
        socials: ".sd-uf-socials",
        socialClass: "sd-uf-social-btn",
        tagline: ".sd-uf-tagline",
    },
};

const pagePath = document.currentScript.dataset.page || location.pathname;
const source = sources[pagePath];
const footer = source && document.querySelector(source.footer);
if (footer) void enhanceFooter();

async function readJson(path) {
    try {
        const response = await fetch(path);
        return response.ok ? await response.json() : null;
    } catch {
        return null;
    }
}

function element(name, text) {
    const node = document.createElement(name);
    if (text) node.textContent = text;
    return node;
}

function section(title, kind) {
    const node = element("section");
    node.dataset.footerDiscovery = kind;
    node.dataset.footerLinkSection = "";
    node.setAttribute("data-i18n-ignore", "true");
    node.append(element("h2", title));
    return node;
}

function appendLink(list, label, href, featured) {
    const link = element("a");
    link.href = href;
    if (pagePath === "/about") link.target = "_top";
    if (featured) {
        link.className = "sd-footer-model";
        for (const name of featured) {
            const model = element("span", name);
            model.dataset.featuredModel = "";
            link.append(model);
        }
    } else {
        link.textContent = label;
    }
    const item = element("li");
    item.append(link);
    list.append(item);
}

function safeHref(raw) {
    try {
        const url = new URL(raw);
        if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch {}
    return "";
}

function socialId(node) {
    const label = (node.getAttribute("aria-label") || "").toLowerCase();
    const href = node.getAttribute("href") || "";
    const use = node.querySelector("use")?.getAttribute("href");
    return node.dataset.social || use?.split("#").pop() || (href.includes("qq.com/") ? "qq" : href.includes("discord.gg/") ? "discord" : label.split(/[ (]/)[0]);
}

function channelNode(id, label, href, hasIcon = true) {
    const node = element(href ? "a" : "span");
    node.dataset.social = id;
    node.className = source.socialClass;
    node.setAttribute("aria-label", label);
    node.title = label;
    if (href) {
        node.href = href;
        node.target = "_blank";
        node.rel = "noopener noreferrer";
    } else {
        node.setAttribute("role", "img");
    }
    if (!hasIcon) {
        node.textContent = label.slice(0, 2).toUpperCase();
        return node;
    }
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    const use = document.createElementNS(ns, "use");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "17");
    svg.setAttribute("height", "17");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("fill", "currentColor");
    use.setAttribute("href", "/supdance-social-icons.svg#" + id);
    svg.append(use);
    node.append(svg);
    return node;
}

function renderChannels(content, copy, cfg) {
    const list = footer.querySelector(source.socials);
    if (!list) return;
    const ordered = [...content.socialOrder, ...content.chatOrder];
    const rank = (id) => (ordered.includes(id) ? ordered.indexOf(id) : content.socialOrder.length - 0.5);
    const canonical = (id) => content.socialAliases[id] || id;
    const nodes = Array.isArray(cfg?.socialLinks) ? new Map() : new Map(Array.from(list.children, (node) => [canonical(socialId(node)), node]));
    const sprite = new Set(["x", "youtube", "instagram", "xiaohongshu", "qq", "threads", "discord", "reddit"]);
    for (const item of cfg?.socialLinks || []) {
        const id = canonical(item.id.toLowerCase());
        const href = safeHref(item.href);
        if (!href || id === "wechat-channels") continue;
        nodes.set(id, channelNode(id, item.handle ? `${item.name} (${item.handle})` : item.name, href, sprite.has(id)));
    }
    const configured = cfg?.socialLinks?.find(({ id }) => id.toLowerCase() === "wechat-channels");
    nodes.set("wechat-channels", channelNode("wechat-channels", copy.wechatChannels, safeHref(configured?.href)));
    list.replaceChildren(
        ...Array.from(nodes)
            .sort(([a], [b]) => rank(a) - rank(b))
            .map(([, node]) => node),
    );
}

async function enhanceFooter() {
    const [content, response] = await Promise.all([readJson("/supdance-footer-content.json"), readJson("/api/plugins/supdance-html-page-manager/site-footer")]);
    if (!content) return;
    const cfg = response?.data?.siteFooter;
    if (cfg?.enabled === false || cfg?.sitePages?.some(({ path, showFooter }) => path === pagePath && !showFooter)) {
        footer.hidden = true;
        return;
    }
    const grid = footer.querySelector(source.grid);
    if (!grid) return;
    const modelsByCategory = new Map(content.models.map((model) => [model.category, model]));
    const modelColumns = Object.entries(content.modelColumns ?? { visual: ["image", "video"], textMusic: ["text", "music"] });
    const style = element("link");
    style.rel = "stylesheet";
    style.href = "/supdance-footer-static.css";
    document.head.append(style);
    grid.dataset.footerGrid = "";
    for (const block of grid.querySelectorAll(source.links)) block.dataset.footerLinkSection = "";
    const headings = [...grid.querySelectorAll(source.headings)];
    function render() {
        const lang = pagePath === "/welcome/credits.html" ? new URLSearchParams(location.search).get("lang") || document.documentElement.lang : document.documentElement.lang;
        const copy = content.copy[lang] || content.copy["en-US"];
        const configuredCopy = (field, value) => (!value || value === content.legacy[field] ? copy[field] : value);
        const slogan = configuredCopy("slogan", cfg?.brandSlogan);
        const vision = configuredCopy("vision", cfg?.brandVision);
        const set = (selector, text) => {
            const node = selector && footer.querySelector(selector);
            if (node && node.textContent !== text) node.textContent = text;
        };
        set(source.slogan, slogan);
        set(source.vision, vision);
        set(source.tagline, slogan + " · " + vision);
        set(source.channels, configuredCopy("channels", cfg?.officialChannelsText));
        renderChannels(content, copy, cfg);
        headings.forEach((heading, index) => {
            const title = copy[source.headingKeys[index]];
            if (!title) return;
            heading.removeAttribute("data-i18n");
            if (heading.textContent !== title) heading.textContent = title;
        });

        const openCategories = new Set([...grid.querySelectorAll("[data-model-category] > details[open]")].map((node) => node.parentElement.dataset.modelCategory));
        const models = element("div");
        models.dataset.footerDiscovery = "models";
        models.dataset.footerModelColumns = "";
        models.setAttribute("data-i18n-ignore", "true");
        for (const [column, categories] of modelColumns) {
            const modelColumn = element("div");
            modelColumn.dataset.footerModelColumn = column;
            for (const category of categories) {
                const model = modelsByCategory.get(category);
                if (!model) continue;
                const modelSection = element("section");
                modelSection.dataset.modelCategory = category;
                modelSection.dataset.footerLinkSection = "";
                const title = copy[category];
                const modelList = element("ul");
                appendLink(modelList, title, model.href, model.featured);
                const allModels = element("details");
                allModels.dataset.footerAllModels = "";
                allModels.open = openCategories.has(category);
                const moreModels = copy.moreModels ?? copy.allModels;
                const summary = element("summary", moreModels);
                summary.setAttribute("aria-label", title + " · " + moreModels);
                const brandList = element("ul");
                for (const { brand, models: names } of model.brands) {
                    const brandItem = element("li");
                    brandItem.dataset.modelBrand = brand;
                    const brandModels = element("ul");
                    for (const name of names) brandModels.append(element("li", name));
                    brandItem.append(element("strong", brand), brandModels);
                    brandList.append(brandItem);
                }
                allModels.append(summary, brandList);
                modelSection.append(element("h2", title), modelList, allModels);
                modelColumn.append(modelSection);
            }
            models.append(modelColumn);
        }

        const integrations = section(copy.integrations, "mcp");
        const integrationLinks = element("ul");
        for (const { id, label } of content.connections.flat()) appendLink(integrationLinks, label, "/integrations?platform=" + id);
        integrations.append(integrationLinks);
        grid.querySelectorAll("[data-footer-discovery]").forEach((node) => node.remove());
        grid.append(models, integrations);
    }
    render();
    new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    document.addEventListener("supdance:footer-config-applied", render);
}
