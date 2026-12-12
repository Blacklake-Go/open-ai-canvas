import { useState } from "react";
import { Check } from "lucide-react";
import { useI18n } from "@/supdance/plugins/i18n";
import type { ModelCapabilities } from "../services/music-api";
import { musicModelUnavailableKey } from "../services/music-model-availability";
import { matchingCapabilitiesForIslandMode, type MusicIslandMode } from "../services/music-island-modes";

export function musicModelChoices(capabilities: ModelCapabilities[], mode: MusicIslandMode) {
    const compatible = new Set(matchingCapabilitiesForIslandMode(capabilities, mode).map((cap) => cap.id));
    return capabilities.filter((cap) => !cap.operations?.length).map((cap) => ({ cap, compatible: compatible.has(cap.id) }));
}

/** The capability catalog is authoritative; tools remain separate operation SKUs. */
export function MusicModelPicker({ capabilities, mode, value, disabled, onChange }: { capabilities: ModelCapabilities[]; mode: MusicIslandMode; value?: string; disabled: boolean; onChange: (value: string) => void }) {
    const { t } = useI18n();
    const [search, setSearch] = useState("");
    const query = search.trim().toLocaleLowerCase();
    const choices = musicModelChoices(capabilities, mode).filter(({ cap }) => `${cap.name} ${cap.version}`.toLocaleLowerCase().includes(query));
    return (
        <div className="music-creation-model-catalog">
            <input type="search" aria-label={t("music.creation_model_search")} placeholder={t("music.creation_model_search")} value={search} onChange={(event) => setSearch(event.target.value)} />
            <div className="music-creation-model-list">
                {choices.map(({ cap, compatible }) => {
                    const reason = !compatible ? t("music.creation_model_incompatible") : !cap.available ? t(musicModelUnavailableKey(cap.unavailableReason)) : "";
                    return (
                        <button
                            key={cap.id}
                            type="button"
                            className="music-creation-model-option"
                            disabled={disabled || Boolean(reason)}
                            aria-pressed={value === cap.id}
                            title={reason || cap.name}
                            onClick={() => {
                                if (cap.available && compatible) onChange(cap.id);
                            }}
                        >
                            <span>
                                {cap.name}
                                {cap.version ? ` · ${cap.version}` : ""}
                                {value === cap.id && <Check size={16} aria-hidden="true" />}
                            </span>
                            {reason && <small>{reason}</small>}
                        </button>
                    );
                })}
                {!choices.length && <p role="status">{t(query ? "music.creation_model_empty" : "music.no_models")}</p>}
            </div>
        </div>
    );
}
