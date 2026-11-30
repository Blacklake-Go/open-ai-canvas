(() => {
    const script = document.currentScript;
    const page = script.dataset.page || location.pathname;
    const origin = new URL(script.src).origin;
    const embedded = window !== window.parent;
    // A tab opened before deployment may still load this script with the old footer-only bridge.
    const usesChromeBridge = script.hasAttribute("data-supdance-chrome-bridge") || script.hasAttribute("data-public-chrome");
    const legacyManaged = embedded && !!script.dataset.page && !usesChromeBridge;
    const root = document.documentElement;
    if (document.documentElement.hasAttribute("data-public-chrome-loading")) return;
    document.documentElement.setAttribute("data-public-chrome-loading", "");

    async function readJson(url) {
        const response = await fetch(new URL(url, origin));
        return response.ok ? response.json() : undefined;
    }

    function stylesheet(url) {
        const style = document.createElement("link");
        style.rel = "stylesheet";
        style.href = new URL(url, origin).href;
        return new Promise((resolve, reject) => {
            style.onload = resolve;
            style.onerror = reject;
            document.head.append(style);
        });
    }

    async function loadChrome() {
        const [footerView, headerView, content, response] = await Promise.all([
            import("./supdance-footer-view.js"),
            import("./supdance-header-view.js"),
            readJson("/supdance-footer-content.json"),
            readJson("/api/plugins/supdance-html-page-manager/site-footer").catch(() => undefined),
        ]);
        if (!content) return;
        const config = response?.data?.siteFooter || {};
        const showHeader = !legacyManaged && headerView.isPublicHeaderVisible(config, page);
        const showFooter = footerView.isPublicFooterVisible(config, page);
        await Promise.all([(showHeader || (!legacyManaged && page === "/about")) && stylesheet("/supdance-header.css"), showFooter && stylesheet("/supdance-footer-static.css")]);

        const { header: previousHeader, footer: previousFooter, aboutDrawer } = headerView.findAuthoredPageChrome(document, page);
        const company = page === "/about" ? previousFooter?.querySelector(".footer-tagline.notranslate[translate=no]")?.textContent?.trim() : "";
        const header = document.createElement("header");
        header.className = "sd-public-header";
        const footer = previousFooter || document.createElement("footer");
        const sectionLinks = !legacyManaged && page === "/about" ? [...(previousHeader?.querySelectorAll("a[data-about-section]") || [])].filter((link) => link.textContent.trim()) : [];
        const sectionNav = document.createElement("nav");
        sectionNav.className = "sd-public-section-nav";

        const sendToParent = (type, data) => parent.postMessage({ type, ...data }, window.origin);
        if (embedded && (!legacyManaged || page.startsWith("/html/"))) {
            for (const chrome of [header, footer]) {
                chrome.addEventListener("click", (event) => {
                    if (!event.isTrusted || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    const anchor = event.target.closest?.('a[target="_top"]');
                    if (!anchor || !chrome.matches("[data-public-site-header], [data-public-site-footer]")) return;
                    event.preventDefault();
                    sendToParent(legacyManaged ? "supdance:managed-footer-navigation" : "supdance:managed-chrome-navigation", { href: anchor.getAttribute("href") });
                });
            }
        }

        function changeLocale(locale) {
            if (embedded) {
                sendToParent("supdance:managed-chrome-language", { locale });
                return;
            }
            const selector = document.getElementById("language-select");
            if (page === "/pricing.html" && selector) {
                const url = new URL(location.href);
                url.searchParams.set("lang", locale);
                history.replaceState(history.state, "", url.href);
                selector.value = locale;
                selector.dispatchEvent(new Event("change"));
                return;
            }
            const url = new URL(location.href);
            url.searchParams.set("lang", locale);
            location.assign(url.href);
        }

        function changeTheme(theme) {
            const legacyToggle = previousHeader?.querySelector("#theme-toggle");
            if (legacyToggle && root.dataset.theme !== theme) {
                legacyToggle.click();
            } else {
                root.dataset.theme = theme;
            }
            root.classList.toggle("dark", theme === "dark");
            root.style.colorScheme = theme;
            try {
                localStorage.setItem("yingce:theme_store", JSON.stringify({ state: { theme }, version: 0 }));
            } catch {
                // Render the preference in this document even when storage is unavailable.
            }
        }

        function render() {
            let locale = root.lang;
            try {
                const url = new URL(embedded ? parent.location.href : location.href);
                const requested = url.searchParams.get("lang");
                const saved = JSON.parse(localStorage.getItem("yingce:locale") || "null")?.state?.locale ?? localStorage.getItem("supdance:i18n:locale");
                locale = [requested, saved, locale].find((value) => Object.hasOwn(content.copy, value));
            } catch {
                // The document language also works when browser storage is unavailable.
            }
            if (showHeader) {
                const theme = root.dataset.theme === "dark" || (!root.dataset.theme && (root.classList.contains("dark") || getComputedStyle(root).colorScheme === "dark")) ? "dark" : "light";
                headerView.renderPublicHeader(header, content, config, locale, page, { embedded, assetOrigin: origin, theme, onLocaleChange: changeLocale, onThemeChange: changeTheme });
            }
            if (showFooter) {
                footerView.renderPublicFooter(footer, content, config, locale, { embedded, company, assetOrigin: origin });
                footer.className = "supdance-site-footer";
            }
            if (sectionLinks.length) {
                sectionNav.setAttribute("aria-label", headerView.publicHeaderLinkLabel(content, locale, "/about"));
                sectionNav.replaceChildren(
                    ...sectionLinks.map((link) => {
                        const anchor = document.createElement("a");
                        anchor.textContent = link.textContent.trim();
                        anchor.setAttribute("href", link.getAttribute("href"));
                        anchor.dataset.aboutSection = link.dataset.aboutSection;
                        return anchor;
                    }),
                );
            }
        }

        render();
        if (!legacyManaged) {
            headerView.hideAuthoredElement(previousHeader);
            headerView.hideAuthoredElement(aboutDrawer);
        }
        if (sectionLinks.length) document.body.prepend(sectionNav);
        if (showHeader) document.body.prepend(header);
        if (showFooter && !previousFooter) document.body.append(footer);
        if (!showFooter) headerView.hideAuthoredElement(previousFooter);
        new MutationObserver(render).observe(root, { attributes: true, attributeFilter: ["lang", "data-theme"] });
    }

    void loadChrome().catch(() => {
        // Authored markup remains available if the shared assets fail to load.
        document.documentElement.removeAttribute("data-public-chrome-loading");
    });
})();
