import { useEffect, useState } from "react";
import { fetchPublicHtmlSiteFooterConfig } from "@/supdance/plugins/html-page-manager/api";
import { resolvePublicFooterCopyright, SUPDANCE_FOOTER_COPYRIGHT } from "../../../../public/supdance-footer-view.js";

export function usePublicFooterCopyright() {
    const [copyright, setCopyright] = useState(SUPDANCE_FOOTER_COPYRIGHT);
    useEffect(() => {
        const controller = new AbortController();
        void fetchPublicHtmlSiteFooterConfig(controller.signal).then((config) => {
            if (!controller.signal.aborted) setCopyright(resolvePublicFooterCopyright(config.copyrightText));
        });
        return () => controller.abort();
    }, []);
    return copyright;
}
