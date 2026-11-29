import { useEffect, useRef, useState } from "react";
import { Button, Dropdown } from "antd";
import { Download, FileAudio } from "lucide-react";
import { IconButton } from "@/components/ui/base/buttons";
import { useI18n } from "@/supdance/plugins/i18n";
import { downloadMusicOutput, downloadMusicWav, type MusicDownloadSource } from "../services/music-site-api";

export function MusicDownloadButton({ output, title, className, text = false, onFailure }: { output: MusicDownloadSource; title: string; className?: string; text?: boolean; onFailure?: (message: string) => void }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState("");
    const active = useRef<AbortController | null>(null);
    const trigger = useRef<HTMLElement | null>(null);
    const unavailable = !output.audioUrl && !output.storageKey && !output.adminResourceId;
    useEffect(() => () => active.current?.abort(), []);
    const label = t("music.download_audio");
    async function download(wav: boolean) {
        if (active.current) return;
        const controller = new AbortController();
        active.current = controller;
        setFailure("");
        onFailure?.("");
        setBusy(true);
        try {
            if (wav) await downloadMusicWav(output, title, controller.signal);
            else await downloadMusicOutput(output, title);
        } catch {
            if (!controller.signal.aborted) {
                const message = t(wav ? "music.wav_export_failed" : "music.download_failed");
                if (onFailure) onFailure(message);
                else setFailure(message);
            }
        } finally {
            active.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    }
    return (
        <>
            <Dropdown
                trigger={["click"]}
                placement="topRight"
                open={open}
                onOpenChange={setOpen}
                disabled={unavailable || busy}
                menu={{
                    onClick: () => setOpen(false),
                    onKeyDown: (event) => {
                        if (event.key !== "Escape") return;
                        event.stopPropagation();
                        setOpen(false);
                        trigger.current?.focus();
                    },
                    items: [
                        { key: "original", icon: <Download size={16} />, label: t("music.original_download"), onClick: () => void download(false) },
                        { key: "wav", icon: <FileAudio size={16} />, label: t("music.export_wav"), onClick: () => void download(true) },
                    ],
                }}
            >
                {text ? (
                    <Button
                        htmlType="button"
                        className={className}
                        loading={busy}
                        disabled={unavailable}
                        aria-haspopup="menu"
                        aria-expanded={open}
                        onClick={(event) => {
                            trigger.current = event.currentTarget;
                        }}
                    >
                        {label}
                    </Button>
                ) : (
                    <IconButton
                        icon={Download}
                        className={className}
                        aria-haspopup="menu"
                        aria-expanded={open}
                        aria-label={label}
                        title={label}
                        loading={busy}
                        disabled={unavailable}
                        onClick={(event) => {
                            trigger.current = event.currentTarget;
                        }}
                    />
                )}
            </Dropdown>
            {failure && (
                <p className="creation-music-track-error" role="alert">
                    {failure}
                </p>
            )}
        </>
    );
}
