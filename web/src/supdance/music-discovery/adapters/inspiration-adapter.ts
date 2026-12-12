import type { InspirationFeed, InspirationFeedEntry } from "@/services/api/inspiration-feed";
import { http } from "@/services/api/request";

import type { CreationSeed, DiscoveryBanner, DiscoveryColumn, DiscoveryPayload, DiscoveryPlaylist, DiscoveryShowcase, QueueTrack } from "../types";

/**
 * Live inspiration-centre adapter.
 *
 * Turns the public inspiration feed (image + video cases curated by the site)
 * into homepage discovery cards. Everything shown here is a real, publicly
 * served asset: covers come from the CDN or the site's own `/inspiration-thumbs`,
 * credits and prompts come from the original posts.
 *
 * Nothing is invented: no play counts, no fabricated categories, and an asset
 * with no usable cover is skipped rather than given a fake one.
 */

type Translate = (key: string, params?: Record<string, string | number>, fallback?: string) => string;

/** Absolute CDN URLs are used as-is; site-relative thumbs are resolved against the origin. */
function resolveImage(image: string, origin: string): string | null {
    if (!image) return null;
    if (image.startsWith("http://")) return null; // never load mixed content
    if (image.startsWith("https://")) return image;
    if (image.startsWith("/")) return `${origin}${image}`;
    return null;
}

/** Stable pseudo-random so the same day shows the same selection. */
function dailySeed(date = new Date()): number {
    return Number(`${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`);
}

