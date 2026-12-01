import { Button } from "antd";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { AdminSwitch } from "@/pages/admin/ui/controls";
import { PublicSiteHeader } from "@/supdance/components/site-footer/public-site-header";
import { useI18n } from "@/supdance/plugins/i18n";
import { defaultHeaderLinks, publicHeaderLinkLabel } from "../../../../../public/supdance-header-view.js";
import content from "../../../../../public/supdance-footer-content.json";
import type { HtmlFooterLinkItem, HtmlSiteFooterConfig } from "../types";

interface Props {
    config: HtmlSiteFooterConfig;
    onChange: (patch: Partial<HtmlSiteFooterConfig>) => void;
}

const inputClass = "w-full rounded border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1.5 text-[var(--admin-text)]";

export function HeaderManager({ config, onChange }: Props) {
    const { locale, t } = useI18n();
    const header = config.header ?? { enabled: true, links: null };
    const links = header.links ?? defaultHeaderLinks;
    const saveLinks = (next: HtmlFooterLinkItem[]) => onChange({ header: { ...header, links: next } });

    function move(index: number, shift: number) {
        const next = [...links];
        const target = index + shift;
        [next[target], next[index]] = [next[index], next[target]];
        saveLinks(next);
    }

    return (
        <div className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto max-w-5xl space-y-6">
                <section className="space-y-4 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
                    <div className="flex items-center justify-between gap-4">
                        <h2 className="text-base font-semibold">{t("admin.html.header_manager")}</h2>
                        <AdminSwitch aria-label={t("admin.html.global_header")} checked={header.enabled} onChange={(enabled) => onChange({ header: { ...header, enabled } })} />
                    </div>
                    <label className="block space-y-1 text-xs">
                        <span>{t("admin.html.header_brand")}</span>
                        <input className={inputClass} value={config.brandName} onChange={(event) => onChange({ brandName: event.currentTarget.value })} />
                    </label>
                    <p className="text-xs text-[var(--admin-text-secondary)]">{t("admin.html.header_links_help")}</p>
                    <ol className="space-y-2">
                        {links.map((link, index) => (
                            <li className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end" key={index}>
                                <label className="space-y-1 text-xs">
                                    <span>{t("admin.html.header_link_label")}</span>
                                    <input
                                        className={inputClass}
                                        maxLength={80}
                                        placeholder={publicHeaderLinkLabel(content, locale, link.href)}
                                        value={link.label}
                                        onChange={(event) => saveLinks(links.map((item, position) => (position === index ? { ...item, label: event.currentTarget.value } : item)))}
                                    />
                                </label>
                                <label className="space-y-1 text-xs">
                                    <span>{t("admin.html.header_link_url")}</span>
                                    <input className={inputClass} maxLength={2048} required value={link.href} onChange={(event) => saveLinks(links.map((item, position) => (position === index ? { ...item, href: event.currentTarget.value } : item)))} />
                                </label>
                                <div className="flex gap-1">
                                    <Button aria-label={t("admin.html.header_move_up")} icon={<ArrowUp size={14} />} disabled={index === 0} onClick={() => move(index, -1)} />
                                    <Button aria-label={t("admin.html.header_move_down")} icon={<ArrowDown size={14} />} disabled={index === links.length - 1} onClick={() => move(index, 1)} />
                                    <Button aria-label={t("admin.html.header_remove_link")} icon={<Trash2 size={14} />} onClick={() => saveLinks(links.filter((_, position) => position !== index))} />
                                </div>
                            </li>
                        ))}
                    </ol>
                    <Button icon={<Plus size={14} />} disabled={links.length >= 12} onClick={() => saveLinks([...links, { label: "", href: "" }])}>
                        {t("admin.html.header_add_link")}
                    </Button>
                </section>
                <section className="overflow-hidden rounded-xl border border-[var(--admin-border)]">
                    <h3 className="p-3 text-sm font-medium">{t("admin.html.header_preview")}</h3>
                    <PublicSiteHeader pagePath="/legal" configOverride={config} forceShow />
                </section>
            </div>
        </div>
    );
}
