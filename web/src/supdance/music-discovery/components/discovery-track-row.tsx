import { Heart, Maximize2, Pause, Play, Sparkles } from "lucide-react";

import { useI18n } from "@/supdance/plugins/i18n";
import { useMusicStore } from "@/supdance/plugins/music-generation/stores/use-music-store";

import { useDiscoveryPreviewStore } from "../stores/use-discovery-preview-store";
import type { QueueTrack } from "../types";
import { DiscoveryCover, DiscoveryIconButton, formatDuration } from "./discovery-atoms";
import { DiscoveryTrackActionsMenu, type DiscoveryTrackMenuHandlers } from "./discovery-track-actions-menu";

function realTrackAudioUrl(track: Pick<QueueTrack, "audioUrl" | "isPlayable">): string | null {
    if (track.isPlayable === false) return null;
    const explicit = track.audioUrl?.trim();
    return explicit || null;
}

function useTrackPlayback(track: QueueTrack, onPlayTrack?: (track: QueueTrack) => void) {
    const playingTaskId = useMusicStore((state) => state.playingTaskId);
    const isPlaying = useMusicStore((state) => state.isPlaying);
    const audioUrl = realTrackAudioUrl(track);
    const playing = Boolean(audioUrl) && isPlaying && playingTaskId === track.id;

    // Audio starts only from an explicit button click (including keyboard activation), never hover/focus.
    const handleTogglePlay = (event: React.MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        if (!audioUrl) return;
        // A host that owns a full player handles both steps: start audio, then open it.
        if (onPlayTrack) {
            onPlayTrack(track);
            return;
        }
        useMusicStore.getState().togglePlayback(track.id, audioUrl);
    };

    return { hasAudio: Boolean(audioUrl), playing, handleTogglePlay };
}

/**
 * One asset row.
 *
 * The cover toggles audio play/pause only on explicit click,
 * the title opens details, and favourite / create / more are independent
 * action buttons.
 */
export function DiscoveryTrackRow({
    track,
    isFavorite,
    favoriteBusy,
    menuHandlers,
    context,
}: {
    track: QueueTrack;
    isFavorite: boolean;
    favoriteBusy: boolean;
    menuHandlers: DiscoveryTrackMenuHandlers;
    /** Preserved on props for column/drawer caller parity. */
    context?: QueueTrack[];
}) {
    const { t } = useI18n();
    const currentId = useDiscoveryPreviewStore((state) => state.currentId);
    const { hasAudio, playing, handleTogglePlay } = useTrackPlayback(track, menuHandlers.onPlayTrack ? (item) => menuHandlers.onPlayTrack?.(item, context) : undefined);

    const active = currentId === track.id || playing;
    const meta = [track.author, track.categoryLabel ? t(`music.discovery.category.${track.categoryId}`, undefined, track.categoryLabel) : undefined].filter(Boolean).join(" · ");

    return (
        <li className="md-track" data-active={active || undefined} data-playing={playing || undefined}>
            <div className="md-track-art">
                <DiscoveryCover src={track.coverUrl} alt={track.title} />
                {hasAudio ? (
                    <button type="button" className="md-track-play" data-playing={playing || undefined} aria-label={playing ? t("music.discovery.pause") : t("music.discovery.play")} onClick={handleTogglePlay}>
                        {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} fill="currentColor" aria-hidden="true" />}
                    </button>
                ) : (
                    <button
                        type="button"
                        className="md-track-play"
                        aria-label={t("music.discovery.open_asset")}
                        onClick={(event) => {
                            event.stopPropagation();
                            menuHandlers.onViewAsset(track, context);
                        }}
                    >
                        <Maximize2 size={14} aria-hidden="true" />
                    </button>
                )}
            </div>
            <div className="md-track-text">
                <button type="button" className="md-track-title" onClick={() => menuHandlers.onOpenDetails(track)} title={track.title}>
                    {track.title}
                </button>
                <span className="md-track-sub" title={meta}>
                    {meta}
                </span>
            </div>
            <div className="md-track-actions">
                <DiscoveryIconButton label={isFavorite ? t("music.discovery.unfavorite") : t("music.discovery.favorite")} active={isFavorite} disabled={favoriteBusy} onClick={() => menuHandlers.onToggleFavorite(track)}>
                    <Heart size={15} fill={isFavorite ? "currentColor" : "none"} aria-hidden="true" />
                </DiscoveryIconButton>
                <DiscoveryIconButton label={t("music.discovery.create_from_style")} onClick={() => menuHandlers.onCreateFromTrack(track)}>
                    <Sparkles size={15} aria-hidden="true" />
                </DiscoveryIconButton>
                <DiscoveryTrackActionsMenu track={track} context={context} isFavorite={isFavorite} favoriteBusy={favoriteBusy} {...menuHandlers} />
            </div>
        </li>
    );
}

