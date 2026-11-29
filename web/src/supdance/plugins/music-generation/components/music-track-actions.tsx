import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Dropdown, type MenuProps } from "antd";
import { Download, ExternalLink, FileAudio, FolderOpen, Heart, Info, MoreHorizontal, Scissors, Share2, SlidersHorizontal } from "lucide-react";
import { IconButton } from "@/components/ui/base/buttons";
import { useI18n } from "@/supdance/plugins/i18n";
import type { MusicOutput, MusicTask } from "../services/music-api";
import { canLocateMusicAsset } from "../services/music-assets";
import { downloadMusicOutput, downloadMusicWav } from "../services/music-site-api";
import { musicTrackHref } from "../services/music-track-route";

export function MusicTrackActions({
    task,
    output,
    favorite,
    onFavorite,
    onDetails,
    onTrim,
    onAsset,
    onAdvanced,
    onOpenPage,
    onMenuOpenChange,
    label,
}: {
    task: MusicTask;
    output: MusicOutput;
    favorite: boolean;
    onFavorite: () => void;
    onDetails: () => void;
    onTrim: () => void;
    onAsset: () => Promise<void>;
    onAdvanced?: () => void;
    onOpenPage?: () => void;
    onMenuOpenChange?: (open: boolean) => void;
    label?: string;
}) {
    const { t } = useI18n();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const exportRequest = useRef<AbortController | null>(null);
    useEffect(() => () => exportRequest.current?.abort(), []);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState<{ status: "error" | "copied"; message: string }>();
    const title = task.title || t("music.default_track_title");
    const canLocate = canLocateMusicAsset(output);
    const hasAudio = Boolean(output.audioUrl || output.storageKey);
    const href = musicTrackHref({ taskId: task.taskId, outputIndex: output.outputIndex });
    const changeMenu = (next: boolean) => {
        setOpen(next);
        onMenuOpenChange?.(next);
    };
    const copy = async () => {
        setFeedback(undefined);
        try {
            await navigator.clipboard.writeText(new URL(href, window.location.origin).href);
            setFeedback({ status: "copied", message: t("music.track_copied") });
        } catch {
            setFeedback({ status: "error", message: t("music.track_copy_failed") });
        }
    };
    const run = async (action: () => Promise<unknown>, fallback: string) => {
        setFeedback(undefined);
        setBusy(true);
        try {
            await action();
        } catch (error) {
            setFeedback({ status: "error", message: fallback === "music.wav_export_failed" || !(error instanceof Error) ? t(fallback) : error.message });
        } finally {
            setBusy(false);
        }
    };
    const items: MenuProps["items"] = [
        {
            key: "open",
            icon: <ExternalLink size={16} />,
            label: t("music.track_open_page"),
            onClick: () => {
                onOpenPage?.();
                void navigate(href);
            },
        },
        { key: "favorite", icon: <Heart size={16} fill={favorite ? "currentColor" : "none"} />, label: t(favorite ? "music.track_unfavorite" : "music.favorite_local"), onClick: onFavorite },
        { key: "copy", icon: <Share2 size={16} />, label: t("music.track_copy"), onClick: () => void copy() },
        { key: "details", icon: <Info size={16} />, label: t("music.track_details"), onClick: onDetails },
        ...(onAdvanced ? [{ key: "tools", icon: <SlidersHorizontal size={16} />, label: t("music.adv_tools"), disabled: !canLocate, onClick: onAdvanced }] : []),
        { key: "trim", icon: <Scissors size={16} />, label: t("music.trim_track"), disabled: !hasAudio, onClick: onTrim },
        { key: "asset", icon: <FolderOpen size={16} />, label: t("music.manage_in_assets"), disabled: !canLocate || busy, onClick: () => void run(onAsset, "music.asset_unavailable") },
        {
            key: "download",
            icon: <Download size={16} />,
            label: t("music.original_download"),
            disabled: !hasAudio || busy,
            onClick: () => void run(() => downloadMusicOutput(output, title + "-" + (output.outputIndex + 1)), "music.download_failed"),
        },
        {
            key: "wav",
            icon: <FileAudio size={16} />,
            label: t("music.export_wav"),
            disabled: !hasAudio || busy,
            onClick: () => {
                if (exportRequest.current) return;
                const controller = new AbortController();
                exportRequest.current = controller;
                void run(async () => {
                    try {
                        await downloadMusicWav(output, title + "-" + (output.outputIndex + 1), controller.signal);
                    } finally {
                        exportRequest.current = null;
                    }
                }, "music.wav_export_failed");
            },
        },
    ];

    return (
        <>
            <Dropdown
                trigger={["click"]}
                placement="bottomRight"
                open={open}
                onOpenChange={changeMenu}
                menu={{
                    items,
                    onClick: () => changeMenu(false),
                    onKeyDown: (event) => {
                        if (event.key !== "Escape") return;
                        event.stopPropagation();
                        changeMenu(false);
                        trigger.current?.focus();
                    },
                }}
            >
                <IconButton
                    icon={MoreHorizontal}
                    className="music-track-actions-trigger size-11"
                    aria-label={label || t("music.track_actions")}
                    title={t("music.track_actions")}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    onClick={(event) => {
                        trigger.current = event.currentTarget;
                    }}
                />
            </Dropdown>
            {feedback && (
                <p className="music-track-action-feedback" role={feedback.status === "error" ? "alert" : "status"}>
                    {feedback.message}
                </p>
            )}
        </>
    );
}
