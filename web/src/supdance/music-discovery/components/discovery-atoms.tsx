import { useI18n } from "@/supdance/plugins/i18n";
import { ExternalLink, ImageOff, Play } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

import type { QueueTrack } from "../types";

/**
 * Cover image with a stable box and a graceful fallback.
 *
 * Inspiration covers are remote CDN images, so failures are expected and must
 * never shift layout or show a broken-image glyph.
 */
export function DiscoveryCover({ src, alt, className, iconSize = 18, eager = false }: { src?: string; alt: string; className?: string; iconSize?: number; eager?: boolean }) {
    const [failed, setFailed] = useState(false);
    if (!src || failed) {
        return (
            <span className={cn("md-cover-fallback", className)} role="img" aria-label={alt}>
                <ImageOff size={iconSize} aria-hidden="true" />
            </span>
        );
    }
    return <img className={className} src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

/** Small labelled icon button used for every independent action target. */
export function DiscoveryIconButton({ label, onClick, children, active = false, disabled = false, className }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean; disabled?: boolean; className?: string }) {
    return (
        <button
            type="button"
            className={cn("md-icon-button", className)}
            aria-label={label}
            title={label}
            aria-pressed={active || undefined}
            data-on={active || undefined}
            disabled={disabled}
            onClick={(event) => {
                event.stopPropagation();
                onClick();
            }}
        >
            {children}
        </button>
    );
}

export function formatDuration(seconds?: number) {
    if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "";
    const total = Math.round(seconds);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Media badge: inspiration assets are images or videos, so the card must say
 * which one it is before the user clicks.
 */
export function MediaBadge({ track }: { track: QueueTrack }) {
    const { t } = useI18n();
    if (track.mediaType === "video") {
        return (
            <span className="md-media-badge" data-kind="video">
                <Play size={9} aria-hidden="true" />
                {t("music.discovery.media_video")}
            </span>
        );
    }
    if (track.mediaType === "image") {
        return (
            <span className="md-media-badge" data-kind="image">
                {t("music.discovery.media_image")}
            </span>
        );
    }
    return null;
}

/** Opens the original post; only rendered when the asset really has one. */
export function SourceLink({ track }: { track: QueueTrack }) {
    const { t } = useI18n();
    if (!track.sourceUrl) return null;
    return (
        <a className="md-source-link" href={track.sourceUrl} target="_blank" rel="noreferrer noopener" onClick={(event) => event.stopPropagation()}>
            <ExternalLink size={12} aria-hidden="true" />
            {t("music.discovery.source_link")}
        </a>
    );
}
