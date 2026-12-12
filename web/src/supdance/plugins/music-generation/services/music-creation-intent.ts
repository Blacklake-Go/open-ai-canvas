import type { MusicCreationIntent } from "./music-creation-route";
import type { ModelCapabilities } from "./music-api";
import type { MusicDraft } from "../stores/use-music-store";
import { availableCapabilitiesForIslandMode, type MusicIslandStandardMode } from "./music-island-modes";

/** A banner selects a compatible editing context, never imports a visual model or submits. */
export function planMusicCreationIntent(intent: MusicCreationIntent, draft: Pick<MusicDraft, "mode" | "model">, capabilities: ModelCapabilities[], targetModel?: string) {
    const preferred: MusicIslandStandardMode = intent === "instrumental" ? "instrumental" : draft.mode;
    const modes: MusicIslandStandardMode[] = intent === "instrumental" ? [preferred] : [preferred, preferred === "simple" ? "custom" : "simple"];
    const choices = modes.flatMap((mode) => availableCapabilitiesForIslandMode(capabilities, mode).map((capability) => ({ mode, capability })));
    const wantedModel = targetModel?.trim();
    const choice = (wantedModel ? choices.find(({ capability }) => capability.id === wantedModel) : undefined) ?? choices.find(({ capability }) => capability.id === draft.model) ?? choices[0];
    const mode = choice?.mode ?? preferred;
    return { mode, draftMode: mode === "custom" ? ("custom" as const) : ("simple" as const), instrumental: intent === "instrumental", modelId: choice?.capability.id };
}
