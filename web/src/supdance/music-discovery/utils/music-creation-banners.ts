import type { MusicCreationIntent } from "@/supdance/plugins/music-generation/services/music-creation-route";

export interface MusicCreationBanner {
    id?: string;
    intent: MusicCreationIntent;
    targetModel?: string;
    coverUrl?: string;
    heading: string;
    caption: string;
    cta: string;
}

/** Feed artwork is decorative: its preview action, model and prompt are not music inputs. */
export function musicCreationBanners(t: (key: string) => string, artwork: ReadonlyArray<{ coverUrl?: string }> = []): MusicCreationBanner[] {
    return (["song", "instrumental"] as const).map((intent, index) => ({
        intent,
        coverUrl: artwork[index]?.coverUrl,
        heading: t(`music.discovery.create_${intent}_heading`),
        caption: t(`music.discovery.create_${intent}_caption`),
        cta: t(`music.discovery.create_${intent}_cta`),
    }));
}
