import { useState } from "react";
import { Disc3, Pause, Play } from "lucide-react";
import { CachedResourceImage } from "@/components/cached-resource-image";
import { AppDrawer } from "@/components/ui/product/app-drawer";
import { useI18n } from "@/supdance/plugins/i18n";
import type { MusicOutput, MusicTask } from "../services/music-api";
import { musicOutputLabel, musicTime } from "../services/music-tools";
import { useMusicStore } from "../stores/use-music-store";
import { MusicTrackActions } from "./music-track-actions";

export type MusicQueueItem = { task: MusicTask; output: MusicOutput };
export type MusicFavorites = { ids: ReadonlySet<string>; toggle: (id: string) => void };
export type MusicQueueActions = {
    details: (item: MusicQueueItem) => void;
    trim: (item: MusicQueueItem) => void;
    asset: (item: MusicQueueItem) => Promise<void>;
    advanced?: (item: MusicQueueItem) => void;
    createStyle?: (item: MusicQueueItem) => void;
    openPage?: () => void;
};

export function useMusicFavorites(userId?: string): MusicFavorites {
    const key = "supdance:music:favorites:" + userId;
    const [ids, setIds] = useState<Set<string>>(() => {
        try {
            const stored: unknown = JSON.parse(localStorage.getItem(key) || "[]");
            return new Set(Array.isArray(stored) ? stored.filter((id) => typeof id === "string") : []);
        } catch {
            return new Set();
        }
    });
    const toggle = (id: string) => {
        const next = new Set(ids);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setIds(next);
        try {
            localStorage.setItem(key, JSON.stringify([...next]));
        } catch {
            /* Keep session favorites in private browsing. */
        }
    };
    return { ids, toggle };
}

export function MusicPlaybackQueue({
    open,
    onClose,
    items,
    selectedId,
    onPlay,
    favorites,
    actions,
}: {
    open: boolean;
    onClose: () => void;
    items: MusicQueueItem[];
    selectedId: string;
    onPlay: (item: MusicQueueItem) => void;
    favorites: MusicFavorites;
    actions: MusicQueueActions;
}) {
    const { t } = useI18n();
    const playingId = useMusicStore((state) => (state.isPlaying ? state.playingTaskId : null));
    const [menuId, setMenuId] = useState<string | null>(null);
    const close = () => {
        setMenuId(null);
        onClose();
    };
    return (
        <AppDrawer rootClassName="plugin-music-generation music-queue-drawer" title={t("music.track_queue")} closable={{ "aria-label": t("common.close") }} open={open} keyboard={menuId === null} onClose={close} width="min(100vw, 26rem)">
            {items.length === 0 ? (
                <p>{t("music.track_playing_empty")}</p>
            ) : (
                <ul className="music-queue-list">
                    {items.map((item) => {
                        const { task, output } = item;
                        const isShowcase = task.model === "showcase";
                        const title = task.title || t("music.default_track_title");
                        const current = selectedId === output.id;
                        const playing = playingId === output.id;
                        const favorite = favorites.ids.has(output.id);
                        const coverKey = task.cover?.storageKey;
                        const coverUrl = task.coverUrl;
                        const hasArt = Boolean(coverKey || coverUrl);
                        const subtitle = isShowcase
                            ? [task.author || "", output.durationMs ? musicTime(output.durationMs / 1000) : ""].filter(Boolean).join(" · ")
                            : [musicOutputLabel(output, t), output.durationMs ? musicTime(output.durationMs / 1000) : "", task.model.split("::").at(-1)].filter(Boolean).join(" · ");
                        const disc = <Disc3 size={20} className="music-disc" aria-hidden />;
                        const play = () => {
                            if (playing) useMusicStore.getState().pauseAudio();
                            else onPlay(item);
                        };
                        return (
                            <li key={output.id} className={`music-record${current ? " is-selected" : ""}`}>
                                <button
                                    type="button"
                                    className="music-cover"
                                    aria-label={`${t(playing ? "music.player_pause" : "music.player_play")} · ${title}`}
                                    onClick={play}
                                    disabled={!output.audioUrl}
                                    data-playing={playing || undefined}
                                    data-has-art={hasArt || undefined}
                                >
                                    {hasArt ? <CachedResourceImage storageKey={coverKey} src={coverUrl} variant="thumbnail" alt="" className="absolute inset-0 size-full object-cover" fallback={disc} /> : disc}
                                    <span className="music-cover-control">{playing ? <Pause size={16} /> : <Play size={16} />}</span>
                                </button>
                                <button type="button" className="music-record-title" aria-current={current || undefined} onClick={play}>
                                    <strong>{title}</strong>
                                    {subtitle ? <span>{subtitle}</span> : null}
                                </button>
                                <MusicTrackActions
                                    task={task}
                                    output={output}
                                    favorite={favorite}
                                    label={`${t("music.track_actions")} · ${title}`}
                                    onFavorite={() => favorites.toggle(output.id)}
                                    onMenuOpenChange={(visible) => setMenuId((currentMenu) => (visible ? output.id : currentMenu === output.id ? null : currentMenu))}
                                    onOpenPage={() => {
                                        close();
                                        actions.openPage?.();
                                    }}
                                    onDetails={() => {
                                        close();
                                        actions.details(item);
                                    }}
                                    onTrim={() => {
                                        close();
                                        actions.trim(item);
                                    }}
                                    onAsset={() => actions.asset(item)}
                                    onAdvanced={
                                        actions.advanced &&
                                        (() => {
                                            close();
                                            actions.advanced?.(item);
                                        })
                                    }
                                    onCreateStyle={
                                        actions.createStyle &&
                                        (() => {
                                            close();
                                            actions.createStyle?.(item);
                                        })
                                    }
                                />
                            </li>
                        );
                    })}
                </ul>
            )}
        </AppDrawer>
    );
}
