(() => {
    const page = document.currentScript.dataset.page || location.pathname;
    const footer = document.querySelector("footer.site-footer, footer#supdance-about-footer, footer.sd-unified-footer");
    if (!footer || footer.hasAttribute("data-footer-loading")) return;
    footer.setAttribute("data-footer-loading", "");

    async function readJson(url) {
        const response = await fetch(url);
        return response.ok ? response.json() : undefined;
    }

    async function loadFooter() {
        const [{ renderPublicFooter, isPublicFooterVisible }, content, response] = await Promise.all([
            import("./supdance-footer-view.js"),
            readJson("/supdance-footer-content.json"),
            readJson("/api/plugins/supdance-html-page-manager/site-footer").catch(() => undefined),
        ]);
        if (!content) return;
        const config = response?.data?.siteFooter || {};
        if (!isPublicFooterVisible(config, page)) {
            footer.hidden = true;
            footer.style.display = "none";
            return;
        }

        const stylesheet = document.createElement("link");
        stylesheet.rel = "stylesheet";
        stylesheet.href = "/supdance-footer-static.css";
        const stylesReady = new Promise((resolve, reject) => {
            stylesheet.onload = resolve;
            stylesheet.onerror = reject;
        });
        document.head.append(stylesheet);
        await stylesReady;

        const embedded = window !== window.parent;
        const managed = page.startsWith("/html/");
        const company = page === "/about" ? footer.querySelector(".footer-tagline.notranslate[translate=no]")?.textContent?.trim() : "";
        if (embedded && managed) {
            footer.addEventListener("click", (event) => {
                if (!event.isTrusted || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                const anchor = event.target.closest?.('a[target="_top"]');
                if (!anchor) return;
                event.preventDefault();
                parent.postMessage({ type: "supdance:managed-footer-navigation", href: anchor.getAttribute("href") }, window.origin);
            });
        }
        function render() {
            let locale = document.documentElement.lang;
            if (managed && embedded) {
                try {
                    const requested = new URLSearchParams(parent.location.search).get("lang");
                    const saved = JSON.parse(localStorage.getItem("yingce:locale") || "null")?.state?.locale ?? localStorage.getItem("supdance:i18n:locale");
                    locale = [requested, saved, locale].find((value) => Object.hasOwn(content.copy, value));
                } catch {
                    // The document language also works when browser storage is unavailable.
                }
            }
            renderPublicFooter(footer, content, config, locale, { embedded, company });
            footer.className = "supdance-site-footer";
        }

        render();
        new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    }

    void loadFooter().catch(() => {
        // Authored markup remains available if the shared assets fail to load.
        footer.removeAttribute("data-footer-loading");
    });
})();
