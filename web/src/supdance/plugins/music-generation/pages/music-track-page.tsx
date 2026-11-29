import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Bot, ChevronRight, Disc3 } from "lucide-react";
import { Button } from "antd";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState, WorkspaceState } from "@/components/layout/workspace-state";
import { IconButton } from "@/components/ui/base/buttons";
import { translate } from "@/i18n";
import { ApiError } from "@/services/api/request";
import { useGlobalAgentStore } from "@/stores/use-global-agent-store";
import { useUserStore } from "@/stores/use-user-store";
import { useI18n } from "@/supdance/plugins/i18n";
import { MusicTrackPlayer } from "../components/music-track-player";
import { MusicExpandedPlayer } from "../components/music-expanded-player";
import { useMusicFavorites, type MusicQueueItem } from "../components/music-playback-queue";
import { WaveformPlayer } from "../components/waveform-player";
import { listSiteMusicTasks, querySiteMusicTask } from "../services/music-site-api";
import { useMusicStore } from "../stores/use-music-store";
import { musicOutputLabel } from "../services/music-tools";
import { musicLibraryPath, musicTrackHref, parseMusicOutputIndex } from "../services/music-track-route";
import "../styles/music-track-page.css";

export default function MusicTrackPage() {
    const { taskId, outputIndex: rawIndex } = useParams();
    const outputIndex = parseMusicOutputIndex(rawIndex);
    const userId = useUserStore((s) => s.user?.id);
    const location = useLocation();
    const navigate = useNavigate();
    const { t } = useI18n();
    const [dock, setDock] = useState<HTMLDivElement | null>(null);
    const from = location.state?.from;
    const fromCreate = typeof from === "string" && /^(\/create|\/)(\?[^#]*)?$/.test(from);
    const back = fromCreate ? from : musicLibraryPath;

    return (
        <WorkspacePage fluid scroll={false} className="creation-home plugin-scope-supdance-music-generation plugin-music-generation plugin-music-track-page">
            <div className="music-track-layout">
                <div className="plugin-music-track-scroll app-workspace-scroll">
                    <div className="plugin-music-track-shell" data-plugin-scope="supdance-music-generation" data-i18n-ignore="true">
                        <div className="plugin-music-track-toolbar plugin-music-track-navigation">
                            <Button htmlType="button" icon={<ArrowLeft size={16} aria-hidden />} className="min-h-11" onClick={() => void navigate(back)}>
                                {t(fromCreate ? "music.track_back_to_create" : "music.track_back_to_studio")}
                            </Button>
                            <IconButton icon={Bot} className="size-11" aria-label={translate("shell.palette.agent")} title={translate("shell.palette.agent")} onClick={() => useGlobalAgentStore.getState().openAgent()} />
                        </div>
                        {userId && taskId && outputIndex !== undefined ? <MusicTrackContent key={userId} userId={userId} taskId={taskId} outputIndex={outputIndex} dock={dock} /> : <WorkspaceState kind="no-results" title={t("music.track_unavailable")} />}
                    </div>
                </div>
                <div ref={setDock} className="music-track-dock" />
            </div>
        </WorkspacePage>
    );
}

function MusicTrackContent({ userId, taskId, outputIndex, dock }: { userId: string; taskId: string; outputIndex: number; dock: HTMLDivElement | null }) {
    const { t } = useI18n();
    const { state } = useLocation();
    const navigate = useNavigate();
    const refreshAudio = useRef<string | null>(null);
    const [lyricsExpanded, setLyricsExpanded] = useState(false);
    const favorites = useMusicFavorites(userId);
    const history = useQuery({ queryKey: ["music-playback-queue", userId], queryFn: () => listSiteMusicTasks(1, 20), staleTime: 60_000 });
    const query = useQuery({
        queryKey: ["music-track", userId, taskId],
        queryFn: ({ signal }) => {
            const forceRefreshAudio = refreshAudio.current === taskId;
            if (forceRefreshAudio) refreshAudio.current = null;
            return querySiteMusicTask(taskId, false, { signal, forceRefreshAudio });
        },
        gcTime: 0,
        retry: false,
        refetchOnWindowFocus: false,
        initialData: () => history.data?.items.find((work) => work.taskId === taskId && work.userId === userId && work.status === "completed"),
    });
    const task = query.data;

    if (query.isPending) return <WorkspaceLoadingState label={t("music.player_title")} rows={2} />;
    const denied = query.error instanceof ApiError && [403, 404].includes(query.error.status || 0);
    const unavailable = denied || (task && (task.userId !== userId || task.taskId !== taskId || task.status !== "completed"));
    if (unavailable) return <WorkspaceState kind="no-results" title={t("music.track_unavailable")} />;
    if (!task) return <WorkspaceErrorState title={t("music.track_load_failed")} onRetry={() => void query.refetch()} />;
    const output = task.outputs?.find((candidate) => candidate.outputIndex === outputIndex);
    if (!output) return <WorkspaceState kind="no-results" title={t("music.track_unavailable")} />;
    const otherOutputs = task.outputs || [];
    const historyItems = history.data?.items.filter((work) => work.userId === userId && work.status === "completed") ?? [];
    const queueTasks = historyItems.some((work) => work.taskId === taskId) ? historyItems.map((work) => (work.taskId === taskId ? task : work)) : [task, ...historyItems];
    const items = queueTasks.flatMap((work) => (work.outputs ?? []).filter((take) => take.audioUrl).map((take) => ({ task: work, output: take })));
    const currentIndex = items.findIndex((item) => item.output.id === output.id);
    const play = ({ task: work, output: take }: MusicQueueItem) => {
        if (!take.audioUrl) return;
        useMusicStore.getState().togglePlayback(take.id, take.audioUrl);
        if (take.id !== output.id) void navigate(musicTrackHref({ taskId: work.taskId, outputIndex: take.outputIndex }), { replace: true, state });
    };
    const queue = {
        items,
        play,
        previous: currentIndex > 0 ? () => play(items[currentIndex - 1]) : undefined,
        next: currentIndex >= 0 && currentIndex + 1 < items.length ? () => play(items[currentIndex + 1]) : undefined,
    };

    return (
        <>
            {query.isRefetchError && (
                <p className="creation-music-track-error" role="alert">
                    {t("music.track_load_failed")}
                </p>
            )}
            <MusicTrackPlayer
                key={output.id}
                task={task}
                output={output}
                refreshing={query.isFetching}
                onExpand={() => setLyricsExpanded(true)}
                onRefresh={() => {
                    refreshAudio.current = taskId;
                    void query.refetch();
                }}
            />
            {dock &&
                createPortal(
                    <WaveformPlayer
                        taskId={output.id}
                        audioUrl={output.audioUrl}
                        title={task.title}
                        coverKey={task.cover?.storageKey}
                        durationSeconds={(output.durationMs || 0) / 1000}
                        output={output}
                        queue={queue}
                        favorites={favorites}
                        onToggleLyrics={() => setLyricsExpanded(true)}
                    />,
                    dock,
                )}
            <MusicExpandedPlayer task={task} output={output} open={lyricsExpanded} onClose={() => setLyricsExpanded(false)} queue={queue} favorites={favorites} />
            {otherOutputs.length > 1 && (
                <section className="creation-music-card plugin-music-track-versions" aria-labelledby="music-track-versions-heading">
                    <h2 id="music-track-versions-heading" className="creation-music-card-title">
                        {t("music.track_versions")}
                    </h2>
                    <ul>
                        {otherOutputs.map((track) => (
                            <li key={track.id}>
                                <Link
                                    className={`product-collection-card creation-music-song-card${track.id === output.id ? " is-selected" : ""}`}
                                    to={musicTrackHref({ taskId, outputIndex: track.outputIndex })}
                                    replace
                                    state={state}
                                    aria-current={track.id === output.id ? "page" : undefined}
                                >
                                    <Disc3 size={18} aria-hidden />
                                    <span>{musicOutputLabel(track, t)}</span>
                                    <ChevronRight className="creation-music-song-chevron" aria-hidden />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </>
    );
}
