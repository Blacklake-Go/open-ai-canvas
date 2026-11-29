import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { Info, Scissors, SlidersHorizontal } from "lucide-react";
import { Button } from "antd";
import { useI18n } from "@/supdance/plugins/i18n";
import type { MusicOutput, MusicTask } from "../services/music-api";
import { canLocateMusicAsset } from "../services/music-assets";
import { isInstrumentalStem, musicOutputLabel } from "../services/music-tools";
import { useMusicStore } from "../stores/use-music-store";
import { CreationMusicCard } from "./creation-music-card";
import { MusicCoverControls, useMusicCover } from "./music-cover-controls";
import { MusicLyricsDisplay } from "./music-lyrics-display";
import type { MusicQueueActions } from "./music-playback-queue";

export function MusicTrackPlayer({
    task,
    output,
    onRefresh,
    refreshing,
    studio = false,
    onExpand,
    trackActions,
    onOpenGeneralTools,
}: {
    task: MusicTask;
    output: MusicOutput;
    onRefresh: () => void;
    refreshing: boolean;
    studio?: boolean;
    onExpand?: () => void;
    trackActions: Pick<MusicQueueActions, "advanced" | "trim" | "details">;
    onOpenGeneralTools?: () => void;
}) {
    const { t, locale } = useI18n();
    const outputId = output.id;
    const cover = useMusicCover(task.userId, task.taskId, Boolean(task.coverSupported), task.cover);
    const queryClient = useQueryClient();
    const title = task.title || t("music.default_track_title");
    const instrumental = task.instrumental || isInstrumentalStem(output);
    const lyrics = instrumental ? "" : task.lyrics?.trim() || "";
    const created = useMemo(() => {
        const date = new Date(task.createdAt);
        return Number.isFinite(date.valueOf()) ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date) : "";
    }, [locale, task.createdAt]);
    const item = { task, output };
    const advanced = canLocateMusicAsset(output) && trackActions.advanced ? () => trackActions.advanced?.(item) : onOpenGeneralTools;

    useEffect(() => {
        const playback = useMusicStore.getState();
        if (!studio && playback.playingTaskId !== outputId && playback.playingTaskId) playback.pauseAudio();
        return () => {
            const playback = useMusicStore.getState();
            if (playback.playingTaskId !== outputId) return;
            if (!studio) playback.pauseAudio();
        };
    }, [outputId, studio]);

    return (
        <>
            <CreationMusicCard
                messageId={task.taskId}
                title={title}
                pageTitle
                hidePlaybackControls
                coverStorageKey={cover.data?.storageKey}
                instrumental={instrumental}
                metadata={[(task.outputs?.length || 0) > 1 ? musicOutputLabel(output, t) : "", created, output.format?.toUpperCase() || ""]}
                tracks={[{ key: output.id, identity: { taskId: task.taskId, outputIndex: output.outputIndex }, url: output.audioUrl || "", storageKey: output.storageKey, durationMs: output.durationMs }]}
                onRefreshResult={onRefresh}
                refreshingResult={refreshing}
            >
                <div className="plugin-music-track-toolbar plugin-music-track-actions" role="group" aria-label={t("music.track_actions")}>
                    {cover.data && <MusicCoverControls key={task.taskId} userId={task.userId} taskId={task.taskId} cover={cover.data} showLabel onChange={(view) => queryClient.setQueryData(["music-cover", task.userId, task.taskId], view)} />}
                    {(trackActions.advanced || onOpenGeneralTools) && (
                        <Button type="text" icon={<SlidersHorizontal size={16} aria-hidden />} disabled={!advanced} aria-haspopup="dialog" onClick={advanced}>
                            {t("music.adv_tools")}
                        </Button>
                    )}
                    <Button type="text" icon={<Scissors size={16} aria-hidden />} disabled={!output.audioUrl && !output.storageKey} aria-haspopup="dialog" onClick={() => trackActions.trim(item)}>
                        {t("music.trim_track")}
                    </Button>
                    <Button type="text" icon={<Info size={16} aria-hidden />} aria-haspopup="dialog" onClick={() => trackActions.details(item)}>
                        {t("music.track_details")}
                    </Button>
                </div>
                {!output.audioUrl && (
                    <div className="creation-music-track-error" role="alert">
                        <span>{t("music.playback_failed")}</span>
                        <Button htmlType="button" disabled={refreshing} onClick={onRefresh}>
                            {t("common.reload")}
                        </Button>
                    </div>
                )}
            </CreationMusicCard>
            <MusicLyricsDisplay key={output.id} lyrics={lyrics} instrumental={instrumental} userId={task.userId} taskId={task.taskId} output={output} onExpand={onExpand} />
        </>
    );
}
