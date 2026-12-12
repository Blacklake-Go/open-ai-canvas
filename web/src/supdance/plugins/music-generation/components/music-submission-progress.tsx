import { useQuery } from "@tanstack/react-query";
import { Disc3, Maximize2, Pause, Play, RefreshCw, X } from "lucide-react";
import { useI18n } from "@/supdance/plugins/i18n";
import { ApiError } from "@/services/api/request";
import { querySiteMusicTask } from "../services/music-site-api";
import type { MusicOutput, MusicTask } from "../services/music-api";
import { useMusicStore } from "../stores/use-music-store";
import "../styles/music-submission-progress.css";

const terminal = new Set(["completed", "failed", "cancelled"]);

/** Follows the receipt rather than whichever older work happens to lead the library. */
export function MusicSubmissionProgress({
    userId,
    taskId,
    onPlay,
    onExpand,
    onDismiss,
}: {
    userId: string;
    taskId: string;
    onPlay: (task: MusicTask, output: MusicOutput) => void;
    onExpand: (task: MusicTask, output: MusicOutput) => void;
    onDismiss: () => void;
}) {
    const { t } = useI18n();
    const playingId = useMusicStore((s) => s.playingTaskId);
    const isPlaying = useMusicStore((s) => s.isPlaying);
    const query = useQuery({
        queryKey: ["music-submission", userId, taskId],
        queryFn: async ({ signal }) => {
            const task = await querySiteMusicTask(taskId, false, { signal, forceRefreshAudio: true });
            if (task.userId !== userId || task.taskId !== taskId) throw new Error("Music task scope mismatch");
            return task;
        },
        retry: (failures, error) => failures < 2 && error instanceof ApiError && error.retryable,
        retryDelay: (attempt, error) => (error instanceof ApiError && error.retryAfterMs != null ? error.retryAfterMs : 1000 * 2 ** attempt),
        refetchInterval: (state) => (state.state.error || (state.state.data && terminal.has(state.state.data.status)) ? false : 3000),
        refetchOnWindowFocus: false,
    });
    const result = query.data;
    const task = result?.userId === userId && result.taskId === taskId ? result : undefined;
    const denied = Boolean(result && !task);
    const outputs = task?.status === "completed" ? (task.outputs ?? []) : [];
    const ready = outputs.some((output) => output.audioUrl);
    return (
        <section className="music-submission-progress" aria-label={t("music.integration_task_heading")} data-task-id={taskId}>
            <div className="music-submission-heading">
                <Disc3 size={24} aria-hidden />
                <div>
                    <strong>{t("music.integration_task_heading")}</strong>
                    <p role="status" aria-live="polite">
                        {query.isError || denied ? t("music.track_load_failed") : task ? t("music.status_" + task.status) : t("common.loading")}
                    </p>
                </div>
                <button type="button" className="music-submission-dismiss" onClick={onDismiss} aria-label={t("common.close")}>
                    <X size={16} />
                </button>
            </div>
            {task?.title && (
                <h3 translate="no" data-i18n-ignore="true">
                    {task.title}
                </h3>
            )}
            {!query.isError && !denied && task?.status !== "failed" && task?.status !== "cancelled" && (
                <p className="music-submission-hint">{t(ready ? "music.integration_ready_hint" : task?.status === "completed" ? "music.integration_no_audio" : "music.integration_task_hint")}</p>
            )}
            {task?.errorMessage && (
                <p role="alert" className="text-destructive" translate="no">
                    {task.errorMessage}
                </p>
            )}
            <div className="music-submission-actions">
                {task &&
                    outputs.map((output, index) => (
                        <div key={output.id}>
                            <button
                                type="button"
                                disabled={!output.audioUrl}
                                onClick={() => onPlay(task, output)}
                                aria-label={`${t(playingId === output.id && isPlaying ? "music.player_pause" : "music.player_play")} · ${t("music.track_number", { number: index + 1 })}`}
                            >
                                {playingId === output.id && isPlaying ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
                                {t("music.track_number", { number: index + 1 })}
                            </button>
                            <button type="button" disabled={!output.audioUrl} onClick={() => onExpand(task, output)} aria-label={t("music.integration_open_player")}>
                                <Maximize2 size={16} />
                            </button>
                        </div>
                    ))}
                {(query.isError || (!ready && task && terminal.has(task.status))) && (
                    <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>
                        <RefreshCw size={15} aria-hidden />
                        {t("common.reload")}
                    </button>
                )}
            </div>
        </section>
    );
}
