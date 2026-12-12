import { apiBaseURL, http } from "@/services/api/request";
import { resourceIdFromStorageKey } from "@/services/api/resources";

/**
 * Admin-managed music showcase for the studio page.
 *
 * Banners are replaceable hero modules (max 3). Albums and tracks are real content:
 * a track either points at an uploaded resource (`resource:<id>`) or at one of the
 * bundled real audio previews (`builtin:<id>`). Nothing here is generated client-side.
 */

export type ShowcaseBanner = {
    id: string;
    title: string;
    caption: string;
    coverKey: string;
    targetModel: string;
    intent: "song" | "instrumental";
    enabled: boolean;
};

export type ShowcaseAlbum = {
    id: string;
    title: string;
    subtitle: string;
    coverKey: string;
    trackIds: string[];
};

export type ShowcaseTrack = {
    id: string;
    title: string;
    artist: string;
    audioKey: string;
    coverKey: string;
    lyrics: string;
    durationMs: number;
    useCase: string;
    albumId: string;
    source?: "manual" | "generated";
};

export type MusicShowcase = {
    banners: ShowcaseBanner[];
    albums: ShowcaseAlbum[];
    tracks: ShowcaseTrack[];
};

/** Bundled real audio previews that ship with the app (32–44s, two channels). */
const BUILTIN_AUDIO = ["rain", "signal", "amber", "station", "lamp", "jade", "street", "wind", "orbit", "paper", "window", "skyline"] as const;

/**
 * Resolve a stored key to a playable URL.
 *
 * `builtin:` maps to a bundled real recording; `resource:` maps to an uploaded file;
 * an absolute https URL is passed through. Anything else resolves to "" so the caller
 * can hide the item instead of rendering a dead control.
 */
export function showcaseAssetUrl(key: string | undefined): string {
    const value = (key || "").trim();
    if (!value) return "";
    if (value.startsWith("builtin:")) {
        const id = value.slice("builtin:".length);
        return (BUILTIN_AUDIO as readonly string[]).includes(id) ? new URL(`../assets/style-previews/${id}.mp3`, import.meta.url).href : "";
    }
    if (value.startsWith("https://")) return value;
    const id = resourceIdFromStorageKey(value);
    if (!id) return "";
    const base = String(apiBaseURL).replace(/\/+$/, "");
    return `${base}/v1/supdance/music/showcase/assets/${encodeURIComponent(id)}`;
}

/**
 * Bundled artwork that ships with each style preview.
 *
 * These are real files under `public/discovery/`, one per audio id, so a builtin
 * track gets matching art instead of an empty placeholder.
 */
export function builtinCoverUrl(audioKey: string | undefined): string {
    const value = (audioKey || "").trim();
    if (!value.startsWith("builtin:")) return "";
    const id = value.slice("builtin:".length);
    return (BUILTIN_AUDIO as readonly string[]).includes(id) ? `/discovery/track-${id}.svg` : "";
}

const USE_CASE_COVERS: Record<string, string> = {
    "short-drama": "/discovery/album-drama.png",
    ad: "/discovery/album-brand.png",
    mv: "/discovery/album-mv.png",
    ambient: "/discovery/album-score.png",
    brand: "/discovery/album-brand.png",
};

const FALLBACK_ALBUM_COVERS = ["/discovery/album-generated.png", "/discovery/album-score.png", "/discovery/album-stage.png", "/discovery/album-drama.png", "/discovery/album-mv.png", "/discovery/album-brand.png"] as const;

export function defaultBannerCoverUrl(banner: Pick<ShowcaseBanner, "id" | "intent">, index = 0): string {
    const id = (banner.id || "").toLowerCase();
    if (banner.intent === "instrumental" || id.includes("score")) return "/discovery/banner-score.png";
    if (id.includes("stage") || index === 2) return "/discovery/banner-stage.png";
    return "/discovery/banner-song.png";
}

export function defaultAlbumCoverUrl(album: Pick<ShowcaseAlbum, "id" | "title">, firstTrackAudioKey?: string, index = 0): string {
    const id = (album.id || "").toLowerCase();
    if (id === "album-generated" || id.includes("generated")) return "/discovery/album-generated.png";
    if (id.includes("score")) return "/discovery/album-score.png";
    if (id.includes("stage")) return "/discovery/album-stage.png";
    if (id.includes("drama")) return "/discovery/album-drama.png";
    if (id.includes("mv")) return "/discovery/album-mv.png";
    if (id.includes("brand")) return "/discovery/album-brand.png";
    if (firstTrackAudioKey) {
        const builtin = builtinCoverUrl(firstTrackAudioKey);
        if (builtin) return builtin;
    }
    return FALLBACK_ALBUM_COVERS[Math.abs(index) % FALLBACK_ALBUM_COVERS.length];
}

export function defaultTrackCoverUrl(track: Pick<ShowcaseTrack, "audioKey" | "useCase" | "id" | "source">): string {
    const builtin = builtinCoverUrl(track.audioKey);
    if (builtin) return builtin;
    if (track.useCase && USE_CASE_COVERS[track.useCase]) {
        return USE_CASE_COVERS[track.useCase];
    }
    if (track.source === "generated" || track.id.startsWith("gen-")) {
        return "/discovery/album-generated.png";
    }
    return "/discovery/album-score.png";
}

export async function fetchMusicShowcase(signal?: AbortSignal): Promise<MusicShowcase> {
    const data = await http.get<MusicShowcase>("/v1/supdance/music/showcase", { signal });
    return {
        banners: Array.isArray(data?.banners) ? data.banners.slice(0, 3) : [],
        albums: Array.isArray(data?.albums) ? data.albums : [],
        tracks: Array.isArray(data?.tracks) ? data.tracks : [],
    };
}
