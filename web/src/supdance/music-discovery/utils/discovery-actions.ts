import type { CreationSeed, QueueTrack } from "../types";

export const MUSIC_STUDIO_PATH = "/toolbox/music";

export interface DiscoveryBackfillLocationState {
    discoveryBackfill?: {
        seed: CreationSeed;
        title: string;
        mode: "music" | "video";
    };
}

/** Validates external links before rendering or opening them. */
export function isSafeExternalUrl(url?: string): url is string {
    if (!url) return false;
    try {
        const parsed = new URL(url.trim());
        return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
        return false;
    }
}

/** Deep-link back to the homepage or studio with the asset preview pre-opened. */
export function discoverySharePath(trackId: string, basePath = "/create"): string {
    return `${basePath}?discovery=${encodeURIComponent(trackId)}`;
}

/** Resolves an existing verified route for "Add to project" without risking 404s. */
export function resolveProjectTargetPath(features: { shortDramaEnabled?: boolean }): string {
    return features.shortDramaEnabled ? "/projects/new" : "/canvas";
}

/** Returns a safe download URL only when the track actually exposes downloadable audio. */
export function resolveDownloadUrl(track: QueueTrack): string | null {
    const candidate = (track.downloadUrl || track.audioUrl || "").trim();
    if (!candidate) return null;
    if (candidate.startsWith("/") && !candidate.startsWith("//")) return candidate;
    return isSafeExternalUrl(candidate) ? candidate : null;
}

export function buildTrackCreationState(seed: CreationSeed, title: string, mode: "music" | "video"): DiscoveryBackfillLocationState {
    return {
        discoveryBackfill: { seed, title, mode },
    };
}
