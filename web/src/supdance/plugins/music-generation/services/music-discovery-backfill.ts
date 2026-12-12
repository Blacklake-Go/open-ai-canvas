import type { CreationSeed } from "@/supdance/music-discovery/types";
import { buildBackfillPrompt } from "@/supdance/music-discovery/utils/creation-backfill";
import { appendStyle, sharedMusicPromptLength } from "../components/composer-patterns";
import type { MusicDraft } from "../stores/use-music-store";
import type { ModelCapabilities } from "./music-api";
import { allowsCustomStyleInput, availableCapabilitiesForIslandMode, type MusicIslandMode, type MusicIslandStandardMode } from "./music-island-modes";

type BackfillResult = { error: "limit" | "no-target" } | { mode: MusicIslandStandardMode; capability?: ModelCapabilities; field: "prompt" | "tags"; value: string; changed: boolean };

/** Plan first: a failed append must not change the draft, mode or selected model. */
export function planDiscoveryBackfill(draft: MusicDraft, activeMode: MusicIslandMode, capabilities: ModelCapabilities[], seed: CreationSeed, t: Parameters<typeof buildBackfillPrompt>[1]): BackfillResult {
    let mode: MusicIslandStandardMode = seed.instrumental ? "instrumental" : activeMode === "custom" ? "custom" : "simple";
    const candidates = availableCapabilitiesForIslandMode(capabilities, mode);
    let capability: ModelCapabilities | undefined = candidates.find((cap) => cap.id === draft.model) ?? candidates[0];

    // Custom models without a style field cannot display a discovery description.
    // Prefer their simple prompt, then another model with a visible description field.
    if (mode === "custom" && !allowsCustomStyleInput(capability)) {
        const simple = availableCapabilitiesForIslandMode(capabilities, "simple");
        const simpleCapability = simple.find((cap) => cap.id === draft.model) ?? simple[0];
        if (simpleCapability) {
            mode = "simple";
            capability = simpleCapability;
        } else {
            capability = candidates.find((cap) => allowsCustomStyleInput(cap));
            if (!capability) return { error: "no-target" };
        }
    }

    const field = mode === "custom" ? "tags" : "prompt";
    const text =
        field === "tags"
            ? [seed.style, seed.mood, seed.prompt]
                  .filter(Boolean)
                  .join(" · ")
                  .replace(/\s*\n+\s*/g, " · ")
                  .trim()
            : buildBackfillPrompt(seed, t);
    const limit = capability?.maxPromptChars ?? 1500;
    const value = appendStyle(draft[field], text, limit);
    if (value === null || (capability?.styleSharesPromptLimit && sharedMusicPromptLength(field === "prompt" ? value : "", field === "tags" ? value : draft.simpleTags, draft.songLanguage) > limit)) {
        return { error: "limit" };
    }
    return { mode, capability, field, value, changed: value !== draft[field] };
}
