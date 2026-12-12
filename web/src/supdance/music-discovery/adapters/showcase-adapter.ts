import type { MusicShowcase, ShowcaseBanner, ShowcaseTrack } from "@/supdance/plugins/music-generation/services/music-showcase";
import type { MusicTask } from "@/supdance/plugins/music-generation/services/music-api";
import { styleTemplates } from "@/supdance/plugins/music-generation/components/composer-patterns";
import { defaultAlbumCoverUrl, defaultBannerCoverUrl, defaultTrackCoverUrl, showcaseAssetUrl } from "@/supdance/plugins/music-generation/services/music-showcase";

import type { DiscoveryBanner, DiscoveryColumn, DiscoveryPayload, DiscoveryPlaylist, DiscoveryUseCase, QueueTrack } from "../types";
import type { MusicCreationBanner } from "../utils/music-creation-banners";

type Translate = (key: string, params?: Record<string, string | number>, fallback?: string) => string;

/**
 * Admin showcase → the discovery payload the existing section already renders.
 *
 * This adapter exists so the three-column grid, the column drawer and the playlist
 * shelf keep their original markup: the admin document only changes the data, never
 * the layout. Every entry maps to a real playable file; a track whose audio cannot
 * be resolved is dropped instead of rendering a dead control.
 */

const USE_CASES: DiscoveryUseCase[] = ["short-drama", "ad", "mv", "ambient", "brand"];

const GENRE_FALLBACK: Record<string, string> = {
    score: "Score",
    electro: "Electronic",
    jazz: "Jazz",
    pop: "Pop",
    folk: "Folk",
    chinese: "Chinese folk",
    hiphop: "Hip-hop",
    rock: "Rock",
};

const TEMPLATE_USE_FALLBACK: Record<string, string> = {
    screen: "Screen & animation",
    opening: "Opening theme",
    stage: "Bar & dance floor",
    song: "Vocals & karaoke",
    daily: "Everyday & travel",
};

const USE_CASE_META: Record<DiscoveryUseCase, { styleKey: string; styleFallback: string; moodKey: string; moodFallback: string }> = {
    "short-drama": { styleKey: "music.discovery.filter_short_drama", styleFallback: "Short drama score", moodKey: "music.use_screen", moodFallback: "Screen & animation" },
    ad: { styleKey: "music.discovery.filter_ad", styleFallback: "Ad rhythm", moodKey: "music.use_opening", moodFallback: "Opening theme" },
    mv: { styleKey: "music.discovery.filter_mv", styleFallback: "MV soundtrack", moodKey: "music.use_stage", moodFallback: "Dynamic" },
    ambient: { styleKey: "music.discovery.filter_ambient", styleFallback: "Ambient", moodKey: "music.genre_score", moodFallback: "Atmospheric" },
    brand: { styleKey: "music.discovery.filter_brand", styleFallback: "Brand story", moodKey: "music.use_daily", moodFallback: "Warm" },
};

function useCaseOf(value: string | undefined): DiscoveryUseCase {
    return USE_CASES.includes(value as DiscoveryUseCase) ? (value as DiscoveryUseCase) : "ambient";
}

function translateLabel(t: Translate | undefined, key: string, fallback: string): string {
    return t ? t(key, undefined, fallback) : fallback;
}

