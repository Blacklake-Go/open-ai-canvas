import { Play, Pause, Volume2, VolumeX, SkipBack, SkipForward, Repeat1, Maximize2, Minimize2, ArrowRight, Disc3, Heart, ListMusic, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Dropdown } from "antd";
import { CachedResourceImage } from "@/components/cached-resource-image";
import { useI18n } from "@/supdance/plugins/i18n";
import { useMusicStore } from "../stores/use-music-store";
import type { MusicOutput, MusicTask } from "../services/music-api";
import { MusicDownloadButton } from "./music-download-button";
import { MusicSeekControl } from "./music-seek-control";
import { MusicPlaybackQueue, type MusicFavorites, type MusicQueueActions, type MusicQueueItem } from "./music-playback-queue";
import { musicTime } from "../services/music-tools";

export type MusicPlayerQueue = {
    items: MusicQueueItem[];
    play: (item: MusicQueueItem) => void;
    actions: MusicQueueActions;
    previous?: () => void;
    next?: () => void;
};

const playbackRates = [0.75, 1, 1.25, 1.5, 2];

function MusicPlaybackRate({ trackId, audio }: { trackId: string; audio: HTMLAudioElement | null }) {
    const { t, locale } = useI18n();
    const [selection, setSelection] = useState({ trackId, rate: 1 });
    if (selection.trackId !== trackId) setSelection({ trackId, rate: 1 });
    const { rate } = selection;
    useEffect(() => {
        if (!audio) return;
        audio.playbackRate = rate;
        return () => {
            audio.playbackRate = 1;
        };
    }, [audio, rate]);
    const format = new Intl.NumberFormat(locale);
    const label = t("music.track_rate");
    return (
        <Dropdown
            trigger={["click"]}
            placement="topRight"
            menu={{
                selectable: true,
                selectedKeys: [String(rate)],
                items: playbackRates.map((speed) => ({ key: String(speed), label: `${format.format(speed)}×`, onClick: () => setSelection({ trackId, rate: speed }) })),
            }}
        >
            <button type="button" className="music-playback-rate" title={label} aria-label={`${label} ${format.format(rate)}×`} aria-haspopup="menu">
                {format.format(rate)}×
            </button>
        </Dropdown>
    );
}

