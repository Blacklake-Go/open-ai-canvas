import { App, Dropdown, type MenuProps } from "antd";
import { Download, ExternalLink, FolderPlus, Heart, Info, Maximize2, MoreHorizontal, Pause, Play, Share2, SlidersHorizontal, Sparkles, Video } from "lucide-react";
import { useRef, useState } from "react";

import { useI18n } from "@/supdance/plugins/i18n";
import { useMusicStore } from "@/supdance/plugins/music-generation/stores/use-music-store";

import type { QueueTrack } from "../types";
import { MUSIC_STUDIO_PATH, discoverySharePath, isSafeExternalUrl, resolveDownloadUrl } from "../utils/discovery-actions";

export interface DiscoveryTrackMenuHandlers {
    /**
     * Play the track and take the user to the full player.
     *
     * Optional: homepage rows keep their inline play/pause when it is absent, while
     * the music studio supplies it so one click both starts audio and opens the
     * lyrics page.
     */
    onPlayTrack?: (track: QueueTrack, context?: QueueTrack[]) => void;
    onViewAsset: (track: QueueTrack, context?: QueueTrack[]) => void;
    onOpenDetails: (track: QueueTrack) => void;
    onToggleFavorite: (track: QueueTrack) => void;
    onCreateFromTrack: (track: QueueTrack) => void;
    onUseForMv: (track: QueueTrack) => void;
    onOpenMusicStudio: (track: QueueTrack) => void;
    onAddToProject: (track: QueueTrack) => void;
}

/**
 * Compact floating track actions menu aligned with the music studio's
 * Dropdown pattern, shared across homepage cards, column/playlist drawers,
 * and asset previews.
 */
export function DiscoveryTrackActionsMenu({
    track,
    context,
    isFavorite,
    favoriteBusy = false,
    onPlayTrack,
    onViewAsset,
    onOpenDetails,
    onToggleFavorite,
    onCreateFromTrack,
    onUseForMv,
    onOpenMusicStudio,
    onAddToProject,
    onMenuOpenChange,
    triggerClassName,
    triggerLabel,
}: DiscoveryTrackMenuHandlers & {
    track: QueueTrack;
    context?: QueueTrack[];
    isFavorite: boolean;
    favoriteBusy?: boolean;
    onMenuOpenChange?: (open: boolean) => void;
    triggerClassName?: string;
    triggerLabel?: string;
}) {
    const { t } = useI18n();
    const { message: toast } = App.useApp();
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const playingTaskId = useMusicStore((state) => state.playingTaskId);
    const isPlaying = useMusicStore((state) => state.isPlaying);
    const isPlayableAudio = track.mediaType === "audio" && track.isPlayable && Boolean(track.audioUrl);
    const isTrackPlaying = isPlayableAudio && isPlaying && playingTaskId === track.id;

    const changeMenu = (next: boolean) => {
        setOpen(next);
        onMenuOpenChange?.(next);
    };

    const copyLink = async () => {
        try {
            const shareBase = track.source === "discovery" || track.mediaType === "audio" ? MUSIC_STUDIO_PATH : "/create";
            const url = new URL(discoverySharePath(track.id, shareBase), window.location.origin).href;
            await navigator.clipboard.writeText(url);
            toast.success(t("music.discovery.link_copied"));
        } catch {
            toast.error(t("music.track_copy_failed"));
        }
    };

    const downloadUrl = resolveDownloadUrl(track);
    const safeSourceUrl = isSafeExternalUrl(track.sourceUrl) ? track.sourceUrl : null;
    const label = triggerLabel || t("music.discovery.more_actions");

    const triggerDownload = (href: string) => {
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.download = track.title || "track";
        anchor.rel = "noopener noreferrer";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
    };

    const items: MenuProps["items"] = [
        isPlayableAudio && onPlayTrack
            ? {
                  key: "play",
                  icon: isTrackPlaying ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />,
                  label: t(isTrackPlaying ? "music.discovery.pause" : "music.discovery.play"),
                  onClick: () => {
                      if (isTrackPlaying) {
                          useMusicStore.getState().pauseAudio();
                      } else {
                          onPlayTrack(track, context);
                      }
                  },
              }
            : {
                  key: "view",
                  icon: <Maximize2 size={16} aria-hidden="true" />,
                  label: t("music.discovery.open_asset"),
                  onClick: () => onViewAsset(track, context),
              },
        {
            key: "favorite",
            icon: <Heart size={16} fill={isFavorite ? "currentColor" : "none"} aria-hidden="true" />,
            label: t(isFavorite ? "music.discovery.unfavorite" : "music.discovery.favorite"),
            disabled: favoriteBusy,
            onClick: () => onToggleFavorite(track),
        },
        {
            key: "copy",
            icon: <Share2 size={16} aria-hidden="true" />,
            label: t("music.discovery.copy_link"),
            onClick: () => void copyLink(),
        },
        {
            key: "details",
            icon: <Info size={16} aria-hidden="true" />,
            label: t("music.discovery.detail_title"),
            onClick: () => onOpenDetails(track),
        },
        { type: "divider" },
        {
            key: "create",
            icon: <Sparkles size={16} aria-hidden="true" />,
            label: t("music.discovery.create_from_style"),
            onClick: () => onCreateFromTrack(track),
        },
        {
            key: "mv",
            icon: <Video size={16} aria-hidden="true" />,
            label: t("music.discovery.use_for_mv"),
            onClick: () => onUseForMv(track),
        },
        {
            key: "studio",
            icon: <SlidersHorizontal size={16} aria-hidden="true" />,
            label: t("music.adv_tools"),
            onClick: () => onOpenMusicStudio(track),
        },
        {
            key: "project",
            icon: <FolderPlus size={16} aria-hidden="true" />,
            label: t("music.discovery.add_to_project"),
            onClick: () => onAddToProject(track),
        },
        ...(downloadUrl
            ? [
                  {
                      key: "download",
                      icon: <Download size={16} aria-hidden="true" />,
                      label: t("music.original_download"),
                      onClick: () => triggerDownload(downloadUrl),
                  },
              ]
            : []),
        ...(safeSourceUrl
            ? [
                  {
                      key: "source",
                      icon: <ExternalLink size={16} aria-hidden="true" />,
                      label: t("music.discovery.source_link"),
                      onClick: () => {
                          window.open(safeSourceUrl, "_blank", "noopener,noreferrer");
                      },
                  },
              ]
            : []),
    ];

    return (
        <Dropdown
            trigger={["click"]}
            placement="bottomRight"
            open={open}
            onOpenChange={changeMenu}
            classNames={{ root: "md-track-actions-dropdown" }}
            menu={{
                items,
                onClick: (info) => {
                    info.domEvent.stopPropagation();
                    changeMenu(false);
                },
                onKeyDown: (event) => {
                    if (event.key !== "Escape") return;
                    event.stopPropagation();
                    changeMenu(false);
                    triggerRef.current?.focus();
                },
            }}
        >
            <button
                ref={triggerRef}
                type="button"
                className={triggerClassName || "md-icon-button"}
                aria-label={label}
                title={label}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={(event) => {
                    event.stopPropagation();
                }}
            >
                <MoreHorizontal size={15} aria-hidden="true" />
            </button>
        </Dropdown>
    );
}
