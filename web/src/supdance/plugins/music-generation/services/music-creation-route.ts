/** Creation entry points carry intent only, never source video models or prompts. */
export type MusicCreationIntent = "song" | "instrumental";

export interface MusicCreationLocationState {
    musicCreationIntent: MusicCreationIntent;
    musicCreationTargetModel?: string;
}

export function createMusicCreationLocation(intent: MusicCreationIntent, targetModel?: string) {
    const model = targetModel?.trim() || undefined;
    const state: MusicCreationLocationState = {
        musicCreationIntent: intent,
        ...(model ? { musicCreationTargetModel: model } : {}),
    };
    return {
        pathname: "/toolbox/music" as const,
        search: `?intent=${intent}`,
        state,
    };
}

function validIntent(value: unknown): MusicCreationIntent | null {
    return value === "song" || value === "instrumental" ? value : null;
}

/** Explicit query intent wins; invalid/ambiguous query values never revive stale state. */
export function readMusicCreationIntent(search: string, state?: unknown): MusicCreationIntent | null {
    const values = new URLSearchParams(search).getAll("intent");
    if (values.length) return values.length === 1 ? validIntent(values[0]) : null;
    if (!state || typeof state !== "object" || Array.isArray(state)) return null;
    return validIntent((state as Partial<MusicCreationLocationState>).musicCreationIntent);
}

export function readMusicCreationTargetModel(state?: unknown): string | undefined {
    if (!state || typeof state !== "object" || Array.isArray(state)) return undefined;
    const value = (state as Partial<MusicCreationLocationState>).musicCreationTargetModel;
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
