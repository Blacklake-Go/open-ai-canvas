import { useState } from "react";
import { recoverGenerationTaskMedia } from "@/services/api/task-center";
import { Disc3, Pause, Play } from "lucide-react";
import { CachedResourceImage } from "@/components/cached-resource-image";
import { useI18n } from "@/supdance/plugins/i18n";
import { useMusicStore } from "../stores/use-music-store";
import { musicOutputLabel, musicTime } from "../services/music-tools";
import type { MusicTask, MusicOutput } from "../services/music-api";
import { TaskCard } from "./task-card";
import { useMusicCover } from "./music-cover-controls";
import { MusicTrackActions } from "./music-track-actions";

type Props = {
    task: MusicTask;
    favorites: ReadonlySet<string>;
    onlyFavorites: boolean;
    selectedOutputId?: string;
    onSelect: (output: MusicOutput) => void;
    onFavorite: (output: MusicOutput) => void;
    onDetails: (output?: MusicOutput) => void;
    onTrim: (output: MusicOutput) => void;
    onAdvanced?: (output: MusicOutput) => void;
    onAsset: (output: MusicOutput) => Promise<void>;
};

export function TrackList({ task, favorites, onlyFavorites, selectedOutputId, onSelect, onFavorite, onDetails, onTrim, onAsset, onAdvanced }: Props) {
    const { t } = useI18n();
    const currentlyPlaying = useMusicStore((s) => (s.isPlaying ? s.playingTaskId : null));
    const toggle = useMusicStore((s) => s.togglePlayback);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const title = task.title || t("music.default_track_title");
    const cover = useMusicCover(task.userId, task.taskId, Boolean(task.coverSupported && task.cover?.status === "pending"), task.cover);
    const coverKey = cover.data?.storageKey;
    const model = task.model.split("::").at(-1);
    if (task.status !== "completed" || !task.outputs?.length) return <TaskCard task={task} onDetails={onDetails} />;
    const recover = async () => {
        setError("");
        setBusy(true);
        try {
            await recoverGenerationTaskMedia(task.taskId);
            await useMusicStore.getState().loadTasks();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : t("music.download_failed"));
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className="music-record-group">
            {task.outputs
                .filter((output) => !onlyFavorites || favorites.has(output.id))
                .map((output) => {
                    const variant = musicOutputLabel(output, t);
                    const active = currentlyPlaying === output.id;
                    return (
                        <article key={output.id} aria-label={title + " · " + variant} data-output-id={output.id} className={"music-record" + (selectedOutputId === output.id ? " is-selected" : "")}>
                            <button
                                className="music-cover"
                                type="button"
                                aria-label={t(active ? "music.player_pause" : "music.player_play") + " · " + variant}
                                data-has-art={coverKey ? true : undefined}
                                data-playing={active ? true : undefined}
                                disabled={!output.audioUrl}
                                onClick={() => {
                                    if (output.audioUrl) {
                                        onSelect(output);
                                        toggle(output.id, output.audioUrl);
                                    }
                                }}
                            >
                                {coverKey ? (
                                    <CachedResourceImage storageKey={coverKey} variant="thumbnail" alt="" className="absolute inset-0 size-full object-cover" fallback={<Disc3 size={20} className="music-disc" aria-hidden />} />
                                ) : (
                                    <Disc3 size={20} className="music-disc" aria-hidden />
                                )}
                                <span className="music-cover-control">{active ? <Pause size={16} /> : <Play size={16} />}</span>
                            </button>
                            <button type="button" className="music-record-title" aria-current={selectedOutputId === output.id ? "true" : undefined} onClick={() => onSelect(output)}>
                                <strong>{title}</strong>
                                <span>{[variant, output.durationMs ? musicTime(output.durationMs / 1000) : "", model].filter(Boolean).join(" · ")}</span>
                            </button>
                            <MusicTrackActions
                                task={task}
                                output={output}
                                favorite={favorites.has(output.id)}
                                onFavorite={() => onFavorite(output)}
                                onDetails={() => onDetails(output)}
                                onTrim={() => onTrim(output)}
                                onAsset={() => onAsset(output)}
                                onAdvanced={onAdvanced && (() => onAdvanced(output))}
                            />
                        </article>
                    );
                })}
            {task.canRecoverMedia && (
                <button type="button" disabled={busy} className="music-asset-link" onClick={() => void recover()}>
                    {t("music.retry_archive")}
                </button>
            )}
            {error && (
                <p className="music-list-error" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}
