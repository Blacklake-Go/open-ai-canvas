import { App } from "antd";
import { ArrowLeft, Download, ExternalLink, FolderPlus, Heart, Maximize2, Pause, Play, Share2, SlidersHorizontal, Sparkles, Video } from "lucide-react";
import { useMemo, useState } from "react";

import { AppDrawer } from "@/components/ui/product/app-drawer";
import { useI18n } from "@/supdance/plugins/i18n";
import { useMusicStore } from "@/supdance/plugins/music-generation/stores/use-music-store";

import type { DiscoveryColumn, DiscoveryPlaylist, DiscoveryUseCase, QueueTrack } from "../types";
import { seedFromPlaylist } from "../utils/creation-backfill";
import { MUSIC_STUDIO_PATH, discoverySharePath, isSafeExternalUrl, resolveDownloadUrl } from "../utils/discovery-actions";
import { DiscoveryCover, formatDuration } from "./discovery-atoms";
import type { DiscoveryTrackMenuHandlers } from "./discovery-track-actions-menu";
import { DiscoveryQueueRow } from "./discovery-track-row";

export type DiscoveryDetailTarget = { kind: "column"; column: DiscoveryColumn; tracks: QueueTrack[] } | { kind: "playlist"; playlist: DiscoveryPlaylist; tracks: QueueTrack[] } | { kind: "track"; track: QueueTrack };

const USE_CASE_FILTERS: { id: "all" | DiscoveryUseCase; labelKey: string }[] = [
    { id: "all", labelKey: "music.discovery.filter_all" },
    { id: "short-drama", labelKey: "music.discovery.filter_short_drama" },
    { id: "ad", labelKey: "music.discovery.filter_ad" },
    { id: "mv", labelKey: "music.discovery.filter_mv" },
    { id: "ambient", labelKey: "music.discovery.filter_ambient" },
    { id: "brand", labelKey: "music.discovery.filter_brand" },
];

/**
 * Detail drawer for a column, a playlist or a single asset.
 *
 * Keeps the category/keyword filter local so "查看更多" opens the same scope the
 * card promised. Every list row carries the full unified track action menu, and
 * opening a single track preserves a one-click return back to the list.
 */
