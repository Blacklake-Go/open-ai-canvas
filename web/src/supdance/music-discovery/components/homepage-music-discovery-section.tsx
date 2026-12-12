import { App } from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { useAuthEntry } from "@/hooks/use-auth-entry";
import { useI18n } from "@/supdance/plugins/i18n";
import { useUserStore } from "@/stores/use-user-store";

import { useDiscoveryLibraryStore, type DiscoveryScope } from "../stores/use-discovery-library-store";
import { useDiscoveryPreviewStore } from "../stores/use-discovery-preview-store";
import type { CreationSeed, DiscoveryColumn, DiscoveryPlaylist, QueueTrack } from "../types";
import { createMusicCreationLocation, type MusicCreationIntent } from "@/supdance/plugins/music-generation/services/music-creation-route";
import { musicCreationBanners } from "../utils/music-creation-banners";
import { seedFromPlaylist, seedFromTrack } from "../utils/creation-backfill";
import { MUSIC_STUDIO_PATH, resolveProjectTargetPath } from "../utils/discovery-actions";
import { DiscoveryAssetPreview } from "./discovery-asset-preview";
import { DiscoveryDetailDrawer, type DiscoveryDetailTarget } from "./discovery-detail-drawer";
import { DiscoveryHeroBanners } from "./discovery-hero-banners";
import { DiscoveryPlaylistShelf } from "./discovery-playlist-shelf";
import { DiscoveryRecommendationColumns } from "./discovery-recommendation-columns";
import type { DiscoveryTrackMenuHandlers } from "./discovery-track-actions-menu";
import "../styles/music-discovery.css";

/**
 * Discovery + creative inspiration block rendered directly below the generation
 * island on the homepage.
 *
 * Content is the live inspiration centre: real curated image and video cases,
 * with their real credits and prompts. Opening a card shows the asset and its
 * prompt; "create in this style" hands that prompt to the composer without
 * submitting anything.
 */
