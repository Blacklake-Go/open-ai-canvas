import { ChevronDown, Disc3 } from "lucide-react";
import { CachedResourceImage } from "@/components/cached-resource-image";
import { IconButton } from "@/components/ui/base/buttons";
import { AppModal } from "@/components/ui/product/app-modal";
import { useI18n } from "@/supdance/plugins/i18n";
import type { MusicOutput, MusicTask } from "../services/music-api";
import { isInstrumentalStem } from "../services/music-tools";
import { useMusicCover } from "./music-cover-controls";
import { MusicLyricsDisplay } from "./music-lyrics-display";
import { WaveformPlayer, type MusicPlayerQueue } from "./waveform-player";
import type { MusicFavorites } from "./music-playback-queue";
import "../styles/music-workbench.css";

export function MusicExpandedPlayer({
    task,
    output,
    open,
    onClose,
    queue,
    favorites,
    onRefreshAudio,
}: {
    task: MusicTask;
    output: MusicOutput;
    open: boolean;
    onClose: () => void;
    queue: MusicPlayerQueue;
    favorites: MusicFavorites;
    onRefreshAudio?: () => void | Promise<unknown>;
}) {
    const { t } = useI18n();
    const isShowcase = task.model === "showcase";
    const title = task.title || t("music.default_track_title");
    const subtitle = isShowcase ? task.author : task.model;
    const cover = useMusicCover(task.userId, task.taskId, open && !isShowcase && Boolean(task.coverSupported), task.cover);
    const instrumental = task.instrumental || isInstrumentalStem(output);
    const fallback = <Disc3 size={48} aria-hidden />;
    return (
        <AppModal
            open={open}
            onCancel={onClose}
            title={title}
            closable={false}
            footer={null}
            maskClosable={false}
            transitionName="music-lyrics-motion"
            flush
            width="100%"
            rootClassName="plugin-music-generation music-expanded-modal"
            classNames={{ wrapper: "music-expanded-wrap", container: "music-expanded-container", header: "sr-only" }}
            style={{ top: 0, maxWidth: "100%", margin: 0, padding: 0 }}
        >
            <div className="music-expanded-shell" data-i18n-ignore="true">
                <header className="music-expanded-top">
                    <IconButton icon={ChevronDown} className="size-11" aria-label={t("common.close")} onClick={onClose} />
                </header>
                <div className="music-expanded-content">
                    <div className="music-expanded-art">
                        {cover.data?.storageKey?.trim() || task.coverUrl?.trim() ? <CachedResourceImage storageKey={cover.data?.storageKey} src={task.coverUrl} alt="" className="size-full object-cover" fallback={fallback} /> : fallback}
                    </div>
                    <header className="music-expanded-track">
                        <h1>{title}</h1>
                        {subtitle && <p>{subtitle}</p>}
                    </header>
                    <MusicLyricsDisplay key={output.id} expanded userId={task.userId} taskId={task.taskId} lyrics={instrumental ? "" : task.lyrics?.trim() || ""} instrumental={instrumental} output={output} disableAlignment={isShowcase} />
                </div>
                <WaveformPlayer
                    docked={false}
                    work={task}
                    onRefreshAudio={onRefreshAudio}
                    taskId={output.id}
                    audioUrl={output.audioUrl}
                    title={title}
                    coverKey={cover.data?.storageKey}
                    coverUrl={task.coverUrl}
                    durationSeconds={(output.durationMs || 0) / 1000}
                    output={output}
                    showPlaybackRate
                    queue={queue}
                    favorites={favorites}
                    onToggleLyrics={onClose}
                />
            </div>
        </AppModal>
    );
}
