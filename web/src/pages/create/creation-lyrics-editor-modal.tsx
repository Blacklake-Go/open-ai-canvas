import { useEffect, useState } from "react";
import { Button } from "antd";
import { Mic2 } from "lucide-react";
import { AppModal } from "@/components/ui/product/app-modal";
import type { AiConfig } from "@/stores/use-config-store";
import { useUserStore } from "@/stores/use-user-store";
import { useI18n } from "@/supdance/plugins/i18n";
import { LyricsIsland } from "@/supdance/plugins/music-generation/components/lyrics-editor";
import { generateLyrics, isLyricsAIRuntimeConfigured, type LyricAIRequest } from "@/supdance/plugins/music-generation/services/lyrics-ai";

const CREATION_LYRICS_SOFT_LIMIT = 5000;

export default function LyricsEditorModal({ lyrics, onClose, onChange, config, instrumental }: { lyrics: string; onClose: () => void; onChange: (value: string) => void; config: AiConfig; instrumental?: boolean }) {
    const { t } = useI18n();
    const [draftLyrics, setDraftLyrics] = useState(lyrics);
    useEffect(() => setDraftLyrics(lyrics), [lyrics]);

    const signedIn = useUserStore((state) => Boolean(state.user));
    const lyricsAIEnabled = signedIn && isLyricsAIRuntimeConfigured(config);
    const runLyricsAI = (request: LyricAIRequest) => generateLyrics(request, { config });

    return (
        <AppModal
            open
            onCancel={onClose}
            title={
                <div className="flex items-center gap-2">
                    <Mic2 className="size-4 text-primary" />
                    <span>{t("music.lyric_island_label", undefined, "歌词")}</span>
                </div>
            }
            footer={
                <div className="flex items-center justify-end gap-2">
                    <Button onClick={onClose}>{t("common.cancel", undefined, "取消")}</Button>
                    <Button
                        type="primary"
                        onClick={() => {
                            onChange(draftLyrics);
                            onClose();
                        }}
                    >
                        {t("music.lyric_island_continue", undefined, "保存歌词")}
                    </Button>
                </div>
            }
            width={560}
        >
            <div className="plugin-music-generation py-2">
                <LyricsIsland value={draftLyrics} onChange={setDraftLyrics} maxChars={CREATION_LYRICS_SOFT_LIMIT} instrumental={instrumental} showHeading onAIAction={lyricsAIEnabled ? runLyricsAI : undefined} />
            </div>
        </AppModal>
    );
}