export function HomepageMusicDiscoverySection({
    onBackfill,
    onUseForMv,
    onOpenMusicStudio,
    onPlayTrack,
    inMusicStudio = false,
}: {
    onBackfill: (seed: CreationSeed, label: string) => void;
    onUseForMv: (seed: CreationSeed, label: string) => void;
    onOpenMusicStudio: () => void;
    /** Studio-only: one click on a row starts audio and opens the lyrics player. */
    onPlayTrack?: (track: QueueTrack, context?: QueueTrack[]) => void;
    inMusicStudio?: boolean;
}) {
    const { t } = useI18n();
    const { message: toast } = App.useApp();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const userId = useUserStore((state) => state.user?.id);
    const features = useUserStore((state) => state.features);
    const { openAuth } = useAuthEntry();
    const scope: DiscoveryScope = inMusicStudio ? "studio" : "create";

    const activeScope = useDiscoveryLibraryStore((state) => state.activeScope);
    const feed = useDiscoveryLibraryStore((state) => state.feed);
    const showcaseBanners = useDiscoveryLibraryStore((state) => state.showcaseBanners);
    const loadState = useDiscoveryLibraryStore((state) => state.loadState);
    const loadError = useDiscoveryLibraryStore((state) => state.loadError);
    const origin = useDiscoveryLibraryStore((state) => state.origin);
    const available = useDiscoveryLibraryStore((state) => state.available);
    const loadFeed = useDiscoveryLibraryStore((state) => state.loadFeed);
    const loadFavorites = useDiscoveryLibraryStore((state) => state.loadFavorites);
    const favoriteIds = useDiscoveryLibraryStore((state) => state.favoriteIds);
    const favoritePending = useDiscoveryLibraryStore((state) => state.favoritePending);
    const toggleFavorite = useDiscoveryLibraryStore((state) => state.toggleFavorite);
    const trackById = useDiscoveryLibraryStore((state) => state.trackById);
    const tracksByIds = useDiscoveryLibraryStore((state) => state.tracksByIds);
    const columnTracks = useDiscoveryLibraryStore((state) => state.columnTracks);
    const banners = useMemo(() => (inMusicStudio && showcaseBanners.length > 0 ? showcaseBanners : musicCreationBanners(t, feed?.banners)), [inMusicStudio, showcaseBanners, t, feed?.banners]);

    const openPreview = useDiscoveryPreviewStore((state) => state.openPreview);
    const closePreview = useDiscoveryPreviewStore((state) => state.close);

    const [detail, setDetail] = useState<DiscoveryDetailTarget | null>(null);
    const [previousDetail, setPreviousDetail] = useState<DiscoveryDetailTarget | null>(null);
    const handledDeepLinkRef = useRef<string | null>(null);
    const sectionRef = useRef<HTMLElement>(null);

    /**
     * Drawers move focus, and the browser's scroll anchoring follows, which can
     * shift the homepage scroll container. Capture the offset before opening and
     * restore it on close so the user lands back exactly where they were.
     */
    const savedScroll = useRef<number | null>(null);
    const homeScroll = () => document.querySelector<HTMLElement>(inMusicStudio ? ".music-studio-body" : ".creation-home-scroll");

    const captureScroll = () => {
        const container = homeScroll();
        if (container) savedScroll.current = container.scrollTop;
    };

    const restoreScroll = () => {
        const target = savedScroll.current;
        savedScroll.current = null;
        if (target === null) return;
        const container = homeScroll();
        if (!container) return;
        const apply = () => {
            if (Math.abs(container.scrollTop - target) > 1) container.scrollTop = target;
        };
        requestAnimationFrame(() => {
            apply();
            requestAnimationFrame(apply);
        });
    };

    const closeDetail = () => {
        setDetail(null);
        setPreviousDetail(null);
        restoreScroll();
    };

    const backToPreviousDetail = () => {
        if (!previousDetail) return;
        setDetail(previousDetail);
        setPreviousDetail(null);
    };

    const discoveryParam = searchParams.get("discovery");
    useEffect(() => {
        if (activeScope !== scope && loadState !== "idle") {
            void loadFeed(t, scope);
            return;
        }
        if (activeScope !== scope || loadState === "idle") {
            if (inMusicStudio || discoveryParam) {
                void loadFeed(t, scope);
                return;
            }
            let triggered = false;
            let frame1 = 0;
            let frame2 = 0;
            let idleId: number | undefined;
            let idleTimer: number | undefined;
            let loadHandler: (() => void) | null = null;
            let observer: IntersectionObserver | null = null;
            let scrollContainer: HTMLElement | null = null;
            const idleWindow = window as unknown as {
                requestIdleCallback?: Window["requestIdleCallback"];
                cancelIdleCallback?: Window["cancelIdleCallback"];
            };
            const cleanup = () => {
                if (frame1) {
                    window.cancelAnimationFrame(frame1);
                    frame1 = 0;
                }
                if (frame2) {
                    window.cancelAnimationFrame(frame2);
                    frame2 = 0;
                }
                if (idleId !== undefined) {
                    idleWindow.cancelIdleCallback?.(idleId);
                    idleId = undefined;
                }
                if (idleTimer !== undefined) {
                    window.clearTimeout(idleTimer);
                    idleTimer = undefined;
                }
                if (loadHandler) {
                    window.removeEventListener("load", loadHandler);
                    loadHandler = null;
                }
                observer?.disconnect();
                observer = null;
                if (scrollContainer) {
                    scrollContainer.removeEventListener("scroll", onScroll);
                    scrollContainer.removeEventListener("wheel", onWheel);
                    scrollContainer = null;
                }
            };
            const trigger = () => {
                if (triggered) return;
                triggered = true;
                cleanup();
                void loadFeed(t, scope);
            };
            const onScroll = () => {
                if (!scrollContainer || scrollContainer.scrollTop <= 20) return;
                const el = sectionRef.current;
                if (!el) return;
                const cRect = scrollContainer.getBoundingClientRect();
                const sRect = el.getBoundingClientRect();
                if (sRect.top <= cRect.bottom + 320) trigger();
            };
            const onWheel = (event: WheelEvent) => {
                if (event.deltaY > 0 && scrollContainer && scrollContainer.scrollHeight <= scrollContainer.clientHeight) {
                    trigger();
                }
            };
            frame1 = window.requestAnimationFrame(() => {
                if (triggered) return;
                frame1 = 0;
                frame2 = window.requestAnimationFrame(() => {
                    if (triggered) return;
                    frame2 = 0;
                    const el = sectionRef.current;
                    scrollContainer = el?.closest<HTMLElement>(".creation-home-scroll") ?? null;
                    if (!scrollContainer || !el || typeof IntersectionObserver === "undefined") {
                        trigger();
                        return;
                    }
                    observer = new IntersectionObserver(
                        ([entry]) => {
                            if (entry?.isIntersecting && scrollContainer && scrollContainer.scrollTop > 20) trigger();
                        },
                        { root: scrollContainer, rootMargin: "320px", threshold: 0.01 },
                    );
                    observer.observe(el);
                    scrollContainer.addEventListener("scroll", onScroll, { passive: true });
                    scrollContainer.addEventListener("wheel", onWheel, { passive: true });
                    if (scrollContainer.scrollTop > 20) onScroll();
                    if (!triggered) {
                        const scheduleIdleTrigger = () => {
                            if (triggered) return;
                            idleTimer = window.setTimeout(() => {
                                idleTimer = undefined;
                                if (triggered) return;
                                if (idleWindow.requestIdleCallback) {
                                    idleId = idleWindow.requestIdleCallback(() => trigger(), { timeout: 1000 });
                                } else {
                                    trigger();
                                }
                            }, 3000);
                        };
                        if (document.readyState === "complete") {
                            scheduleIdleTrigger();
                        } else {
                            loadHandler = () => {
                                loadHandler = null;
                                scheduleIdleTrigger();
                            };
                            window.addEventListener("load", loadHandler, { once: true });
                        }
                    }
                });
            });
            return cleanup;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [t, scope, activeScope, loadState, inMusicStudio, discoveryParam]);

    useEffect(() => {
        if (userId) void loadFavorites();
    }, [loadFavorites, userId]);
    useEffect(() => {
        if (activeScope !== scope || loadState !== "ready" || !feed?.tracks?.length || !discoveryParam) return;
        if (handledDeepLinkRef.current === discoveryParam) return;
        handledDeepLinkRef.current = discoveryParam;
        const matched = trackById(discoveryParam);
        if (matched) {
            if (inMusicStudio && matched.mediaType === "audio" && matched.isPlayable) {
                setDetail({ kind: "track", track: matched });
            } else {
                openPreview(matched, feed.tracks);
            }
        }
        const next = new URLSearchParams(searchParams);
        next.delete("discovery");
        setSearchParams(next, { replace: true });
    }, [activeScope, discoveryParam, feed?.tracks, inMusicStudio, loadState, openPreview, scope, searchParams, setSearchParams, trackById]);

    const tracksForColumn = useMemo(() => (column: DiscoveryColumn) => columnTracks(column), [columnTracks]);

    const handleFavorite = async (track: QueueTrack) => {
        if (!userId) {
            openAuth({ view: "login", next: window.location.pathname + window.location.search, preferDialog: true });
            toast.info(t("music.discovery.login_required"));
            return;
        }
        const ok = await toggleFavorite(track.id, true);
        if (!ok && useUserStore.getState().user?.id === userId) toast.error(t("music.discovery.favorite_failed"));
    };

    const handleBanner = (intent: MusicCreationIntent, targetModel?: string) => {
        const location = createMusicCreationLocation(intent, targetModel);
        setDetail(null);
        setPreviousDetail(null);
        closePreview();
        if (!userId) {
            openAuth({ view: "login", next: location.pathname + location.search, preferDialog: true });
            return;
        }
        // Client navigation also delivers a fresh intent inside the studio without remounting its draft.
        void navigate(location, { state: location.state, preventScrollReset: inMusicStudio });
    };

    const handleOpenPlaylist = (playlist: DiscoveryPlaylist) => {
        captureScroll();
        setPreviousDetail(null);
        setDetail({ kind: "playlist", playlist, tracks: tracksByIds(playlist.trackIds) });
    };

    const handleOpenColumn = (column: DiscoveryColumn) => {
        captureScroll();
        setPreviousDetail(null);
        setDetail({ kind: "column", column, tracks: columnTracks(column) });
    };

    const handleOpenDetails = (track: QueueTrack) => {
        if (detail && detail.kind !== "track") {
            setPreviousDetail(detail);
        } else {
            captureScroll();
            setPreviousDetail(null);
        }
        setDetail({ kind: "track", track });
    };

    const handleCreate = (track: QueueTrack) => {
        const seed = seedFromTrack(track, t);
        setDetail(null);
        setPreviousDetail(null);
        closePreview();
        if (!seed) {
            if (!userId) {
                openAuth({ view: "login", next: MUSIC_STUDIO_PATH, preferDialog: true });
                toast.info(t("music.discovery.login_required"));
                return;
            }
            onOpenMusicStudio();
            return;
        }
        onBackfill(seed, track.title);
    };

    const handleCreateFromPlaylist = (playlist: DiscoveryPlaylist) => {
        const seed = seedFromPlaylist(playlist, t);
        setDetail(null);
        setPreviousDetail(null);
        closePreview();
        if (!seed) {
            if (!userId) {
                openAuth({ view: "login", next: MUSIC_STUDIO_PATH, preferDialog: true });
                toast.info(t("music.discovery.login_required"));
                return;
            }
            onOpenMusicStudio();
            return;
        }
        onBackfill(seed, playlist.name);
    };

    const handleMv = (track: QueueTrack) => {
        const seed = seedFromTrack(track, t);
        setDetail(null);
        setPreviousDetail(null);
        closePreview();
        if (!seed) {
            if (!userId) {
                openAuth({ view: "login", next: MUSIC_STUDIO_PATH, preferDialog: true });
                toast.info(t("music.discovery.login_required"));
                return;
            }
            onOpenMusicStudio();
            return;
        }
        onUseForMv(seed, track.title);
    };

    const handleOpenStudio = () => {
        setDetail(null);
        setPreviousDetail(null);
        closePreview();
        if (!inMusicStudio && !userId) {
            openAuth({ view: "login", next: MUSIC_STUDIO_PATH, preferDialog: true });
            toast.info(t("music.discovery.login_required"));
            return;
        }
        onOpenMusicStudio();
    };

    const handleAddToProject = (track: QueueTrack) => {
        const targetPath = resolveProjectTargetPath(features);
        setDetail(null);
        setPreviousDetail(null);
        closePreview();
        if (!userId) {
            openAuth({ view: "login", next: targetPath, preferDialog: true });
            toast.info(t("music.discovery.login_required"));
            return;
        }
        void navigate(targetPath, {
            state: {
                fromDiscovery: {
                    id: track.id,
                    title: track.title,
                    prompt: track.prompt,
                    coverUrl: track.coverUrl,
                },
            },
        });
    };

    const menuHandlers: DiscoveryTrackMenuHandlers = {
        onPlayTrack: onPlayTrack
            ? (track, context) => {
                  setDetail(null);
                  setPreviousDetail(null);
                  closePreview();
                  onPlayTrack(track, context);
              }
            : undefined,
        onViewAsset: (track, context) => openPreview(track, context ?? feed?.tracks),
        onOpenDetails: handleOpenDetails,
        onToggleFavorite: (track) => void handleFavorite(track),
        onCreateFromTrack: handleCreate,
        onUseForMv: handleMv,
        onOpenMusicStudio: () => handleOpenStudio(),
        onAddToProject: handleAddToProject,
    };

    if (loadState === "loading" || loadState === "idle") {
        return (
            <section ref={sectionRef} className="supdance-music-discovery" aria-label={t("music.discovery.section_label")} aria-busy="true">
                <div className="md-section-head">
                    <div>
                        <h2>{t("music.discovery.section_title")}</h2>
                        <p>{t("music.discovery.loading")}</p>
                    </div>
                </div>
                <DiscoveryHeroBanners banners={banners} onAction={handleBanner} />
                <div className="md-columns">
                    <div className="md-skeleton md-skeleton-column" />
                    <div className="md-skeleton md-skeleton-column" />
                    <div className="md-skeleton md-skeleton-column" />
                </div>
                <div className="md-shelf">
                    {Array.from({ length: 6 }).map((_, index) => (
                        <div key={index} className="md-skeleton md-skeleton-shelf" />
                    ))}
                </div>
            </section>
        );
    }

    if (!feed) {
        return (
            <section ref={sectionRef} className="supdance-music-discovery" aria-label={t("music.discovery.section_label")}>
                <div className="md-section-head">
                    <div>
                        <h2>{t("music.discovery.section_title")}</h2>
                        <p>{t("music.discovery.section_subtitle")}</p>
                    </div>
                </div>
                <DiscoveryHeroBanners banners={banners} onAction={handleBanner} />
                <div className="md-empty" data-origin={origin}>
                    <span>{t(inMusicStudio ? "music.showcase_empty" : "music.discovery.empty")}</span>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        {!inMusicStudio ? (
                            <button type="button" data-testid="discovery-open-music-workbench" onClick={() => onOpenMusicStudio()}>
                                {t("create.music.studioLink", undefined, "音乐岛")}
                            </button>
                        ) : null}
                        {loadError ? (
                            <button type="button" onClick={() => void loadFeed(t, scope)}>
                                {t("music.discovery.retry")}
                            </button>
                        ) : null}
                    </div>
                </div>
            </section>
        );
    }

    return (
        <section ref={sectionRef} className="supdance-music-discovery" aria-label={t("music.discovery.section_label")}>
            <div className="md-section-head">
                <div>
                    <h2>{t("music.discovery.section_title")}</h2>
                    <p>{t("music.discovery.section_subtitle")}</p>
                </div>
                <div className="md-head-meta">
                    {origin === "showcase" ? (
                        <span className="md-demo-badge" data-kind="live" title={t("music.showcase_badge_hint")}>
                            {t("music.showcase_badge")}
                        </span>
                    ) : null}
                    {origin === "inspiration" ? (
                        <span className="md-demo-badge" data-kind="live" title={t("music.discovery.live_hint", { count: available })}>
                            {t("music.discovery.live_badge", { count: available })}
                        </span>
                    ) : null}
                </div>
            </div>

            <DiscoveryHeroBanners banners={banners} onAction={handleBanner} />

            <DiscoveryRecommendationColumns columns={feed.columns} tracksFor={tracksForColumn} onOpenColumn={handleOpenColumn} favoriteIds={favoriteIds} favoritePending={favoritePending} menuHandlers={menuHandlers} />

            {feed.playlists.length ? (
                <div>
                    <div className="md-section-head">
                        <div>
                            <h2>{t("music.discovery.playlist_shelf_title")}</h2>
                            <p>{t("music.discovery.playlist_shelf_subtitle")}</p>
                        </div>
                    </div>
                    <DiscoveryPlaylistShelf playlists={feed.playlists} onOpen={handleOpenPlaylist} />
                </div>
            ) : null}

            <DiscoveryAssetPreview favoriteIds={favoriteIds} favoritePending={favoritePending} menuHandlers={menuHandlers} />

            <DiscoveryDetailDrawer
                target={detail}
                canGoBack={Boolean(previousDetail)}
                onBack={backToPreviousDetail}
                onClose={closeDetail}
                favoriteIds={favoriteIds}
                favoritePending={favoritePending}
                menuHandlers={menuHandlers}
                onCreateFromPlaylist={handleCreateFromPlaylist}
                contextTracks={previousDetail && previousDetail.kind !== "track" ? previousDetail.tracks : feed?.tracks}
            />
        </section>
    );
}
