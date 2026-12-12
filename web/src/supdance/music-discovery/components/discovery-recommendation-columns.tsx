import { ArrowRight } from "lucide-react";

import { useI18n } from "@/supdance/plugins/i18n";

import type { DiscoveryColumn, QueueTrack } from "../types";
import { DiscoveryCover } from "./discovery-atoms";
import type { DiscoveryTrackMenuHandlers } from "./discovery-track-actions-menu";
import { DiscoveryTrackRow } from "./discovery-track-row";

/**
 * Three dark container cards, each with a themed cover, three default rows and a
 * bottom-aligned "查看更多" button.
 */
export function DiscoveryRecommendationColumns({
    columns,
    tracksFor,
    onOpenColumn,
    favoriteIds,
    favoritePending,
    menuHandlers,
}: {
    columns: DiscoveryColumn[];
    tracksFor: (column: DiscoveryColumn) => QueueTrack[];
    onOpenColumn: (column: DiscoveryColumn) => void;
    favoriteIds: Set<string>;
    favoritePending: Set<string>;
    menuHandlers: DiscoveryTrackMenuHandlers;
}) {
    const { t } = useI18n();
    return (
        <div className="md-columns" data-count={columns.length}>
            {columns.map((column) => {
                const all = tracksFor(column);
                const preview = all.slice(0, 3);
                return (
                    <section key={column.id} className="md-column" aria-label={column.heading}>
                        <header className="md-column-head">
                            <div className="md-column-cover">
                                <DiscoveryCover src={column.coverUrl} alt={column.heading} iconSize={20} />
                            </div>
                            <div className="md-column-titles">
                                <h3 title={column.heading}>{column.heading}</h3>
                                {column.reason ? <p title={column.reason}>{column.reason}</p> : null}
                            </div>
                        </header>
                        <ul className="md-column-list">
                            {preview.map((track) => (
                                <DiscoveryTrackRow key={track.id} track={track} context={all} isFavorite={favoriteIds.has(track.id)} favoriteBusy={favoritePending.has(track.id)} menuHandlers={menuHandlers} />
                            ))}
                        </ul>
                        <footer className="md-column-foot">
                            <span className="md-track-sub">{column.kind === "daily" && column.totalCount === 30 ? t("music.discovery.daily_count", { count: column.totalCount }) : t("music.discovery.track_count", { count: column.totalCount })}</span>
                            <button type="button" className="md-view-more" onClick={() => onOpenColumn(column)}>
                                {t("music.discovery.view_more")}
                                <ArrowRight size={13} aria-hidden="true" />
                            </button>
                        </footer>
                    </section>
                );
            })}
        </div>
    );
}