export function WaveformPlayer({
    taskId,
    audioUrl,
    title,
    durationSeconds = 0,
    output,
    queue,
    favorites,
    coverKey,
    coverUrl,
    docked = true,
    onToggleLyrics,
    showPlaybackRate = false,
    work,
    onRefreshAudio,
}: {
    taskId: string;
    audioUrl?: string;
    title?: string;
    durationSeconds?: number;
    output?: MusicOutput;
    queue?: MusicPlayerQueue;
    favorites?: MusicFavorites;
    coverKey?: string;
    coverUrl?: string;
    docked?: boolean;
    onToggleLyrics?: () => void;
    showPlaybackRate?: boolean;
    work?: MusicTask;
    onRefreshAudio?: () => void | Promise<unknown>;
}) {
    const { t } = useI18n();
    const lyricsLabel = docked ? t("music.track_expand_lyrics", undefined, "Expand lyrics") : t("common.close");
    const [downloadError, setDownloadError] = useState("");
    const [queueOpen, setQueueOpen] = useState(false);
    const playerRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!docked) return;
        const changed = () => window.dispatchEvent(new Event("workspace-bottom-bar-change"));
        const observer = new ResizeObserver(changed);
        if (playerRef.current) observer.observe(playerRef.current);
        changed();
        return () => {
            observer.disconnect();
            queueMicrotask(changed);
        };
    }, [docked]);
    const playing = useMusicStore((s) => s.playingTaskId === taskId && s.isPlaying);
    const current = useMusicStore((s) => (s.playingTaskId === taskId ? s.currentTime : 0));
    const preview = useMusicStore((s) => (s.scrubPreview?.trackId === taskId ? s.scrubPreview.seconds : undefined));
    const audio = useMusicStore((s) => (s.playingTaskId === taskId ? s.audioElement : null));
    const measuredDuration = useMusicStore((s) => (s.playingTaskId === taskId ? s.duration : 0));
    const volume = useMusicStore((s) => s.volume);
    const loop = useMusicStore((s) => s.isLoop);
    const muted = useMusicStore((s) => s.isMuted);
    const error = useMusicStore((s) => (s.playingTaskId === taskId ? s.playbackError : ""));
    const buffering = useMusicStore((s) => s.playingTaskId === taskId && s.buffering);
    const toggle = useMusicStore((s) => s.togglePlayback);
    const setVolume = useMusicStore((s) => s.setAudioVolume);
    const mute = useMusicStore((s) => s.toggleAudioMute);
    const legacyTasks = useMusicStore((s) => (queue ? null : s.tasks));
    const duration = measuredDuration || durationSeconds;
    const legacyQueue = legacyTasks?.flatMap((task) => task.outputs ?? []).filter((item) => item.audioUrl) ?? [];
    const legacyIndex = legacyQueue.findIndex((item) => item.id === taskId);
    const moveLegacy = (index: number) => {
        const item = legacyQueue[index];
        if (item?.audioUrl) useMusicStore.getState().playAudio(item.id, item.audioUrl);
    };
    const previous = queue ? queue.previous : legacyIndex > 0 ? () => moveLegacy(legacyIndex - 1) : undefined;
    const next = queue ? queue.next : legacyIndex >= 0 && legacyIndex + 1 < legacyQueue.length ? () => moveLegacy(legacyIndex + 1) : undefined;
    const favorite = favorites?.ids.has(taskId) ?? false;
    const placeholder = <Disc3 size={20} aria-hidden />;
    const volumeIcon = muted ? <VolumeX size={18} /> : <Volume2 size={18} />;
    const volumeSlider = (className?: string) => <input className={className} type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={(event) => setVolume(Number(event.target.value))} aria-label={t("music.player_volume")} />;
    useEffect(() => {
        if (!queue || !docked || !audio || !next) return;
        const advance = () => {
            const state = useMusicStore.getState();
            if (state.audioElement === audio && !state.isLoop) next();
        };
        audio.addEventListener("ended", advance);
        return () => audio.removeEventListener("ended", advance);
    }, [audio, docked, next, queue]);
    return (
        <div ref={playerRef} data-workspace-bottom-bar={docked ? "" : undefined} className="music-player" role="region" translate="no" data-i18n-ignore="true" aria-label={t("music.player_title", undefined, "Music player")}>
            <div className="music-player-layout">
                <div className="music-player-title">
                    <div className="music-player-thumbnail">{coverKey || coverUrl ? <CachedResourceImage storageKey={coverKey} src={coverUrl} variant="thumbnail" alt="" className="size-full object-cover" fallback={placeholder} /> : placeholder}</div>
                    <div className="music-player-meta">
                        <strong>{title || t("music.default_track_title")}</strong>
                        <span>
                            {musicTime(preview ?? current)} / {duration > 0 ? musicTime(duration) : "—"}
                        </span>
                    </div>
                </div>
                <div className="music-player-controls music-player-primary">
                    {favorites && (
                        <button type="button" aria-label={t(favorite ? "music.track_unfavorite" : "music.favorite_local")} aria-pressed={favorite} onClick={() => favorites.toggle(taskId)}>
                            <Heart size={18} fill={favorite ? "currentColor" : "none"} />
                        </button>
                    )}
                    <button type="button" disabled={!previous} onClick={previous} aria-label={t("music.previous_track", undefined, "Previous track")}>
                        <SkipBack size={18} />
                    </button>
                    <button type="button" className="music-main-play" disabled={!audioUrl} onClick={() => audioUrl && toggle(taskId, audioUrl, work)} aria-label={t(playing ? "music.player_pause" : "music.player_play")} aria-busy={buffering || undefined}>
                        {buffering ? <LoaderCircle size={20} className="animate-spin motion-reduce:animate-none" aria-hidden /> : playing ? <Pause size={20} /> : <Play size={20} />}
                    </button>
                    <button type="button" disabled={!next} onClick={next} aria-label={t("music.next_track", undefined, "Next track")}>
                        <SkipForward size={18} />
                    </button>
                    <button type="button" aria-pressed={loop} onClick={() => useMusicStore.getState().toggleAudioLoop()} title={t("music.loop_one")} aria-label={t("music.loop_one")}>
                        {loop ? <Repeat1 size={17} /> : <ArrowRight size={18} />}
                    </button>
                </div>
                <div className="music-player-controls music-player-utility">
                    {showPlaybackRate && <MusicPlaybackRate trackId={taskId} audio={audio} />}
                    <button type="button" className="music-volume-inline" onClick={mute} aria-label={t(muted ? "music.player_unmute" : "music.player_mute")}>
                        {volumeIcon}
                    </button>
                    {volumeSlider("music-volume")}
                    <details
                        className="music-volume-compact"
                        onBlur={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
                        }}
                        onKeyDown={(event) => {
                            if (event.key !== "Escape" || !event.currentTarget.open) return;
                            event.stopPropagation();
                            event.currentTarget.open = false;
                            event.currentTarget.querySelector("summary")?.focus();
                        }}
                    >
                        <summary aria-label={t("music.player_volume")}>{volumeIcon}</summary>
                        <div className="music-volume-options">
                            <button type="button" onClick={mute} aria-label={t(muted ? "music.player_unmute" : "music.player_mute")}>
                                {volumeIcon}
                            </button>
                            {volumeSlider()}
                        </div>
                    </details>
                    {output && <MusicDownloadButton key={output.id} output={output} title={title || taskId} className="size-11" onFailure={setDownloadError} />}
                    {onToggleLyrics && (
                        <button type="button" aria-haspopup={docked ? "dialog" : undefined} onClick={onToggleLyrics} title={lyricsLabel} aria-label={lyricsLabel}>
                            {docked ? <Maximize2 size={18} /> : <Minimize2 size={18} />}
                        </button>
                    )}
                    {queue && favorites && (
                        <button type="button" aria-label={t("music.track_queue")} aria-haspopup="dialog" aria-expanded={queueOpen} onClick={() => setQueueOpen(!queueOpen)}>
                            <ListMusic size={18} />
                        </button>
                    )}
                </div>
            </div>
            <MusicSeekControl trackId={taskId} audioUrl={audioUrl} current={current} duration={duration} label={t("music.player_progress")} />
            <span role="status" className="sr-only">
                {buffering ? t("music.buffering", undefined, "Buffering audio…") : ""}
            </span>
            {downloadError && <p role="alert">{downloadError}</p>}
            {error && (
                <div role="alert">
                    {t(error, undefined, "Audio could not be played.")}{" "}
                    {onRefreshAudio && (
                        <button
                            type="button"
                            onClick={() =>
                                void Promise.resolve()
                                    .then(onRefreshAudio)
                                    .catch((cause: unknown) => setDownloadError(cause instanceof Error ? cause.message : t("music.playback_failed")))
                            }
                        >
                            {t("music.refresh_audio", undefined, "Refresh audio link")}
                        </button>
                    )}
                </div>
            )}
            {queue && favorites && <MusicPlaybackQueue open={queueOpen} onClose={() => setQueueOpen(false)} items={queue.items} onPlay={queue.play} selectedId={taskId} favorites={favorites} actions={queue.actions} />}
        </div>
    );
}

export default WaveformPlayer;
