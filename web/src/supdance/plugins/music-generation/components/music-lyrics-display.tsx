import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LocateFixed, Maximize2 } from "lucide-react";
import { Button } from "antd";
import { IconButton } from "@/components/ui/base/buttons";
import { useI18n } from "@/supdance/plugins/i18n";
import { activeMusicLyricIndex, countDraftLyricLines, musicLyricTimeline } from "../services/music-lyric-timeline";
import type { MusicOutput } from "../services/music-api";
import { useMusicLyricAlignment } from "../services/use-music-lyric-alignment";
import { useMusicStore } from "../stores/use-music-store";
import "../styles/music-lyrics-display.css";

function lyricTime(seconds: number) {
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export function MusicLyricsDisplay({
    lyrics,
    instrumental,
    userId,
    taskId,
    output,
    expanded,
    onExpand,
    disableAlignment,
}: {
    lyrics: string;
    instrumental: boolean;
    userId: string;
    taskId: string;
    output: MusicOutput;
    expanded?: boolean;
    onExpand?: () => void;
    disableAlignment?: boolean;
}) {
    const { t } = useI18n();
    const expandLabel = t("music.track_expand_lyrics", undefined, "Expand lyrics");
    const headingId = useId();
    const viewport = useRef<HTMLDivElement>(null);
    const currentRow = useRef<HTMLDivElement>(null);
    const previewRow = useRef<HTMLDivElement>(null);
    const beforePreview = useRef<{ scrollTop: number; seekRevision: number } | null>(null);
    const drag = useRef<{ pointer: number; y: number; scroll: number; touch: boolean } | null>(null);
    const didDrag = useRef(false);
    const [following, setFollowing] = useState(true);
    const [activeIndex, setActiveIndex] = useState(-1);
    const [browseIndex, setBrowseIndex] = useState(-1);
    const active = useMusicStore((state) => state.playingTaskId === output.id && !state.playbackError);
    const measured = useMusicStore((state) => (state.playingTaskId === output.id ? state.duration : 0));
    const seekRevision = useMusicStore((state) => (state.playingTaskId === output.id ? state.seekRevision : 0));
    const preview = useMusicStore((state) => (state.scrubPreview?.trackId === output.id ? state.scrubPreview.seconds : undefined));
    const duration = measured || Math.max(0, output.durationMs || 0) / 1000;
    const alignment = useMusicLyricAlignment(userId, taskId, output, !instrumental && !disableAlignment);
    const cues = instrumental ? undefined : alignment.cues;
    const timeline = useMemo(() => musicLyricTimeline(lyrics, duration, cues), [lyrics, duration, cues]);
    const draftLineCount = useMemo(() => countDraftLyricLines(lyrics), [lyrics]);
    const hasLyrics = timeline.some((row) => !row.section);
    const previewIndex = preview === undefined ? -1 : activeMusicLyricIndex(timeline, preview);

    useEffect(() => {
        if (!hasLyrics) return;
        let frame = 0;
        let lastIndex = -2;
        const paint = () => {
            const playback = useMusicStore.getState();
            const selected = playback.playingTaskId === output.id && !playback.playbackError;
            const audio = playback.audioElement;
            const current = audio && !audio.seeking ? audio.currentTime : playback.currentTime;
            const index = selected ? activeMusicLyricIndex(timeline, current) : -1;
            if (index !== lastIndex) {
                lastIndex = index;
                setActiveIndex(index);
            }
            const cue = timeline[index];
            const start = cue?.start;
            const end = cue?.end;
            if (cue?.timestamped && start != null && end != null && end > start && currentRow.current?.dataset.index === String(index)) {
                currentRow.current.style.setProperty("--music-lyric-progress", `${Math.min(100, Math.max(0, ((current - start) / (end - start)) * 100))}%`);
            }
        };
        const stop = () => {
            cancelAnimationFrame(frame);
            frame = 0;
        };
        const tick = () => {
            paint();
            frame = requestAnimationFrame(tick);
        };
        const sync = () => {
            paint();
            const playback = useMusicStore.getState();
            if (playback.isPlaying && playback.playingTaskId === output.id) {
                if (!frame) frame = requestAnimationFrame(tick);
            } else {
                stop();
            }
        };
        sync();
        const unsubscribe = useMusicStore.subscribe(sync);
        return () => {
            stop();
            unsubscribe();
        };
    }, [activeIndex, hasLyrics, output.id, timeline]);

    useEffect(() => setFollowing(true), [seekRevision]);

    useLayoutEffect(() => {
        const panel = viewport.current;
        if (!panel) return;
        if (preview !== undefined) beforePreview.current ??= { scrollTop: panel.scrollTop, seekRevision };
        else if (beforePreview.current !== null) {
            if (seekRevision === beforePreview.current.seekRevision) panel.scrollTop = beforePreview.current.scrollTop;
            beforePreview.current = null;
        }
        const row = preview !== undefined ? previewRow.current : following ? currentRow.current : null;
        if (!row) return;
        const offset = row.getBoundingClientRect().top - panel.getBoundingClientRect().top;
        panel.scrollTo({
            top: panel.scrollTop + offset - (panel.clientHeight - row.clientHeight) / 2,
            behavior: preview !== undefined || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
    }, [activeIndex, following, previewIndex, preview !== undefined, seekRevision, timeline]);

    const browse = () => {
        const panel = viewport.current;
        if (!panel) return;
        const center = panel.getBoundingClientRect().top + panel.clientHeight / 2;
        let nearest = -1;
        let distance = Infinity;
        for (const row of panel.querySelectorAll<HTMLElement>(".music-lyric-line")) {
            const box = row.getBoundingClientRect();
            const offset = Math.abs((box.top + box.bottom) / 2 - center);
            if (offset >= distance) break;
            nearest = Number(row.dataset.index);
            distance = offset;
        }
        setBrowseIndex(nearest);
    };
    const beginBrowsing = () => {
        if (following && viewport.current) viewport.current.scrollTo({ top: viewport.current.scrollTop, behavior: "instant" });
        setFollowing(false);
        browse();
    };

    return (
        <section className={expanded ? "music-lyrics-display music-lyrics-expanded" : "creation-music-card plugin-music-track-lyrics music-lyrics-display"} aria-labelledby={headingId}>
            <header className="music-lyrics-heading">
                <div>
                    <h2 id={headingId}>{t("music.track_lyrics")}</h2>
                    {timeline.some((row) => row.start !== null && !row.timestamped) && <p className="creation-music-card-meta">{t("music.track_estimated_lyrics")}</p>}
                    {!!cues?.length && cues.length < draftLineCount && (
                        <p className="creation-music-card-meta" role="status">
                            {t("music.track_lyrics_partial_alignment", { aligned: cues.length, total: draftLineCount })}
                        </p>
                    )}
                    {alignment.aligning && (
                        <p className="creation-music-card-meta" role="status">
                            {t("music.track_lyrics_aligning")}
                        </p>
                    )}
                    {!alignment.aligning && alignment.failed && (
                        <p className="creation-music-card-meta" role="status">
                            {t("music.track_lyrics_alignment_failed")}
                        </p>
                    )}
                    {alignment.unavailableReason && <p className="creation-music-card-meta">{t(alignment.unavailableReason === "runtime_unavailable" ? "music.track_lyrics_runtime_unavailable" : "music.track_lyrics_admission_disabled")}</p>}
                </div>
                <div className="music-lyrics-actions">
                    {alignment.canAlign && !alignment.aligning && !expanded && (
                        <Button htmlType="button" className="min-h-11" onClick={() => alignment.align()}>
                            {t("music.track_lyrics_align")}
                        </Button>
                    )}
                    {hasLyrics && active && <IconButton icon={LocateFixed} className="size-11" aria-label={t("music.track_lyrics_follow")} title={t("music.track_lyrics_follow")} aria-pressed={following} onClick={() => setFollowing(!following)} />}
                    {onExpand && <IconButton icon={Maximize2} className="size-11" aria-label={expandLabel} title={expandLabel} aria-haspopup="dialog" onClick={onExpand} />}
                </div>
            </header>
            {hasLyrics ? (
                <div
                    ref={viewport}
                    className="music-lyrics-viewport creation-scrollbar"
                    tabIndex={0}
                    aria-labelledby={headingId}
                    onWheel={beginBrowsing}
                    onScroll={() => {
                        if (!following && preview === undefined) browse();
                    }}
                    onKeyDown={(event) => {
                        if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key)) beginBrowsing();
                    }}
                    onPointerDown={(event) => {
                        didDrag.current = false;
                        if (event.button === 0) {
                            drag.current = { pointer: event.pointerId, y: event.clientY, scroll: event.currentTarget.scrollTop, touch: event.pointerType === "touch" };
                        }
                    }}
                    onPointerMove={(event) => {
                        const start = drag.current;
                        if (!start || start.pointer !== event.pointerId || (!start.touch && event.buttons !== 1)) return;
                        const delta = start.y - event.clientY;
                        if (!didDrag.current && Math.abs(delta) < 5) return;
                        if (!didDrag.current) {
                            didDrag.current = true;
                            if (!start.touch) event.currentTarget.setPointerCapture(event.pointerId);
                            beginBrowsing();
                        }
                        if (!start.touch) event.currentTarget.scrollTop = start.scroll + delta;
                    }}
                    onPointerUp={() => {
                        drag.current = null;
                    }}
                    onPointerCancel={() => {
                        if (drag.current?.touch) beginBrowsing();
                        drag.current = null;
                    }}
                    onClickCapture={(event) => {
                        if (!didDrag.current || event.detail === 0) return;
                        didDrag.current = false;
                        event.stopPropagation();
                        event.preventDefault();
                    }}
                    translate="no"
                >
                    {timeline.map((row, index) => {
                        const current = index === activeIndex;
                        const seconds = row.start;
                        const time = seconds === null ? "" : lyricTime(seconds);
                        const content = (
                            <>
                                <span className="music-lyric-text">
                                    {row.text}
                                    {current && row.timestamped && (
                                        <span className="music-lyric-fill" aria-hidden="true">
                                            {row.text}
                                        </span>
                                    )}
                                </span>
                                {time && <span className="music-lyric-time">{time}</span>}
                            </>
                        );
                        if (row.section)
                            return (
                                <div key={index} className="music-lyric-section">
                                    {row.text}
                                </div>
                            );
                        return (
                            <div
                                key={index}
                                data-index={index}
                                ref={(element) => {
                                    if (current) currentRow.current = element;
                                    if (index === previewIndex) previewRow.current = element;
                                }}
                                className="music-lyric-line"
                                aria-current={current ? "true" : undefined}
                                data-preview={index === previewIndex || undefined}
                                data-browse={(preview === undefined && !following && index === browseIndex) || undefined}
                            >
                                {seconds !== null && output.audioUrl ? (
                                    <button
                                        type="button"
                                        className="music-lyric-row"
                                        onClick={() => {
                                            setFollowing(true);
                                            useMusicStore.getState().seekTrack(output.id, output.audioUrl!, seconds);
                                        }}
                                    >
                                        {content}
                                    </button>
                                ) : (
                                    <div className="music-lyric-row">{content}</div>
                                )}
                            </div>
                        );
                    })}
                </div>
            ) : (
                <p className="music-lyrics-empty">{t(instrumental ? "music.track_instrumental" : "music.track_no_lyrics")}</p>
            )}
        </section>
    );
}
