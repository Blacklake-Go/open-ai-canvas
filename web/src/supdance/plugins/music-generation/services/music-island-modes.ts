import type { ModelCapabilities, MusicTask, SubmitMusicTaskPayload } from "./music-api";
import type { MusicOperation, MusicSource, VoicePersona } from "./music-tools";

export const MUSIC_ISLAND_MODES = ["simple", "custom", "instrumental", "remix", "persona", "stems", "reference", "region"] as const;

export const MUSIC_PRIMARY_MODES = ["simple", "custom", "instrumental"] as const;
export const MUSIC_TOOL_MODES = ["remix", "persona", "stems", "reference", "region"] as const;

export type MusicIslandMode = (typeof MUSIC_ISLAND_MODES)[number];
export type MusicIslandStandardMode = "simple" | "custom" | "instrumental";

export type MusicIslandModeConfig = {
    id: MusicIslandMode;
    kind: "standard" | "tool";
    labelKey: string;
    operation?: MusicOperation;
    draftMode: "simple" | "custom";
    forceInstrumental: boolean;
    /** Backend supdance_music_cover_dispatch.go forbids cover art whenever operation != "". */
    allowsCover: boolean;
    needsSourceAudio: boolean;
    needsLyrics: boolean;
    allowsStylePrompt: boolean;
    requiresStylePrompt: boolean;
    allowsRegionRange: boolean;
    allowsPersonaProfiles: boolean;
    allowsSkillsPopover: boolean;
};

export const MUSIC_ISLAND_MODE_CONFIGS: Record<MusicIslandMode, MusicIslandModeConfig> = {
    simple: {
        id: "simple",
        kind: "standard",
        labelKey: "music.island_mode_simple",
        draftMode: "simple",
        forceInstrumental: false,
        allowsCover: true,
        needsSourceAudio: false,
        needsLyrics: false,
        allowsStylePrompt: true,
        requiresStylePrompt: false,
        allowsRegionRange: false,
        allowsPersonaProfiles: false,
        allowsSkillsPopover: true,
    },
    custom: {
        id: "custom",
        kind: "standard",
        labelKey: "music.island_mode_custom",
        draftMode: "custom",
        forceInstrumental: false,
        allowsCover: true,
        needsSourceAudio: false,
        needsLyrics: true,
        allowsStylePrompt: true,
        requiresStylePrompt: false,
        allowsRegionRange: false,
        allowsPersonaProfiles: false,
        allowsSkillsPopover: true,
    },
    instrumental: {
        id: "instrumental",
        kind: "standard",
        labelKey: "music.island_mode_instrumental",
        draftMode: "simple",
        forceInstrumental: true,
        allowsCover: true,
        needsSourceAudio: false,
        needsLyrics: false,
        allowsStylePrompt: true,
        requiresStylePrompt: false,
        allowsRegionRange: false,
        allowsPersonaProfiles: false,
        allowsSkillsPopover: true,
    },
    remix: {
        id: "remix",
        kind: "tool",
        labelKey: "music.island_mode_remix",
        operation: "remix",
        draftMode: "custom",
        forceInstrumental: false,
        allowsCover: false,
        needsSourceAudio: true,
        needsLyrics: true,
        allowsStylePrompt: true,
        requiresStylePrompt: true,
        allowsRegionRange: false,
        allowsPersonaProfiles: false,
        allowsSkillsPopover: true,
    },
    persona: {
        id: "persona",
        kind: "tool",
        labelKey: "music.island_mode_persona",
        operation: "persona",
        draftMode: "custom",
        forceInstrumental: false,
        allowsCover: false,
        needsSourceAudio: true,
        needsLyrics: true,
        allowsStylePrompt: true,
        requiresStylePrompt: false,
        allowsRegionRange: false,
        allowsPersonaProfiles: true,
        allowsSkillsPopover: true,
    },
    stems: {
        id: "stems",
        kind: "tool",
        labelKey: "music.island_mode_stems",
        operation: "stems",
        draftMode: "custom",
        forceInstrumental: false,
        allowsCover: false,
        needsSourceAudio: true,
        needsLyrics: false,
        allowsStylePrompt: false,
        requiresStylePrompt: false,
        allowsRegionRange: false,
        allowsPersonaProfiles: false,
        allowsSkillsPopover: false,
    },
    reference: {
        id: "reference",
        kind: "tool",
        labelKey: "music.island_mode_reference",
        operation: "reference",
        draftMode: "custom",
        forceInstrumental: false,
        allowsCover: false,
        needsSourceAudio: true,
        needsLyrics: true,
        allowsStylePrompt: false,
        requiresStylePrompt: false,
        allowsRegionRange: false,
        allowsPersonaProfiles: false,
        allowsSkillsPopover: false,
    },
    region: {
        id: "region",
        kind: "tool",
        labelKey: "music.island_mode_region",
        operation: "region",
        draftMode: "custom",
        forceInstrumental: false,
        allowsCover: false,
        needsSourceAudio: true,
        needsLyrics: true,
        allowsStylePrompt: false,
        requiresStylePrompt: false,
        allowsRegionRange: true,
        allowsPersonaProfiles: false,
        allowsSkillsPopover: false,
    },
};

