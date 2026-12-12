import type { CreationSeed, DiscoveryPlaylist, QueueTrack } from "../types";

export type BackfillTranslator = (key: string, params?: Record<string, string | number>, fallback?: string) => string;

/** Playlist subtitles are frequently counts ("24 个素材" / "24 assets"), never a style. */
const COUNT_LIKE = /^\s*\d+\s*(?:个|首|条|项|assets?|tracks?|items?)(?![a-z])/i;

export function seedFromTrack(track: QueueTrack, t?: BackfillTranslator): CreationSeed | null {
    if (track.creationSeed) return track.creationSeed;
    const rawPrompt = track.prompt?.trim();
    if (!track.style && !track.mood && !rawPrompt) return null;
    const parts = [track.title, track.style, track.mood].filter(Boolean).join(" · ");
    const roleHint = track.useCase === "mv" ? (t?.("music.discovery.backfill_mv_hint", undefined, "适合 MV 的镜头节奏") ?? "适合 MV 的镜头节奏") : (t?.("music.discovery.backfill_drama_hint", undefined, "适合短片配乐") ?? "适合短片配乐");
    return {
        prompt: !track.style && !track.mood && rawPrompt ? rawPrompt : `${parts} · ${roleHint}`,
        style: track.style ?? "",
        mood: track.mood,
        durationSec: track.durationSec,
    };
}

/**
 * Seed a creation from a whole playlist.
 *
 * A playlist is a curated set, so the hand-off uses its own name and subtitle as the
 * brief rather than borrowing one member track's style: picking one track would
 * silently narrow the intent to a single asset the user never chose.
 */
export function seedFromPlaylist(playlist: DiscoveryPlaylist, t?: BackfillTranslator): CreationSeed | null {
    const name = playlist.name?.trim();
    if (!name) return null;
    // `subtitle` is display metadata ("24 个素材"), not a musical style. Only a subtitle
    // that actually reads like a description may inform the brief, and it is never
    // promoted to the style field, which feeds a structured input.
    const subtitle = playlist.subtitle?.trim() ?? "";
    const descriptive = subtitle && !COUNT_LIKE.test(subtitle) ? subtitle : "";
    const roleHint = playlist.useCase === "mv" ? (t?.("music.discovery.backfill_mv_hint", undefined, "适合 MV 的镜头节奏") ?? "适合 MV 的镜头节奏") : (t?.("music.discovery.backfill_drama_hint", undefined, "适合短片配乐") ?? "适合短片配乐");
    return {
        prompt: [name, descriptive, roleHint].filter(Boolean).join(" · "),
        // The playlist name is the only real style signal a collection carries.
        style: name,
    };
}

/** Compose the prompt inserted into the composer. */
export function buildBackfillPrompt(seed: CreationSeed, t?: BackfillTranslator): string {
    const lines: string[] = [];
    const base = seed.prompt.trim();
    if (base) lines.push(base);
    const detail: string[] = [];
    if (seed.style) detail.push(t?.("music.discovery.backfill_style", { value: seed.style }, `风格：${seed.style}`) ?? `风格：${seed.style}`);
    if (seed.mood) detail.push(t?.("music.discovery.backfill_mood", { value: seed.mood }, `情绪：${seed.mood}`) ?? `情绪：${seed.mood}`);
    if (seed.durationSec) detail.push(t?.("music.discovery.backfill_duration", { seconds: seed.durationSec }, `时长：${seed.durationSec} 秒`) ?? `时长：${seed.durationSec} 秒`);
    if (seed.instrumental) detail.push(t?.("music.discovery.backfill_instrumental", undefined, "纯音乐，无人声") ?? "纯音乐，无人声");
    if (detail.length) lines.push(detail.join(" · "));
    return lines.join("\n");
}
