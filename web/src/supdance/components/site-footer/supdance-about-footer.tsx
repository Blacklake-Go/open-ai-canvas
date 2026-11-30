import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useLocaleStore } from "@/stores/use-locale-store";
import { ABOUT_PATH } from "@/supdance/pages/public-copy/routes";
import { useI18n } from "@/supdance/plugins/i18n";
import "./site-footer.css";

import { DEFAULT_HTML_SITE_FOOTER_CONFIG, fetchPublicHtmlSiteFooterConfig } from "@/supdance/plugins/html-page-manager/api";
import type { HtmlSiteFooterConfig } from "@/supdance/plugins/html-page-manager/types";
import content from "../../../../public/supdance-footer-content.json";

const modelColumns = Object.entries(content.modelColumns).map(([column, categories]) => ({
    column,
    models: categories.flatMap((category) => content.models.filter((model) => model.category === category)),
}));

const aboutLabels: Readonly<Record<string, string>> = {
    "zh-TW": "關於我們",
    "es-ES": "Sobre nosotros",
    "zh-CN": "关于我们",
    "en-US": "About Us",
    "fr-FR": "À propos",
    "de-DE": "Über uns",
    "ja-JP": "会社概要",
    "ko-KR": "회사 소개",
};

const footerLabels = {
    "zh-TW": { center: "法律中心", contact: "聯絡我們" },
    "es-ES": { center: "Centro legal", contact: "Contactar" },
    "zh-CN": { center: "法律中心", contact: "联系我们" },
    "en-US": { center: "Legal center", contact: "Contact us" },
    "fr-FR": { center: "Centre juridique", contact: "Nous contacter" },
    "de-DE": { center: "Rechtliche Informationen", contact: "Kontakt" },
    "ja-JP": { center: "法務情報", contact: "お問い合わせ" },
    "ko-KR": { center: "법률 정보", contact: "문의하기" },
};

const socialIconAliases: Readonly<Record<string, string>> = content.socialAliases;
const socialIconIds = new Set(["x", "youtube", "instagram", "xiaohongshu", "qq", "threads", "discord", "reddit", "wechat-channels"]);

const socialRank = new Map([...content.socialOrder, ...content.chatOrder].map((id, index) => [id, index]));
function channelRank(id: string) {
    const key = id.toLowerCase();
    return socialRank.get(socialIconAliases[key] ?? key) ?? content.socialOrder.length - 0.5;
}

function SocialVectorIcon({ id }: { id: string }) {
    const key = id.toLowerCase();
    const icon = socialIconAliases[key] ?? key;
    if (!socialIconIds.has(icon)) {
        return <span className="text-xs font-mono font-bold">{id.slice(0, 2).toUpperCase()}</span>;
    }
    return (
        <svg width={17} height={17} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <use href={`/supdance-social-icons.svg#${icon}`} />
        </svg>
    );
}

function safeSocialHref(href: string): string | undefined {
    try {
        const url = new URL(href);
        if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
    } catch {
        return undefined;
    }
}

function getSocialHoverClass(id: string): string {
    const key = id.toLowerCase();
    if (key === "youtube") return "hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400";
    if (key === "instagram") return "hover:border-pink-500/40 hover:bg-pink-500/10 hover:text-pink-600 dark:hover:text-pink-400";
    if (key === "xiaohongshu" || key === "xhs" || key === "red") return "hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400";
    if (key === "qq") return "hover:border-sky-400/40 hover:bg-sky-400/10 hover:text-sky-600 dark:hover:text-sky-400";
    return "hover:border-foreground/30 hover:bg-surface-hover hover:text-foreground";
}

function SmartLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
    if (href !== ABOUT_PATH && href.startsWith("/") && !href.startsWith("//") && !href.split(/[?#]/, 1)[0].endsWith(".html")) {
        return (
            <Link to={href} className={className}>
                {children}
            </Link>
        );
    }
    const isExternal = href.startsWith("http://") || href.startsWith("https://");
    return (
        <a href={href} className={className} target={isExternal ? "_blank" : undefined} rel={isExternal ? "noopener noreferrer" : undefined}>
            {children}
        </a>
    );
}

interface SupdanceAboutFooterProps {
    pagePath?: string;
    configOverride?: HtmlSiteFooterConfig;
    forceShow?: boolean;
}

export function SupdanceAboutFooter({ pagePath, configOverride, forceShow = false }: SupdanceAboutFooterProps) {
    const footerRef = useRef<HTMLElement>(null);
    const { t } = useI18n();
    const locale = useLocaleStore((state) => state.locale);
    const labels = footerLabels[locale];
    const copy = content.copy[locale] ?? content.copy["en-US"];
    const toolColumns = [
        {
            title: copy.studio,
            links: [
                { label: t("nav.sidebar.toolboxImage"), href: "/toolbox/image" },
                { label: t("nav.sidebar.toolboxVideo"), href: "/toolbox/video" },
                { label: t("upstream.creation.musicNavigation"), href: "/toolbox/music" },
                { label: t("nav.tools.assets"), href: "/assets" },
                { label: t("nav.tools.skills"), href: "/skills" },
                { label: t("nav.tools.plugins"), href: "/plugins" },
            ],
        },
        {
            title: copy.production,
            links: [
                { label: t("nav.sidebar.canvas"), href: "/canvas" },
                { label: t("nav.sidebar.projects"), href: "/projects" },
                { label: t("nav.tools.create"), href: "/create" },
                { label: t("nav.sidebar.ecommerce"), href: "/ecommerce" },
                { label: t("nav.tools.tasks"), href: "/tasks" },
                { label: aboutLabels[locale] || "About Us", href: ABOUT_PATH },
            ],
        },
    ];
    const [remoteConfig, setRemoteConfig] = useState<HtmlSiteFooterConfig>(DEFAULT_HTML_SITE_FOOTER_CONFIG);

    useEffect(() => {
        if (configOverride) return;
        const controller = new AbortController();
        void fetchPublicHtmlSiteFooterConfig(controller.signal).then((cfg) => {
            setRemoteConfig(cfg);
        });
        return () => controller.abort();
    }, [configOverride]);

    const cfg = configOverride || remoteConfig;
    const pageConfig = pagePath && Array.isArray(cfg.sitePages) ? cfg.sitePages.find((page) => page.path === pagePath) : undefined;
    const showFooter = forceShow || (cfg.enabled && (!pageConfig || pageConfig.showFooter));

    useEffect(() => {
        const footer = footerRef.current;
        const Observer = footer?.ownerDocument.defaultView?.IntersectionObserver;
        if (!showFooter || !footer || !Observer) return;
        const observer = new Observer(([entry]) => footer.toggleAttribute("data-footer-in-view", entry.isIntersecting));
        observer.observe(footer);
        return () => observer.disconnect();
    }, [showFooter]);

    const socialLinks = [...cfg.socialLinks];
    if (!socialLinks.some(({ id }) => id.toLowerCase() === "wechat-channels")) {
        socialLinks.push({ id: "wechat-channels", name: copy.wechatChannels, href: "", handle: "" });
    }
    socialLinks.sort((a, b) => channelRank(a.id) - channelRank(b.id));
    const copyText = (field: keyof typeof content.legacy, saved: string) => (!saved || saved === content.legacy[field] ? copy[field] : t(saved));

    if (!showFooter) return null;

    return (
        <footer ref={footerRef} className="supdance-site-footer relative mt-20 border-t border-white/10 bg-[#0a0a09] pt-16 pb-12 overflow-hidden text-[#f7f7f5]">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-12 relative z-10">
                {/* TIER 3: 产品体系、开发者生态、合规政策与技术订阅 */}
                <div className="supdance-footer-grid pb-12 border-b border-white/10">
                    {/* 第 1 列：品牌徽标与企业愿景 (占据 4 列) */}
                    <div className="supdance-footer-brand flex flex-col items-start space-y-4">
                        <Link to="/" className="group flex flex-col items-start gap-1.5 cursor-pointer no-underline" aria-label={`${cfg.brandName} · ${copy.home}`}>
                            <img src="/supdance-footer-logo.png" alt={cfg.brandName} className="supdance-footer-logo" width="1000" height="220" />
                            <span className="text-xs font-mono tracking-wider text-[#8e8e8a] uppercase">{copyText("slogan", cfg.brandSlogan)}</span>
                        </Link>

                        <p className="text-xs text-[#8e8e8a] leading-relaxed max-w-sm m-0">{copyText("vision", cfg.brandVision)}</p>

                        <div className="pt-2 text-xs font-mono text-[#8e8e8a] space-y-1">
                            <a href={`mailto:${cfg.supportEmail}`} className="text-[#8e8e8a] hover:text-[#f7f7f5] transition-colors no-underline">
                                {cfg.supportEmail}
                            </a>
                        </div>

                        {/* 品牌官方社交与社区入口 */}
                        <div className="pt-3 flex flex-col items-start gap-2.5">
                            <span className="text-[11px] font-mono text-[#8e8e8a] tracking-wider uppercase">{copyText("channels", cfg.officialChannelsText)}</span>
                            <div className="flex items-center flex-wrap gap-2">
                                {socialLinks.map((item) => {
                                    const href = safeSocialHref(item.href);
                                    if (item.id.toLowerCase() === "wechat-channels" && !href) {
                                        return (
                                            <span key={item.id} role="img" aria-label={copy.wechatChannels} title={copy.wechatChannels} data-social={item.id} className="supdance-footer-unlinked-channel">
                                                <SocialVectorIcon id={item.id} />
                                            </span>
                                        );
                                    }
                                    if (!href) return null;
                                    const label = (item.handle ? `${item.name} (${item.handle})` : item.name).replace("QQ 交流群", copy.qqGroup).replace("SupDance 官方群", copy.qqOfficial).replace("小红书 (RED)", copy.red);
                                    return (
                                        <a
                                            key={item.id}
                                            href={href}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={`relative flex items-center justify-center size-11 rounded-xl bg-white/5 border border-white/10 text-[#8e8e8a] motion-safe:transition-all motion-safe:duration-200 cursor-pointer motion-safe:hover:scale-105 motion-safe:active:scale-95 ${getSocialHoverClass(item.id)}`}
                                            title={label}
                                            aria-label={label}
                                            data-social={item.id}
                                        >
                                            <SocialVectorIcon id={item.id} />
                                        </a>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* 第 2 & 3 列：导航链接矩阵 (各占 2 列) */}
                    {toolColumns.map((col, idx) => (
                        <div key={`${col.title}-${idx}`} data-footer-link-section>
                            <h2 className="supdance-footer-heading">{col.title}</h2>
                            <ul className="supdance-footer-discovery-list">
                                {col.links.map((lnk, lIdx) => (
                                    <li key={`${lnk.label}-${lIdx}`}>
                                        <SmartLink href={lnk.href} className="text-[#8e8e8a] hover:text-[#f7f7f5] transition-colors no-underline">
                                            {lnk.label}
                                        </SmartLink>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}

                    <div data-footer-discovery="models" data-footer-model-columns>
                        {modelColumns.map(({ column, models }) => (
                            <div key={column} data-footer-model-column={column}>
                                {models.map(({ category, featured, href, brands }) => {
                                    const title = copy[category as keyof typeof copy];
                                    return (
                                        <section key={category} data-model-category={category} data-footer-link-section>
                                            <h2 className="supdance-footer-heading">{title}</h2>
                                            <ul>
                                                <li>
                                                    <SmartLink href={href} className="supdance-footer-model">
                                                        {featured.map((model) => (
                                                            <span key={model} data-featured-model>
                                                                {model}
                                                            </span>
                                                        ))}
                                                    </SmartLink>
                                                </li>
                                            </ul>
                                            <details className="supdance-footer-all-models" data-footer-all-models>
                                                <summary aria-label={`${title} · ${copy.moreModels}`}>{copy.moreModels}</summary>
                                                <ul>
                                                    {brands.map(({ brand, models }) => (
                                                        <li key={brand} data-model-brand={brand}>
                                                            <strong>{brand}</strong>
                                                            <ul>
                                                                {models.map((model) => (
                                                                    <li key={model}>{model}</li>
                                                                ))}
                                                            </ul>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </details>
                                        </section>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                    <section data-footer-discovery="mcp" data-footer-link-section>
                        <h2 className="supdance-footer-heading">{copy.integrations}</h2>
                        <ul className="supdance-footer-discovery-list">
                            {content.connections.flat().map(({ id, label }) => (
                                <li key={id}>
                                    <SmartLink href={`/integrations?platform=${id}`}>{label}</SmartLink>
                                </li>
                            ))}
                        </ul>
                    </section>
                    <div data-footer-link-section>
                        <h2 className="supdance-footer-heading">{copy.support}</h2>
                        <ul className="supdance-footer-discovery-list">
                            {[
                                { label: t("legal.terms"), href: "/terms" },
                                { label: t("legal.privacy"), href: "/privacy" },
                                { label: t("legal.aup"), href: "/aup" },
                                { label: labels.center, href: "/legal" },
                                { label: t("nav.pricing"), href: "/pricing.html" },
                                { label: "MCP", href: "/mcp" },
                                { label: labels.contact, href: `mailto:${cfg.supportEmail}` },
                            ].map((item) => (
                                <li key={item.href}>
                                    <SmartLink href={item.href} className="text-[#8e8e8a] hover:text-[#f7f7f5] transition-colors no-underline">
                                        {item.label}
                                    </SmartLink>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* TIER 4: 底部版权标识、技术底座致敬与安全状态条 */}
                <div className="pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-[11px] font-mono text-[#70706b]">
                    <div className="flex flex-wrap items-center gap-2">
                        <span>© {new Date().getFullYear()} Supdance</span>
                        {cfg.icpNumber && (
                            <>
                                <span className="hidden sm:inline">·</span>
                                <a href={cfg.icpHref || "https://beian.miit.gov.cn/"} target="_blank" rel="noopener noreferrer" className="text-[#70706b] hover:text-[#f7f7f5] transition-colors no-underline">
                                    {cfg.icpNumber.replace(/^备案编号[：:]\s*/, `${copy.icp} · `)}
                                </a>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </footer>
    );
}

export default SupdanceAboutFooter;