export function isToolIslandMode(mode: MusicIslandMode): mode is MusicOperation {
    return MUSIC_ISLAND_MODE_CONFIGS[mode].kind === "tool";
}

/**
 * Returns all capabilities matching the mode's protocol shape (including unavailable entries
 * so the picker can truthfully show disabled reasons when needed).
 */
export function matchingCapabilitiesForIslandMode(capabilities: ModelCapabilities[], mode: MusicIslandMode): ModelCapabilities[] {
    const config = MUSIC_ISLAND_MODE_CONFIGS[mode];
    if (config.operation) {
        return capabilities.filter((cap) => Boolean(cap.operations?.includes(config.operation!)));
    }
    return capabilities.filter((cap) => {
        if (cap.operations?.length) return false;
        if (!cap.modes.includes(config.draftMode)) return false;
        if (config.forceInstrumental && !cap.instrumentalSupported) return false;
        return true;
    });
}

/**
 * Returns ONLY currently available backend-configured capabilities for the given mode.
 * Never fabricates fallback models.
 */
export function availableCapabilitiesForIslandMode(capabilities: ModelCapabilities[], mode: MusicIslandMode): ModelCapabilities[] {
    return matchingCapabilitiesForIslandMode(capabilities, mode).filter((cap) => cap.available);
}

/**
 * Enforces backend supdance_music_cover_dispatch.go rule:
 * AI cover art is strictly forbidden whenever operation != "".
 */
export function resolveCoverSelectionForMode(mode: MusicIslandMode, coverSelection: SubmitMusicTaskPayload["cover"] | undefined): SubmitMusicTaskPayload["cover"] | undefined {
    return MUSIC_ISLAND_MODE_CONFIGS[mode].allowsCover ? coverSelection : undefined;
}

/**
 * Builds the exact tool submission request accepted by backend supdance_music_tool_admission.go:
 * - mode is always "custom"
 * - never sends songLanguage, instrumental, duration, or cover
 * - prompt only sent for remix & persona
 * - lyrics omitted for stems
 * - editStartMs/editEndMs only sent for region
 */
export function buildMusicToolRequest(params: {
    modelId: string;
    operation: MusicOperation;
    source: MusicSource;
    operationLabel: string;
    quotedMicrocredits: number;
    prompt: string;
    lyrics: string;
    startMs: number;
    endMs: number;
}): Omit<SubmitMusicTaskPayload, "idempotencyNonce"> {
    const { modelId, operation, source, operationLabel, quotedMicrocredits, prompt, lyrics, startMs, endMs } = params;
    const base: Omit<SubmitMusicTaskPayload, "idempotencyNonce"> = {
        model: modelId,
        operation,
        mode: "custom",
        title: [...source.title].slice(0, 155).join("") + " · " + operationLabel,
        sourceResourceId: source.id,
        quotedMicrocredits,
        prompt: operation === "persona" || operation === "remix" ? prompt.trim() : "",
    };
    if (operation !== "stems") {
        base.lyrics = lyrics.trim();
    }
    if (operation === "region") {
        base.editStartMs = startMs;
        base.editEndMs = endMs;
    }
    return base;
}

