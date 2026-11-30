import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { matchAppLocale } from "@/i18n/locales";
import { useLocaleStore } from "@/stores/use-locale-store";
import { useThemeStore } from "@/stores/use-theme-store";
import { DEFAULT_HTML_SITE_FOOTER_CONFIG, fetchPublicHtmlSiteFooterConfig } from "@/supdance/plugins/html-page-manager/api";
import type { HtmlSiteFooterConfig } from "@/supdance/plugins/html-page-manager/types";
import content from "../../../../public/supdance-footer-content.json";
import { isPublicHeaderVisible, renderPublicHeader } from "../../../../public/supdance-header-view.js";
import "./public-site-header.css";

interface Props {
    pagePath: string;
    configOverride?: HtmlSiteFooterConfig;
    forceShow?: boolean;
}

export function PublicSiteHeader({ pagePath, configOverride, forceShow = false }: Props) {
    const header = useRef<HTMLElement>(null);
    const location = useLocation();
    const navigate = useNavigate();
    const locale = useLocaleStore((state) => state.locale);
    const theme = useThemeStore((state) => state.theme);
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
    const visible = forceShow || isPublicHeaderVisible(config, pagePath);
    useEffect(() => {
        if (configOverride) return;
        const requested = matchAppLocale(new URLSearchParams(location.search).get("lang"));
        if (requested) useLocaleStore.getState().setLocale(requested);
    }, [configOverride, location.search]);

    useLayoutEffect(() => {
        if (!visible || !header.current) return;
        renderPublicHeader(
            header.current,
            content,
            config,
            locale,
            pagePath,
            configOverride
                ? { theme }
                : {
                      theme,
                      onThemeChange: (next) => {
                          useThemeStore.getState().setTheme(next);
                          document.documentElement.classList.toggle("dark", next === "dark");
                          document.documentElement.style.colorScheme = next;
                      },
                      onLocaleChange: (value: string) => {
                          const requested = matchAppLocale(value);
                          if (!requested) return;
                          useLocaleStore.getState().setLocale(requested);
                          const search = new URLSearchParams(location.search);
                          search.set("lang", requested);
                          void navigate({ pathname: location.pathname, search: search.toString(), hash: location.hash }, { replace: true, preventScrollReset: true });
                      },
                  },
        );
    }, [visible, config, locale, theme, pagePath, location.pathname, location.search, location.hash, navigate, configOverride]);

    return visible ? <header className="sd-public-header" ref={header} /> : null;
}