function mulberry32(seed: number) {
    let a = seed;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Copies the inspiration entry into a queue/card item without inventing fields. */
export function inspirationToTrack(entry: InspirationFeedEntry, origin: string): QueueTrack | null {
    const cover = resolveImage(entry.image, origin);
    if (!cover) return null;
    const isVideo = entry.mode === "video";
    const creationSeed: CreationSeed = {
        prompt: entry.prompt,
        style: entry.tags?.[0] ?? "",
    };
    return {
        id: entry.id,
        title: entry.title || entry.prompt.slice(0, 40),
        author: entry.credit || entry.sourceId,
        coverUrl: cover,
        // Inspiration assets are stills/posters: opening one shows the source post
        // and hands its prompt to creation. No audio is claimed.
        mediaType: isVideo ? "video" : "image",
        prompt: entry.prompt,
        categoryId: entry.category,
        categoryLabel: entry.category,
        tags: entry.tags,
        sourceUrl: entry.sourceUrl,
        isPlayable: false,
        source: "inspiration",
        visibility: "public",
        creationSeed,
    };
}

export interface BuildShowcaseInput {
    feed: InspirationFeed | null;
    showcase: DiscoveryShowcase | null;
    origin: string;
    t: Translate;
}

export interface BuiltShowcase {
    payload: DiscoveryPayload | null;
    /** How many usable assets the feed offered (before showcase filtering). */
    available: number;
    /** Why the payload is empty, when it is. */
    reason?: "disabled" | "empty" | "no-covers" | "hidden";
}

export function getHomepageDiscoveryFeed(signal?: AbortSignal) {
    return http.get<InspirationFeed & { showcase?: DiscoveryShowcase }>("/public/inspirations/feed", {
        params: { surface: "discovery" },
        signal,
    });
}

const USE_CASE_BY_CATEGORY: Record<string, DiscoveryPlaylist["useCase"]> = {
    "comic-storyboard": "short-drama",
    "ecommerce-main-image": "ad",
    "product-marketing": "ad",
    "youtube-thumbnail": "ad",
    "social-media-post": "brand",
    "profile-avatar": "brand",
    "game-asset": "mv",
    "game-ui-livestream": "mv",
    "infographic-edu-visual": "ambient",
};

function useCaseOf(entry: InspirationFeedEntry): DiscoveryPlaylist["useCase"] {
    return (entry.category && USE_CASE_BY_CATEGORY[entry.category]) || (entry.mode === "video" ? "mv" : "brand");
}

/**
 * Builds the homepage payload from the live feed plus the admin selection.
 *
 * When the admin has not curated anything yet, the section still works: it
 * derives a deterministic daily selection so the homepage is never empty.
 */
export function buildShowcase({ feed, showcase, origin, t }: BuildShowcaseInput): BuiltShowcase {
    if (!feed) return { payload: null, available: 0, reason: "disabled" };
    if (!feed.enabled) return { payload: null, available: 0, reason: "disabled" };
    const all = feed.entries.map((entry) => ({ entry, track: inspirationToTrack(entry, origin) }));
    const usable = all.filter((item): item is { entry: InspirationFeedEntry; track: QueueTrack } => Boolean(item.track));
    if (!all.length) return { payload: null, available: 0, reason: "empty" };
    if (!usable.length) return { payload: null, available: 0, reason: "no-covers" };

    const hidden = new Set(showcase?.hidden ?? []);
    const visible = usable.filter((item) => !hidden.has(item.track.id));
    const byId = new Map(visible.map((item) => [item.track.id, item.track]));

    const pick = (ids: string[] | undefined, fallbackCount: number, seedSalt: number): QueueTrack[] => {
        if (ids?.length) {
            const chosen = ids.map((id) => byId.get(id)).filter((track): track is QueueTrack => Boolean(track));
            if (chosen.length) return chosen;
        }
        // Deterministic daily fallback: same day, same list; stable per column.
        const rand = mulberry32(dailySeed() + seedSalt);
        const pool = [...visible];
        for (let i = pool.length - 1; i > 0; i -= 1) {
            const j = Math.floor(rand() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        return pool.slice(0, fallbackCount).map((item) => item.track);
    };

    const forYou = pick(showcase?.columns.forYou, 12, 11);
    const editorial = pick(showcase?.columns.editorial, 12, 22);
    const similar = pick(showcase?.columns.similar, 12, 33);

    if (!visible.length) return { payload: null, available: usable.length, reason: "hidden" };

    const columns: DiscoveryColumn[] = [
        {
            id: "forYou",
            heading: t("music.discovery.column_for_you"),
            reason: showcase?.columns.forYou?.length ? t("music.discovery.reason_curated") : t("music.discovery.reason_for_you_live"),
            coverUrl: forYou[0].coverUrl ?? "",
            trackIds: forYou.slice(0, 3).map((track) => track.id),
            allTrackIds: forYou.map((track) => track.id),
            totalCount: forYou.length,
            kind: "daily",
        },
        {
            id: "editorial",
            heading: t("music.discovery.column_editorial"),
            reason: t("music.discovery.reason_editorial_live"),
            coverUrl: editorial[0]?.coverUrl ?? "",
            trackIds: editorial.slice(0, 3).map((track) => track.id),
            allTrackIds: editorial.map((track) => track.id),
            totalCount: editorial.length,
            kind: "curated",
        },
        {
            id: "similar",
            heading: t("music.discovery.column_similar_fallback"),
            reason: t("music.discovery.reason_similar_live"),
            coverUrl: similar[0]?.coverUrl ?? "",
            trackIds: similar.slice(0, 3).map((track) => track.id),
            allTrackIds: similar.map((track) => track.id),
            totalCount: similar.length,
            kind: "similar",
        },
    ];

    // Banners: admin-picked, else the two most recent video cases (they carry the
    // strongest visual pull for "watch this" / "make this").
    const bannerSource = showcase?.banners?.length ? showcase.banners.map((item) => ({ config: item, track: byId.get(item.assetId) })).filter((item): item is { config: DiscoveryShowcase["banners"][number]; track: QueueTrack } => Boolean(item.track)) : [];
    const autoBanners = visible
        .filter((item) => item.track.mediaType === "video")
        .slice(0, 2)
        .map((item) => ({ config: null, track: item.track }));

    const bannerItems = bannerSource.length ? bannerSource : autoBanners;
    const banners: DiscoveryBanner[] = bannerItems.slice(0, 2).map(({ config, track }, index) => ({
        id: `banner-${index}`,
        coverUrl: track.coverUrl ?? "",
        heading: config?.heading || (index === 0 ? t("music.discovery.banner_score_heading") : t("music.discovery.banner_mv_heading")),
        caption: config?.caption || track.title,
        cta: config?.cta || (config?.action === "creation" || index === 1 ? t("music.discovery.banner_mv_cta") : t("music.discovery.open_asset")),
        trackId: track.id,
        action: config?.action === "creation" ? { kind: "creation", mode: track.mediaType === "video" ? "video" : "music", seed: track.creationSeed } : { kind: "playlist", playlistId: "playlist-for-you" },
    }));

    // Playlists: admin-picked collections, else grouped by real category.
    const curatedPlaylists = (showcase?.playlists ?? [])
        .map((playlist): DiscoveryPlaylist | null => {
            const tracks = playlist.assetIds.map((id) => byId.get(id)).filter((track): track is QueueTrack => Boolean(track));
            if (!tracks.length) return null;
            return {
                id: playlist.id,
                name: playlist.name,
                subtitle: playlist.subtitle,
                coverUrl: byId.get(playlist.coverAssetId)?.coverUrl ?? tracks[0].coverUrl ?? "",
                useCase: useCaseOf({ category: tracks[0].categoryId } as InspirationFeedEntry),
                trackIds: tracks.map((track) => track.id),
                visibility: "public",
            };
        })
        .filter((playlist): playlist is DiscoveryPlaylist => playlist !== null);

    const autoPlaylists = Object.entries(feed.categories?.seedance ?? feed.categories?.youmind ?? {})
        .map(([categoryId, label]): DiscoveryPlaylist | null => {
            const tracks = visible
                .filter((item) => item.entry.category === categoryId)
                .slice(0, 24)
                .map((item) => item.track);
            if (tracks.length < 2) return null;
            return {
                id: `playlist-${categoryId}`,
                name: label,
                subtitle: t("music.discovery.playlist_count", { count: tracks.length }),
                coverUrl: tracks[0].coverUrl ?? "",
                useCase: useCaseOf({ category: categoryId } as InspirationFeedEntry),
                trackIds: tracks.map((track) => track.id),
                visibility: "public",
            };
        })
        .filter((playlist): playlist is DiscoveryPlaylist => playlist !== null)
        .slice(0, 6);

    const playlists = curatedPlaylists.length ? curatedPlaylists : autoPlaylists;

    return {
        available: usable.length,
        payload: {
            banners,
            columns,
            playlists,
            tracks: visible.map((item) => item.track),
        },
    };
}
