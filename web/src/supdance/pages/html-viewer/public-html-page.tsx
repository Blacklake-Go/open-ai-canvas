import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { ArrowLeft, FileCode, RefreshCw } from "lucide-react";

import { fetchPublicHtmlPageBySlug } from "@/supdance/plugins/html-page-manager/api";
import type { ManagedHtmlPage } from "@/supdance/plugins/html-page-manager/types";
import { ABOUT_PATH } from "../public-copy/routes";
import { bindAboutInteractions, prepareAboutDocument, scrollAboutSection, useAboutCanonical } from "./about-document";
import { bindManagedAboutLinks } from "./managed-about-links";
import { bindManagedPageChrome, prepareManagedPageChrome } from "./managed-page-chrome";

interface PublicHtmlViewerPageProps {
    defaultSlug?: string;
}

export default function PublicHtmlViewerPage({ defaultSlug }: PublicHtmlViewerPageProps = {}) {
    const params = useParams<{ slug: string }>();
    const slug = defaultSlug ?? params.slug;
    const isAbout = defaultSlug === "about";
    const { pathname, search, hash } = useLocation();
    const [page, setPage] = useState<ManagedHtmlPage | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [aboutDocument, setAboutDocument] = useState<Document>();
    const [aboutTitle, setAboutTitle] = useState<string>();
    const frameRef = useRef<HTMLIFrameElement>(null);
    useAboutCanonical(isAbout);

    const html = useMemo(() => {
        if (!page) return undefined;
        const origin = window.location.origin;
        return isAbout ? prepareAboutDocument(page.html, origin) : prepareManagedPageChrome(page.html, page.slug, origin);
    }, [isAbout, page]);

    useLayoutEffect(() => {
        if (html && frameRef.current) return bindManagedPageChrome(frameRef.current);
    }, [html, loading]);

    useEffect(() => {
        if (isAbout && pathname !== ABOUT_PATH) window.location.replace(ABOUT_PATH + search + hash);
    }, [isAbout, pathname, search, hash]);

    useEffect(() => {
        if (!isAbout || !aboutDocument) return;
        return bindAboutInteractions(aboutDocument);
    }, [isAbout, aboutDocument]);

    useEffect(() => {
        if (isAbout && aboutDocument) scrollAboutSection(aboutDocument, hash);
    }, [isAbout, aboutDocument, hash]);

    useEffect(() => {
        if (!isAbout) return;
        const updateTitle = () => setAboutTitle(frameRef.current?.contentDocument?.title || undefined);
        window.addEventListener("supdance:managed-title", updateTitle);
        return () => window.removeEventListener("supdance:managed-title", updateTitle);
    }, [isAbout]);

    useEffect(() => {
        if (!isAbout || !aboutTitle) return;
        const previous = document.title;
        document.title = aboutTitle;
        return () => {
            if (document.title === aboutTitle) document.title = previous;
        };
    }, [isAbout, aboutTitle]);

    useEffect(() => {
        if (!slug) return;
        const controller = new AbortController();
        setAboutDocument(undefined);
        setAboutTitle(undefined);
        setPage(null);
        setLoading(true);
        setError(null);
        void fetchPublicHtmlPageBySlug(slug, controller.signal)
            .then((data) => {
                if (!controller.signal.aborted) setPage(data);
            })
            .catch((err: unknown) => {
                if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "页面不存在或未公开");
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [slug]);

    if (loading) {
        return (
            <div className="flex h-screen w-screen items-center justify-center bg-background text-foreground">
                <div className="flex flex-col items-center gap-3">
                    <RefreshCw className="size-6 animate-spin text-sky-500" />
                    <span className="font-mono text-xs text-muted-foreground">LOADING HTML PAGE...</span>
                </div>
            </div>
        );
    }

    if (error || !page) {
        return (
            <div className="flex h-screen w-screen flex-col items-center justify-center bg-background p-6 text-center text-foreground font-sans">
                <div className="size-12 rounded-2xl bg-[var(--button-danger-soft-bg)] text-[var(--status-error)] flex items-center justify-center mb-4">
                    <FileCode className="size-6" />
                </div>
                <h1 className="text-xl font-semibold mb-2">未找到该 HTML 页面</h1>
                <p className="text-xs text-muted-foreground max-w-md mb-6">{error || "页面可能已被管理员撤下或路径错误。"}</p>
                <div className="flex items-center gap-3">
                    <Link to="/legal" className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors no-underline">
                        <ArrowLeft className="size-3.5" />
                        返回法务中心
                    </Link>
                    <Link
                        to="/"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--button-primary-bg)] px-3 py-1.5 text-xs font-medium text-[var(--button-primary-fg)] hover:bg-[var(--button-primary-hover-bg)] transition-colors no-underline"
                    >
                        回到主站
                    </Link>
                </div>
            </div>
        );
    }

    // 直接满屏渲染沙箱自包含 HTML 页面
    return (
        <div
            className="legal-public-page bg-background relative"
            style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                overflow: "hidden",
            }}
        >
            <iframe
                ref={frameRef}
                title={(isAbout && aboutTitle) || page.title}
                srcDoc={html}
                onLoad={({ currentTarget }) => {
                    const frameDocument = currentTarget.contentDocument;
                    if (frameDocument?.URL !== "about:srcdoc") return;
                    if (isAbout) {
                        setAboutTitle(frameDocument.title || undefined);
                        setAboutDocument(frameDocument);
                    } else bindManagedAboutLinks(frameDocument, (href) => window.location.assign(href));
                }}
                sandbox={isAbout ? "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation" : "allow-scripts allow-same-origin allow-popups allow-forms"}
                className="h-full w-full border-0 bg-transparent block"
                style={{ width: "100%", height: "100%", border: "none" }}
            />
        </div>
    );
}