/** One showcase track as a queue item the discovery rows understand. */
export function showcaseTrackToQueueTrack(track: ShowcaseTrack, t?: Translate): QueueTrack | null {
    const audioUrl = showcaseAssetUrl(track.audioKey);
    if (!audioUrl) return null;
    // An admin-uploaded cover wins; otherwise resolve builtin SVG or use-case PNG cover.
    const coverUrl = showcaseAssetUrl(track.coverKey) || defaultTrackCoverUrl(track);
    const useCase = useCaseOf(track.useCase);
    const title = track.title || track.artist;
    const durationSec = track.durationMs ? Math.round(track.durationMs / 1000) : undefined;
    const instrumental = !track.lyrics?.trim();

    const trimmedKey = (track.audioKey || "").trim();
    const builtinId = trimmedKey.startsWith("builtin:") ? trimmedKey.slice("builtin:".length) : "";
    const template = builtinId ? styleTemplates.find((item) => item.id === builtinId) : undefined;

    let style: string;
    let styleDetail: string | undefined;
    let mood: string;
    if (template) {
        const genreLabel = translateLabel(t, `music.genre_${template.genre}`, GENRE_FALLBACK[template.genre] ?? template.genre);
        style = `${genreLabel} · ${template.bpm} BPM`;
        const templateDetail = t ? t(`music.pattern_${template.id}_style`, undefined, "") : "";
        styleDetail = templateDetail || undefined;
        mood = translateLabel(t, `music.use_${template.use}`, TEMPLATE_USE_FALLBACK[template.use] ?? template.use);
    } else {
        const meta = USE_CASE_META[useCase];
        style = translateLabel(t, meta.styleKey, meta.styleFallback);
        mood = translateLabel(t, meta.moodKey, meta.moodFallback);
    }

    const lyricsExcerpt = track.lyrics
        ?.trim()
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 2)
        .join(" / ")
        .slice(0, 140);
    const prompt = [title, styleDetail || style, lyricsExcerpt].filter(Boolean).join(" · ");

    return {
        id: track.id,
        title,
        author: track.artist,
        coverUrl: coverUrl || undefined,
        audioUrl,
        mediaType: "audio",
        lyrics: track.lyrics || undefined,
        prompt,
        style,
        mood,
        useCase,
        durationSec,
        isPlayable: true,
        source: "discovery",
        visibility: "public",
        creationSeed: {
            prompt,
            style,
            mood,
            durationSec,
            instrumental,
        },
    };
}

/** Admin banners → creation hero banners (up to 3), keeping title, caption, cover, intent and target model. */
export function showcaseBannersToCreationBanners(banners: ShowcaseBanner[], t: Translate): MusicCreationBanner[] {
    return banners.slice(0, 3).map((banner, index) => {
        const intent = banner.intent === "instrumental" ? "instrumental" : "song";
        const targetModel = banner.targetModel?.trim() || undefined;
        return {
            id: banner.id,
            intent,
            ...(targetModel ? { targetModel } : {}),
            coverUrl: showcaseAssetUrl(banner.coverKey) || defaultBannerCoverUrl(banner, index),
            heading: banner.title,
            caption: banner.caption,
            cta: t(`music.discovery.create_${intent}_cta`),
        };
    });
}

/** Admin banner → the hero banner model, keeping the admin's title/caption/cover. */
export function showcaseBannerToDiscoveryBanner(banner: ShowcaseBanner, t: Translate, index = 0): DiscoveryBanner {
    return {
        id: banner.id,
        // Admin cover wins; a banner with no upload falls back to the bespoke
        // studio artwork for its intent/slot, so the hero never shows a broken image.
        coverUrl: showcaseAssetUrl(banner.coverKey) || defaultBannerCoverUrl(banner, index),
        heading: banner.title,
        caption: banner.caption,
        cta: t("music.discovery.banner_mv_cta"),
        action: { kind: "creation", mode: "music" },
    };
}

/**
 * Build the full payload.
 *
 * Columns are derived from the real tracks, split three ways so the grid always has
 * three cards. Albums become playlists, which is what the shelf already opens.
 */
