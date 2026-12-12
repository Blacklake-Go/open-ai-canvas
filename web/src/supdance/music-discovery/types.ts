export type DiscoveryMediaType = "audio" | "video" | "image";

export type DiscoveryUseCase = "short-drama" | "ad" | "mv" | "ambient" | "brand";

export type DiscoveryVisibility = "public" | "private";

export type DiscoveryTrackSource = "discovery" | "generated" | "inspiration";

/** One card / queue item. Every list in the app speaks this type. */
export interface QueueTrack {
    id: string;
    title: string;
    /** Creator credit, e.g. "@abulu8". */
    author: string;
    coverUrl?: string;
    /** Audio source; only present for audio items. */
    audioUrl?: string;
    /** Video source; only present for video items. */
    videoUrl?: string;
    durationSec?: number;
    style?: string;
    mood?: string;
    useCase?: DiscoveryUseCase;
    mediaType?: DiscoveryMediaType;
    lyrics?: string;
    /** The generation prompt behind the asset, used by "create in this style". */
    prompt?: string;
    /** Human-readable category label from the inspiration centre. */
    categoryLabel?: string;
    categoryId?: string;
    tags?: string[];
    /** Original post this asset came from. */
    sourceUrl?: string;
    /** Only rendered when the backend really reports a quality tier. */
    qualityLabel?: string;
    /** Only rendered when real play counts exist. Never fabricated. */
    playCount?: number;
    /** Only rendered when a real model label exists. */
    modelLabel?: string;
    isPlayable: boolean;
    unavailableReason?: string;
    source: DiscoveryTrackSource;
    visibility: DiscoveryVisibility;
    shareUrl?: string;
    downloadUrl?: string;
    creationSeed?: CreationSeed;
}

export interface CreationSeed {
    prompt: string;
    style: string;
    mood?: string;
    durationSec?: number;
    instrumental?: boolean;
    referenceAudioUrl?: string;
    referenceAssetId?: string;
}

export interface DiscoveryPlaylist {
    id: string;
    name: string;
    subtitle: string;
    coverUrl: string;
    useCase: DiscoveryUseCase;
    trackIds: string[];
    visibility: DiscoveryVisibility;
}

/** A column of the three-card recommendation grid. */
export interface DiscoveryColumn {
    id: "forYou" | "editorial" | "similar";
    /** Localised column heading, already resolved for the active locale. */
    heading: string;
    /** Reason line shown under the heading; explains the attribution. */
    reason?: string;
    /** Cover used by the column header. */
    coverUrl: string;
    /** The three (or fewer) cards previewed in the card. */
    trackIds: string[];
    /** The complete list behind "查看更多"; defaults to `trackIds` when absent. */
    allTrackIds?: string[];
    /** Total number of items available behind "查看更多". */
    totalCount: number;
    kind: "daily" | "curated" | "similar";
}

export interface DiscoveryPayload {
    banners: DiscoveryBanner[];
    columns: DiscoveryColumn[];
    playlists: DiscoveryPlaylist[];
    tracks: QueueTrack[];
}

export interface DiscoveryBanner {
    id: string;
    coverUrl: string;
    heading: string;
    caption: string;
    cta: string;
    /** The asset behind the banner, opened as a preview. */
    trackId?: string;
    /** Where the primary button leads. */
    action: { kind: "playlist"; playlistId: string } | { kind: "creation"; mode: "music" | "video"; seed?: CreationSeed };
}

export type PlayMode = "sequential" | "shuffle" | "repeat_all" | "repeat_one";

export interface PlaybackSnapshot {
    currentTrackId: string | null;
    isPlaying: boolean;
    buffering: boolean;
    currentTime: number;
    duration: number;
    error: string;
}

/**
 * Admin-curated showcase selection.
 *
 * The admin picks which inspiration assets appear on the homepage and in which
 * slot, so the homepage never has to guess. Absent entries fall back to an
 * automatic selection derived from the live feed.
 */
export interface DiscoveryShowcase {
    /** Two hero banners, in display order. */
    banners: DiscoveryShowcaseBanner[];
    /** Column id → ordered asset ids. */
    columns: Record<string, string[]>;
    /** Shelf collections, in display order. */
    playlists: DiscoveryShowcasePlaylist[];
    /** Asset ids that must never appear on the homepage. */
    hidden: string[];
}

export interface DiscoveryShowcaseBanner {
    assetId: string;
    heading: string;
    caption: string;
    cta: string;
    /** "preview" opens the asset; "creation" hands the prompt to creation. */
    action: "preview" | "creation";
}

export interface DiscoveryShowcasePlaylist {
    id: string;
    name: string;
    subtitle: string;
    /** Asset used as the square cover. */
    coverAssetId: string;
    assetIds: string[];
}
