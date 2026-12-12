import { ArrowRight, AudioLines, Mic2 } from "lucide-react";

import { DiscoveryCover } from "./discovery-atoms";
import type { MusicCreationBanner } from "../utils/music-creation-banners";
import type { MusicCreationIntent } from "@/supdance/plugins/music-generation/services/music-creation-route";

/** Native buttons support pointer, Enter and Space without previewing source assets. */
export function DiscoveryHeroBanners({ banners, onAction }: { banners: MusicCreationBanner[]; onAction: (intent: MusicCreationIntent, targetModel?: string) => void }) {
    return (
        <div className="md-banners" data-count={banners.length}>
            {banners.map((banner, index) => (
                <button type="button" key={banner.id || `${banner.intent}-${index}`} className="md-banner" data-music-intent={banner.intent} aria-label={`${banner.heading} · ${banner.cta}`} onClick={() => onAction(banner.intent, banner.targetModel)}>
                    <span aria-hidden="true">
                        <DiscoveryCover src={banner.coverUrl} alt="" iconSize={22} eager />
                    </span>
                    <span className="md-banner-body">
                        <span className="md-banner-heading">{banner.heading}</span>
                        <span className="md-banner-caption">{banner.caption}</span>
                        <span className="md-banner-cta">
                            {banner.intent === "song" ? <Mic2 size={14} aria-hidden="true" /> : <AudioLines size={14} aria-hidden="true" />}
                            {banner.cta}
                            <ArrowRight size={13} aria-hidden="true" />
                        </span>
                    </span>
                </button>
            ))}
        </div>
    );
}
