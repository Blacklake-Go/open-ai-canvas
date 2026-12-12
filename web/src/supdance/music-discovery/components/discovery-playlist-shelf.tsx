import { Maximize2 } from "lucide-react";

import { useI18n } from "@/supdance/plugins/i18n";

import type { DiscoveryPlaylist } from "../types";
import { DiscoveryCover } from "./discovery-atoms";

/**
 * Horizontal inspiration playlist shelf. Cards are square covers with a hover
 * affordance; the card opens the collection, the round button previews it.
 */
export function DiscoveryPlaylistShelf({ playlists, onOpen }: { playlists: DiscoveryPlaylist[]; onOpen: (playlist: DiscoveryPlaylist) => void }) {
    const { t } = useI18n();
    return (
        <div className="md-shelf">
            {playlists.map((playlist) => (
                <div
                    key={playlist.id}
                    className="md-playlist"
                    role="button"
                    tabIndex={0}
                    aria-label={`${playlist.name} · ${t("music.discovery.open_playlist")}`}
                    onClick={() => onOpen(playlist)}
                    onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onOpen(playlist);
                        }
                    }}
                >
                    <div className="md-playlist-art">
                        <DiscoveryCover src={playlist.coverUrl} alt={playlist.name} iconSize={22} />
                        <span className="md-playlist-play" aria-hidden="true">
                            <Maximize2 size={14} />
                        </span>
                    </div>
                    <p className="md-playlist-name" title={playlist.name}>
                        {playlist.name}
                    </p>
                    <p className="md-playlist-sub" title={playlist.subtitle}>
                        {playlist.subtitle}
                    </p>
                </div>
            ))}
        </div>
    );
}
