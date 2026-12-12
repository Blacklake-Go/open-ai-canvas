import { ChevronLeft, ChevronRight, ExternalLink, Heart, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { useI18n } from "@/supdance/plugins/i18n";

import { useDiscoveryPreviewStore } from "../stores/use-discovery-preview-store";
import type { QueueTrack } from "../types";
import { isSafeExternalUrl } from "../utils/discovery-actions";
import { DiscoveryCover } from "./discovery-atoms";
import { DiscoveryTrackActionsMenu, type DiscoveryTrackMenuHandlers } from "./discovery-track-actions-menu";

/**
 * Asset preview overlay.
 *
 * Shows the real inspiration asset large: the poster image, its title, credit,
 * category and the original prompt, plus Favorite, Create in this style,
 * validated source link, and the full unified track actions dropdown.
 */
export function DiscoveryAssetPreview({ favoriteIds, favoritePending, menuHandlers }: { favoriteIds: Set<string>; favoritePending: Set<string>; menuHandlers: DiscoveryTrackMenuHandlers }) {
    const { t } = useI18n();
    const list = useDiscoveryPreviewStore((state) => state.list);
    const index = useDiscoveryPreviewStore((state) => state.index);
    const open = useDiscoveryPreviewStore((state) => state.open);
    const close = useDiscoveryPreviewStore((state) => state.close);
    const next = useDiscoveryPreviewStore((state) => state.next);
    const previous = useDiscoveryPreviewStore((state) => state.previous);
    const track = list[index] ?? null;
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const [menuOpen, setMenuOpen] = useState(false);

    useEffect(() => {
        if (!open || menuOpen) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.defaultPrevented) return;
            const target = event.target;
            if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true'], [role='menu']")) return;
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                event.preventDefault();
                if (event.key === "ArrowRight") next();
                else previous();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, menuOpen, next, previous]);

    // Keep the modal mounted while it closes so its focus restoration runs.
    if (!track) return null;

    const isFavorite = favoriteIds.has(track.id);
    const favoriteBusy = favoritePending.has(track.id);
    const safeSourceUrl = isSafeExternalUrl(track.sourceUrl) ? track.sourceUrl : null;

    const previewMenuHandlers: DiscoveryTrackMenuHandlers = {
        onViewAsset: (item, ctx) => menuHandlers.onViewAsset(item, ctx),
        onToggleFavorite: (item) => menuHandlers.onToggleFavorite(item),
        onOpenDetails: (item) => {
            close();
            menuHandlers.onOpenDetails(item);
        },
        onCreateFromTrack: (item) => {
            close();
            menuHandlers.onCreateFromTrack(item);
        },
        onUseForMv: (item) => {
            close();
            menuHandlers.onUseForMv(item);
        },
        onOpenMusicStudio: (item) => {
            close();
            menuHandlers.onOpenMusicStudio(item);
        },
        onAddToProject: (item) => {
            close();
            menuHandlers.onAddToProject(item);
        },
    };

    return (
        <AppModal
            open={open}
            onCancel={close}
            afterOpenChange={(visible) => {
                if (visible) closeButtonRef.current?.focus();
                else setMenuOpen(false);
            }}
            keyboard={!menuOpen}
            centered
            flush
            footer={null}
            closable={false}
            title={track.title}
            width={1080}
            rootClassName="supdance-music-discovery-drawer"
            styles={{ header: { display: "none" }, container: { background: "transparent", boxShadow: "none" } }}
        >
            <div
                className="md-preview-panel"
                onKeyDown={(event) => {
                    // Native Tab can leave the document without a focusin event.
                    if (event.key !== "Tab" || menuOpen) return;
                    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button, a[href], input, textarea, select, [tabindex]")).filter(
                        (element) => element.tabIndex >= 0 && !element.matches(':disabled, [aria-disabled="true"]') && element.getClientRects().length > 0,
                    );
                    const first = controls[0];
                    const last = controls[controls.length - 1];
                    if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
                        event.preventDefault();
                        (event.shiftKey ? last : first)?.focus();
                    }
                }}
            >
                <button ref={closeButtonRef} type="button" className="md-preview-close" aria-label={t("music.discovery.close")} onClick={close}>
                    <X size={18} aria-hidden="true" />
                </button>

                <div className="md-preview-media">
                    <DiscoveryCover src={track.coverUrl} alt={track.title} iconSize={28} eager />
                </div>

                <div className="md-preview-body">
                    <h3>{track.title}</h3>
                    <p className="md-preview-meta">
                        {track.author}
                        {track.categoryLabel ? ` · ${track.categoryLabel}` : ""}
                    </p>
                    {track.prompt ? (
                        <>
                            <p className="md-preview-label">{t("music.discovery.prompt_label")}</p>
                            <p className="md-preview-prompt">{track.prompt}</p>
                        </>
                    ) : null}
                    <div className="md-preview-actions">
                        <button type="button" className="md-button" data-variant="primary" onClick={() => previewMenuHandlers.onCreateFromTrack(track)}>
                            <Sparkles size={14} aria-hidden="true" />
                            {t("music.discovery.create_from_style")}
                        </button>
                        <button type="button" className="md-button" disabled={favoriteBusy} onClick={() => previewMenuHandlers.onToggleFavorite(track)}>
                            <Heart size={14} fill={isFavorite ? "currentColor" : "none"} aria-hidden="true" />
                            {isFavorite ? t("music.discovery.unfavorite") : t("music.discovery.favorite")}
                        </button>
                        {safeSourceUrl ? (
                            <a className="md-button" href={safeSourceUrl} target="_blank" rel="noreferrer noopener">
                                <ExternalLink size={14} aria-hidden="true" />
                                {t("music.discovery.source_link")}
                            </a>
                        ) : null}
                        <DiscoveryTrackActionsMenu track={track} context={list} isFavorite={isFavorite} favoriteBusy={favoriteBusy} triggerClassName="md-icon-button" onMenuOpenChange={setMenuOpen} {...previewMenuHandlers} />
                    </div>
                </div>

                {list.length > 1 ? (
                    <>
                        <button type="button" className="md-preview-nav" data-dir="prev" aria-label={t("music.discovery.previous")} onClick={previous}>
                            <ChevronLeft size={20} aria-hidden="true" />
                        </button>
                        <button type="button" className="md-preview-nav" data-dir="next" aria-label={t("music.discovery.next")} onClick={next}>
                            <ChevronRight size={20} aria-hidden="true" />
                        </button>
                        <p className="md-preview-counter">
                            {index + 1} / {list.length}
                        </p>
                    </>
                ) : null}
            </div>
        </AppModal>
    );
}
