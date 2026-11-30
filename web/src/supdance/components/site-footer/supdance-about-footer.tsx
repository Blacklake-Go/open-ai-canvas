import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocaleStore } from "@/stores/use-locale-store";
import { DEFAULT_HTML_SITE_FOOTER_CONFIG, fetchPublicHtmlSiteFooterConfig } from "@/supdance/plugins/html-page-manager/api";
import type { HtmlSiteFooterConfig } from "@/supdance/plugins/html-page-manager/types";
import content from "../../../../public/supdance-footer-content.json";
import { isPublicFooterVisible, renderPublicFooter } from "../../../../public/supdance-footer-view.js";
import "./site-footer.css";

interface SupdanceAboutFooterProps {
    pagePath?: string;
    configOverride?: HtmlSiteFooterConfig;
    forceShow?: boolean;
}

export function SupdanceAboutFooter({ pagePath, configOverride, forceShow = false }: SupdanceAboutFooterProps) {
    const footerRef = useRef<HTMLElement>(null);
    const locale = useLocaleStore((state) => state.locale);
    const [remoteConfig, setRemoteConfig] = useState(DEFAULT_HTML_SITE_FOOTER_CONFIG);

    useEffect(() => {
        if (configOverride) return;
        const controller = new AbortController();
        void fetchPublicHtmlSiteFooterConfig(controller.signal).then((config) => {
            if (!controller.signal.aborted) setRemoteConfig(config);
        });
        return () => controller.abort();
    }, [configOverride]);

    const config = configOverride ?? remoteConfig;
    const visible = forceShow || isPublicFooterVisible(config, pagePath);

    useLayoutEffect(() => {
        if (visible && footerRef.current) renderPublicFooter(footerRef.current, content, config, locale);
    }, [visible, config, locale]);

    useEffect(() => {
        const footer = footerRef.current;
        const Observer = footer?.ownerDocument.defaultView?.IntersectionObserver;
        if (!visible || !footer || !Observer) return;
        const observer = new Observer(([entry]) => footer.toggleAttribute("data-footer-in-view", entry.isIntersecting));
        observer.observe(footer);
        return () => observer.disconnect();
    }, [visible]);

    return visible ? <footer ref={footerRef} className="supdance-site-footer" /> : null;
}

export default SupdanceAboutFooter;