export function islandModeForTask(task: Pick<MusicTask, "mode" | "instrumental">): MusicIslandStandardMode {
    if (task.instrumental) return "instrumental";
    return task.mode === "custom" ? "custom" : "simple";
}

/**
 * Determines whether the custom-mode style shelf and Skills style templates
 * are usable for the active island mode + currently selected standard model.
 * - When no model is configured yet, keep custom style visible so the draft stays inspectable.
 * - When a configured model explicitly sets styleSupported=false (e.g. Volcengine v5.0),
 *   disallow writing invisible tags in custom mode (matching MusicForm).
 */
export function allowsCustomStyleInput(selectedStandard?: Pick<ModelCapabilities, "styleSupported">): boolean {
    return selectedStandard ? Boolean(selectedStandard.styleSupported) : true;
}

export function canUseSkillsForMode(mode: MusicIslandMode, selectedStandard?: Pick<ModelCapabilities, "styleSupported">): boolean {
    if (!MUSIC_ISLAND_MODE_CONFIGS[mode].allowsSkillsPopover) return false;
    if (mode === "custom") return allowsCustomStyleInput(selectedStandard);
    return true;
}

/**
 * Resolves the exact standard draft fields & matching standard model when
 * preloading an existing task ("Create in this style" / "Reuse") into the island.
 */
export function resolveStylePreloadFromTask(
    task: Pick<MusicTask, "model" | "mode" | "instrumental" | "prompt" | "lyrics" | "title" | "tags" | "songLanguage">,
    capabilities: ModelCapabilities[],
): {
    targetMode: MusicIslandStandardMode;
    draftMode: "simple" | "custom";
    instrumental: boolean;
    modelId?: string;
    prompt: string;
    lyrics: string;
    title: string;
    styleField: "tags" | "simpleTags";
    styleValue: string;
    songLanguage: string;
} {
    const targetMode = islandModeForTask(task);
    const draftMode: "simple" | "custom" = targetMode === "custom" ? "custom" : "simple";
    const available = availableCapabilitiesForIslandMode(capabilities, targetMode);
    const matched = available.find((item) => item.modelKey === task.model || item.id === task.model);
    const promptText = (task.prompt || "").trim();
    const tagsText = (task.tags || "").trim();
    return {
        targetMode,
        draftMode,
        instrumental: targetMode === "instrumental",
        modelId: matched?.id,
        // Preserve style text when a custom+instrumental task has empty prompt and style in tags.
        prompt: draftMode === "simple" ? promptText || (targetMode === "instrumental" ? tagsText : "") : promptText,
        lyrics: task.lyrics || "",
        title: task.title || "",
        styleField: draftMode === "custom" ? "tags" : "simpleTags",
        styleValue: draftMode === "custom" ? tagsText || promptText : tagsText,
        songLanguage: task.songLanguage || "",
    };
}

export function readSavedVoicePersonas(userId: string): VoicePersona[] {
    if (!userId || typeof localStorage === "undefined") return [];
    const key = "supdance:music:personas:" + userId;
    try {
        const profiles: unknown = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(profiles) ? profiles.filter((p) => typeof p?.name === "string" && typeof p?.source?.id === "string" && typeof p?.style === "string").slice(0, 30) : [];
    } catch {
        return [];
    }
}

export function writeSavedVoicePersonas(userId: string, profiles: VoicePersona[]): boolean {
    if (!userId || typeof localStorage === "undefined") return false;
    const key = "supdance:music:personas:" + userId;
    try {
        localStorage.setItem(key, JSON.stringify(profiles.slice(0, 30)));
        return true;
    } catch {
        return false;
    }
}