export function DiscoveryDetailDrawer({
    target,
    canGoBack = false,
    onBack,
    onClose,
    favoriteIds,
    favoritePending,
    menuHandlers,
    onCreateFromPlaylist,
    contextTracks,
}: {
    target: DiscoveryDetailTarget | null;
    canGoBack?: boolean;
    onBack?: () => void;
    onClose: () => void;
    favoriteIds: Set<string>;
    favoritePending: Set<string>;
    menuHandlers: DiscoveryTrackMenuHandlers;
    /** Playlist-scoped hand-off; a collection is not the same intent as one member track. */
    onCreateFromPlaylist?: (playlist: DiscoveryPlaylist) => void;
    /** Enclosing track list when viewing a single track so Play keeps queue context. */
    contextTracks?: QueueTrack[];
}) {
    const { t } = useI18n();
    const { message: toast } = App.useApp();
    const [category, setCategory] = useState<"all" | DiscoveryUseCase>("all");
    const [keyword, setKeyword] = useState("");
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);
    const playingTaskId = useMusicStore((state) => state.playingTaskId);
    const isPlaying = useMusicStore((state) => state.isPlaying);

    const baseTracks = useMemo(() => {
        if (!target) return [];
        if (target.kind === "track") return [target.track];
        return target.tracks;
    }, [target]);

    const filtered = useMemo(() => {
        const needle = keyword.trim().toLowerCase();
        return baseTracks.filter((track) => {
            if (category !== "all" && track.useCase !== category) return false;
            if (!needle) return true;
            return [track.title, track.author, track.categoryLabel, track.prompt].filter(Boolean).some((value) => value!.toLowerCase().includes(needle));
        });
    }, [baseTracks, category, keyword]);

    const heading = !target ? "" : target.kind === "column" ? target.column.heading : target.kind === "playlist" ? target.playlist.name : target.track.title;

    const cover = !target ? undefined : target.kind === "column" ? target.column.coverUrl : target.kind === "playlist" ? target.playlist.coverUrl : target.track.coverUrl;

    const subtitle = !target ? "" : target.kind === "column" ? (target.column.reason ?? "") : target.kind === "playlist" ? target.playlist.subtitle : [target.track.author, target.track.categoryLabel].filter(Boolean).join(" · ");

    const single = target?.kind === "track" ? target.track : null;
    const singleDownloadUrl = single ? resolveDownloadUrl(single) : null;
    const singleSourceUrl = single && isSafeExternalUrl(single.sourceUrl) ? single.sourceUrl : null;
    const isSinglePlayableAudio = Boolean(single && single.mediaType === "audio" && single.isPlayable && single.audioUrl);
    const isSinglePlaying = Boolean(isSinglePlayableAudio && single && isPlaying && playingTaskId === single.id);
    const singleDuration = single?.durationSec ? formatDuration(single.durationSec) : "";

    const copySingleLink = async (track: QueueTrack) => {
        try {
            const shareBase = track.source === "discovery" || track.mediaType === "audio" ? MUSIC_STUDIO_PATH : "/create";
            const url = new URL(discoverySharePath(track.id, shareBase), window.location.origin).href;
            await navigator.clipboard.writeText(url);
            toast.success(t("music.discovery.link_copied"));
        } catch {
            toast.error(t("music.track_copy_failed"));
        }
    };

    const closeDrawer = () => {
        setOpenMenuId(null);
        onClose();
    };

    return (
        <AppDrawer open={Boolean(target)} onClose={closeDrawer} keyboard={openMenuId === null} size="large" title={t("music.discovery.detail_title")} closable={{ "aria-label": t("music.discovery.close") }} rootClassName="supdance-music-discovery-drawer">
            {target ? (
                <div className="md-drawer-body">
                    {single && canGoBack && onBack ? (
                        <div>
                            <button type="button" className="md-button md-drawer-back" onClick={onBack}>
                                <ArrowLeft size={14} aria-hidden="true" />
                                {t("music.discovery.back_to_list")}
                            </button>
                        </div>
                    ) : null}

                    <div className="md-drawer-hero">
                        <div className="md-drawer-hero-art">
                            <DiscoveryCover src={cover} alt={heading} iconSize={22} />
                        </div>
                        <div className="md-drawer-meta">
                            <strong>{heading}</strong>
                            {subtitle ? <span>{subtitle}</span> : null}
                            {singleDuration ? <span>{t("music.discovery.detail_duration", { duration: singleDuration })}</span> : null}
                            {!single ? <span>{t("music.discovery.track_count", { count: filtered.length })}</span> : null}
                        </div>
                    </div>

                    {target?.kind === "playlist" && onCreateFromPlaylist ? (
                        <div className="md-drawer-actions">
                            <button type="button" className="md-button" data-variant="primary" onClick={() => onCreateFromPlaylist(target.playlist)}>
                                <Sparkles size={14} aria-hidden="true" />
                                {t("music.discovery.create_from_style")}
                            </button>
                        </div>
                    ) : null}

                    {single ? (
                        <>
                            {single.prompt ? (
                                <div>
                                    <p className="md-preview-label">{t("music.discovery.prompt_label")}</p>
                                    <p className="md-preview-prompt">{single.prompt}</p>
                                </div>
                            ) : null}
                            {single.lyrics?.trim() ? (
                                <div>
                                    <p className="md-preview-label">{t("music.discovery.detail_lyrics")}</p>
                                    <p className="md-preview-prompt">{single.lyrics}</p>
                                </div>
                            ) : single.mediaType === "audio" ? (
                                <div>
                                    <p className="md-preview-label">{t("music.discovery.detail_lyrics")}</p>
                                    <p className="md-track-sub">{t("music.discovery.detail_no_lyrics")}</p>
                                </div>
                            ) : null}
                            <div className="md-drawer-actions">
                                {isSinglePlayableAudio ? (
                                    <button
                                        type="button"
                                        className="md-button"
                                        data-variant="primary"
                                        onClick={() => {
                                            if (isSinglePlaying) {
                                                useMusicStore.getState().pauseAudio();
                                            } else if (menuHandlers.onPlayTrack) {
                                                menuHandlers.onPlayTrack(single, contextTracks?.length ? contextTracks : undefined);
                                            } else if (single.audioUrl) {
                                                useMusicStore.getState().togglePlayback(single.id, single.audioUrl);
                                            }
                                        }}
                                    >
                                        {isSinglePlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}
                                        {isSinglePlaying ? t("music.discovery.pause") : t("music.discovery.play")}
                                    </button>
                                ) : (
                                    <button type="button" className="md-button" data-variant="primary" onClick={() => menuHandlers.onViewAsset(single, contextTracks?.length ? contextTracks : [single])}>
                                        <Maximize2 size={14} aria-hidden="true" />
                                        {t("music.discovery.open_asset")}
                                    </button>
                                )}
                                <button type="button" className="md-button" disabled={favoritePending.has(single.id)} onClick={() => menuHandlers.onToggleFavorite(single)}>
                                    <Heart size={14} fill={favoriteIds.has(single.id) ? "currentColor" : "none"} aria-hidden="true" />
                                    {favoriteIds.has(single.id) ? t("music.discovery.unfavorite") : t("music.discovery.favorite")}
                                </button>
                                <button type="button" className="md-button" onClick={() => void copySingleLink(single)}>
                                    <Share2 size={14} aria-hidden="true" />
                                    {t("music.discovery.copy_link")}
                                </button>
                                <button type="button" className="md-button" onClick={() => menuHandlers.onCreateFromTrack(single)}>
                                    <Sparkles size={14} aria-hidden="true" />
                                    {t("music.discovery.create_from_style")}
                                </button>
                                <button type="button" className="md-button" onClick={() => menuHandlers.onUseForMv(single)}>
                                    <Video size={14} aria-hidden="true" />
                                    {t("music.discovery.use_for_mv")}
                                </button>
                                <button type="button" className="md-button" onClick={() => menuHandlers.onOpenMusicStudio(single)}>
                                    <SlidersHorizontal size={14} aria-hidden="true" />
                                    {t("music.adv_tools")}
                                </button>
                                <button type="button" className="md-button" onClick={() => menuHandlers.onAddToProject(single)}>
                                    <FolderPlus size={14} aria-hidden="true" />
                                    {t("music.discovery.add_to_project")}
                                </button>
                                {singleDownloadUrl ? (
                                    <a className="md-button" href={singleDownloadUrl} download={single.title || "track"} rel="noreferrer noopener">
                                        <Download size={14} aria-hidden="true" />
                                        {t("music.original_download")}
                                    </a>
                                ) : null}
                                {singleSourceUrl ? (
                                    <a className="md-button" href={singleSourceUrl} target="_blank" rel="noreferrer noopener">
                                        <ExternalLink size={14} aria-hidden="true" />
                                        {t("music.discovery.source_link")}
                                    </a>
                                ) : null}
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="md-drawer-toolbar">
                                {USE_CASE_FILTERS.map((filter) => (
                                    <button key={filter.id} type="button" className="md-chip" data-active={category === filter.id || undefined} onClick={() => setCategory(filter.id)}>
                                        {t(filter.labelKey)}
                                    </button>
                                ))}
                            </div>
                            <input className="md-search" type="search" value={keyword} placeholder={t("music.discovery.search_placeholder")} aria-label={t("music.discovery.search_placeholder")} onChange={(event) => setKeyword(event.target.value)} />
                            {filtered.length ? (
                                <ul className="md-drawer-list">
                                    {filtered.map((track) => (
                                        <DiscoveryQueueRow
                                            key={track.id}
                                            track={track}
                                            context={filtered}
                                            isFavorite={favoriteIds.has(track.id)}
                                            favoriteBusy={favoritePending.has(track.id)}
                                            menuHandlers={menuHandlers}
                                            onMenuOpenChange={(open) => setOpenMenuId((prev) => (open ? track.id : prev === track.id ? null : prev))}
                                        />
                                    ))}
                                </ul>
                            ) : (
                                <p className="md-track-sub">{t("music.discovery.no_results")}</p>
                            )}
                        </>
                    )}
                </div>
            ) : null}
        </AppDrawer>
    );
}