export function buildShowcasePayload(showcase: MusicShowcase, t: Translate): DiscoveryPayload | null {
    const tracks = showcase.tracks.map((item) => showcaseTrackToQueueTrack(item, t)).filter((track): track is QueueTrack => Boolean(track));
    if (!tracks.length) return null;
    const byId = new Map(tracks.map((track) => [track.id, track]));
    const used = new Set<string>();

    /** Prefer album membership; fall back to an even split so no column is empty. */
    const take = (ids: string[] | undefined, fallbackSize: number): QueueTrack[] => {
        const chosen: QueueTrack[] = [];
        for (const id of ids ?? []) {
            const track = byId.get(id);
            if (track && !used.has(id)) {
                chosen.push(track);
                used.add(id);
            }
        }
        if (chosen.length) return chosen;
        for (const track of tracks) {
            if (chosen.length >= fallbackSize) break;
            if (used.has(track.id)) continue;
            chosen.push(track);
            used.add(track.id);
        }
        return chosen;
    };

    // Split the catalogue three ways so every column has rows. Albums seed the first
    // two columns, but a column never takes so much that the third is left empty.
    const albumTracks = (albumId: string) => showcase.albums.find((album) => album.id === albumId)?.trackIds;
    const perColumn = Math.max(1, Math.ceil(tracks.length / 3));
    const firstAlbum = showcase.albums[0]?.id;
    const secondAlbum = showcase.albums[1]?.id;
    const forYou = take(albumTracks(firstAlbum ?? "")?.slice(0, perColumn), perColumn);
    const editorial = take(albumTracks(secondAlbum ?? "")?.slice(0, perColumn), perColumn);
    const similar = take(undefined, tracks.length);
    if (!forYou.length) return null;

    const column = (id: DiscoveryColumn["id"], heading: string, reason: string, list: QueueTrack[], kind: DiscoveryColumn["kind"]): DiscoveryColumn => ({
        id,
        heading,
        reason,
        coverUrl: list[0]?.coverUrl ?? "",
        trackIds: list.slice(0, 3).map((track) => track.id),
        allTrackIds: list.map((track) => track.id),
        totalCount: list.length,
        kind,
    });

    const columns: DiscoveryColumn[] = [
        column("forYou", t("music.discovery.column_for_you"), t("music.discovery.reason_curated"), forYou, "daily"),
        column("editorial", t("music.discovery.column_editorial"), t("music.discovery.reason_editorial"), editorial, "curated"),
        column("similar", t("music.discovery.column_similar_fallback"), t("music.discovery.reason_showcase_more"), similar, "similar"),
    ].filter((col) => col.totalCount > 0);

    const playlists: DiscoveryPlaylist[] = showcase.albums
        .map((album, index) => {
            const firstTrack = album.trackIds[0] ? showcase.tracks.find((item) => item.id === album.trackIds[0]) : undefined;
            const firstTrackCover = firstTrack ? showcaseAssetUrl(firstTrack.coverKey) : "";
            return {
                id: album.id,
                name: album.title,
                subtitle: album.subtitle,
                coverUrl: showcaseAssetUrl(album.coverKey) || firstTrackCover || defaultAlbumCoverUrl(album, firstTrack?.audioKey, index),
                useCase: "ambient" as DiscoveryUseCase,
                trackIds: album.trackIds.filter((id) => byId.has(id)),
                visibility: "public" as const,
            };
        })
        .filter((playlist) => playlist.trackIds.length > 0);

    return {
        banners: showcase.banners.map((banner, index) => showcaseBannerToDiscoveryBanner(banner, t, index)),
        columns,
        playlists,
        tracks,
    };
}

/** The player's work contract for a showcase row, so the dock and full player agree. */
export function showcaseQueueTrackAsWork(track: QueueTrack, userId: string): MusicTask {
    const now = new Date(0).toISOString();
    const audioUrl = track.audioUrl || "";
    return {
        id: track.id,
        userId,
        taskId: track.id,
        model: "showcase",
        mode: "custom",
        prompt: track.prompt || "",
        title: track.title,
        author: track.author || undefined,
        coverUrl: track.coverUrl || undefined,
        tags: track.style || undefined,
        lyrics: track.lyrics,
        instrumental: !track.lyrics?.trim(),
        durationTargetSeconds: track.durationSec || 0,
        status: "completed",
        stage: "completed",
        resultAudioUrl: audioUrl,
        resultDurationMs: (track.durationSec || 0) * 1000,
        coverSupported: false,
        createdAt: now,
        updatedAt: now,
        outputs: [
            {
                id: track.id,
                outputIndex: 0,
                audioUrl,
                durationMs: (track.durationSec || 0) * 1000,
                format: "mp3",
            },
        ],
    };
}
