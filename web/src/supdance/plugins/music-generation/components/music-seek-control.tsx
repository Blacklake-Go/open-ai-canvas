import { useEffect, useRef, type PointerEvent } from "react";
import { useI18n } from "@/supdance/plugins/i18n";
import { useMusicStore } from "../stores/use-music-store";
import { musicTime } from "../services/music-tools";

export function MusicSeekControl({ trackId, audioUrl, current, duration }: { trackId: string; audioUrl?: string; current: number; duration: number }) {
    const { t } = useI18n();
    const pointer = useRef<number | null>(null);
    const preview = useMusicStore((state) => (state.scrubPreview?.trackId === trackId ? state.scrubPreview.seconds : undefined));
    const cancel = () => {
        if (pointer.current === null) return;
        pointer.current = null;
        if (useMusicStore.getState().scrubPreview?.trackId === trackId) useMusicStore.setState({ scrubPreview: null });
    };
    useEffect(() => cancel, [trackId, audioUrl]);

    const targetTime = (event: PointerEvent<HTMLInputElement>) => {
        const { left, width } = event.currentTarget.getBoundingClientRect();
        return Math.max(0, Math.min(1, (event.clientX - left) / Math.max(1, width))) * duration;
    };
    const showPreview = (event: PointerEvent<HTMLInputElement>) => useMusicStore.setState({ scrubPreview: { trackId, seconds: targetTime(event) } });
    const commit = (seconds: number) => {
        if (audioUrl) useMusicStore.getState().seekTrack(trackId, audioUrl, seconds);
    };
    const value = Math.min(Math.max(0, preview ?? current), duration);

    return (
        <input
            className="music-seek-range"
            type="range"
            min={0}
            max={duration}
            step={0.1}
            value={value}
            disabled={!audioUrl || duration <= 0}
            aria-label={t("music.player_progress")}
            aria-valuetext={musicTime(value)}
            onPointerDown={(event) => {
                if (event.button !== 0 || !event.isPrimary || pointer.current !== null) return;
                event.preventDefault();
                event.currentTarget.focus({ preventScroll: true });
                event.currentTarget.setPointerCapture(event.pointerId);
                pointer.current = event.pointerId;
                showPreview(event);
            }}
            onPointerMove={(event) => {
                if (pointer.current === event.pointerId) showPreview(event);
            }}
            onPointerUp={(event) => {
                if (pointer.current !== event.pointerId) return;
                pointer.current = null;
                commit(targetTime(event));
            }}
            onPointerCancel={cancel}
            onLostPointerCapture={cancel}
            onKeyDown={(event) => {
                if (event.key !== "Escape" || pointer.current === null) return;
                event.stopPropagation();
                cancel();
            }}
            onChange={(event) => {
                if (pointer.current === null) commit(Number(event.target.value));
            }}
        />
    );
}