/** Row variant used inside column & playlist drawers, carrying full unified track actions. */
export function DiscoveryQueueRow({
    track,
    isFavorite,
    favoriteBusy,
    menuHandlers,
    onMenuOpenChange,
    context,
}: {
    track: QueueTrack;
    isFavorite: boolean;
    favoriteBusy: boolean;
    menuHandlers: DiscoveryTrackMenuHandlers;
    onMenuOpenChange?: (open: boolean) => void;
    context?: QueueTrack[];
}) {
    const { t } = useI18n();
    const currentId = useDiscoveryPreviewStore((state) => state.currentId);
    const { hasAudio, playing, handleTogglePlay } = useTrackPlayback(track, menuHandlers.onPlayTrack ? (item) => menuHandlers.onPlayTrack?.(item, context) : undefined);

    const active = currentId === track.id || playing;
    const meta = [track.author, track.categoryLabel ? t(`music.discovery.category.${track.categoryId}`, undefined, track.categoryLabel) : undefined].filter(Boolean).join(" · ");

    return (
        <li className="md-track" data-active={active || undefined} data-playing={playing || undefined}>
            <div className="md-track-art">
                <DiscoveryCover src={track.coverUrl} alt={track.title} />
                {hasAudio ? (
                    <button type="button" className="md-track-play" data-playing={playing || undefined} aria-label={playing ? t("music.discovery.pause") : t("music.discovery.play")} onClick={handleTogglePlay}>
                        {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} fill="currentColor" aria-hidden="true" />}
                    </button>
                ) : (
                    <button
                        type="button"
                        className="md-track-play"
                        aria-label={t("music.discovery.open_asset")}
                        onClick={(event) => {
                            event.stopPropagation();
                            menuHandlers.onViewAsset(track, context);
                        }}
                    >
                        <Maximize2 size={14} aria-hidden="true" />
                    </button>
                )}
            </div>
            <div className="md-track-text">
                <button type="button" className="md-track-title" onClick={() => menuHandlers.onOpenDetails(track)} title={track.title}>
                    {track.title}
                </button>
                <span className="md-track-sub" title={meta}>
                    {meta}
                </span>
            </div>
            <div className="md-track-actions">
                <DiscoveryIconButton label={isFavorite ? t("music.discovery.unfavorite") : t("music.discovery.favorite")} active={isFavorite} disabled={favoriteBusy} onClick={() => menuHandlers.onToggleFavorite(track)}>
                    <Heart size={15} fill={isFavorite ? "currentColor" : "none"} aria-hidden="true" />
                </DiscoveryIconButton>
                <DiscoveryIconButton label={t("music.discovery.create_from_style")} onClick={() => menuHandlers.onCreateFromTrack(track)}>
                    <Sparkles size={15} aria-hidden="true" />
                </DiscoveryIconButton>
                <DiscoveryTrackActionsMenu track={track} context={context} isFavorite={isFavorite} favoriteBusy={favoriteBusy} onMenuOpenChange={onMenuOpenChange} {...menuHandlers} />
            </div>
        </li>
    );
}

/** Duration is only rendered when the asset actually reports one. */
export { formatDuration };
