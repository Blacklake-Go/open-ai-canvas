import { create } from "zustand";

import { ApiError } from "@/services/api/request";
import { useUserStore } from "@/stores/use-user-store";

import { addMusicFavorite, listMusicFavorites, removeMusicFavorite } from "../api/discovery-api";
import { buildShowcase, getHomepageDiscoveryFeed } from "../adapters/inspiration-adapter";
import { buildShowcasePayload, showcaseBannersToCreationBanners } from "../adapters/showcase-adapter";
import { fetchMusicShowcase } from "@/supdance/plugins/music-generation/services/music-showcase";
import type { DiscoveryColumn, DiscoveryPayload, QueueTrack } from "../types";
import type { MusicCreationBanner } from "../utils/music-creation-banners";

/**
 * Homepage discovery content + user library state.
 *
 * Content comes from the studio showcase (`scope === "studio"`) or the live
 * public inspiration centre. Unconfigured or empty setups settle cleanly to
 * `origin: "none"` without firing unbacked endpoints or showing fake demo data.
 */

type Translate = (key: string, params?: Record<string, string | number>, fallback?: string) => string;

type LoadState = "idle" | "loading" | "ready" | "error";

export type ContentOrigin = "showcase" | "inspiration" | "none";

export type DiscoveryScope = "create" | "studio";

interface ScopedFeedState {
    feed: DiscoveryPayload | null;
    showcaseBanners: MusicCreationBanner[];
    loadState: LoadState;
    loadError: string;
    /** Where the visible content came from. */
    origin: ContentOrigin;
    /** Number of real assets the inspiration centre offered. */
    available: number;
}

const emptyScopedState = (): ScopedFeedState => ({
    feed: null,
    showcaseBanners: [],
    loadState: "idle",
    loadError: "",
    origin: "none",
    available: 0,
});

const scopeRequestSeq: Record<DiscoveryScope, number> = {
    create: 0,
    studio: 0,
};

interface DiscoveryLibraryState extends ScopedFeedState {
    activeScope: DiscoveryScope;
    byScope: Record<DiscoveryScope, ScopedFeedState>;

    favoriteIds: Set<string>;
    favoritePending: Set<string>;
    favoritesState: LoadState;

    loadFeed: (t: Translate, scope: DiscoveryScope) => Promise<void>;
    loadFavorites: () => Promise<void>;
    toggleFavorite: (trackId: string, signedIn: boolean) => Promise<boolean>;

    trackById: (id: string) => QueueTrack | undefined;
    tracksByIds: (ids: string[]) => QueueTrack[];
    /** Full list behind "查看更多" — never just the three preview rows. */
    columnTracks: (column: DiscoveryColumn) => QueueTrack[];
}

function isAbort(error: unknown) {
    return error instanceof DOMException && error.name === "AbortError";
}

function originOf(): string {
    return typeof window === "undefined" ? "" : window.location.origin;
}

function readLocalFavorites(userId: string): Set<string> {
    try {
        const raw: unknown = JSON.parse(localStorage.getItem(`supdance:discovery:favorites:${userId}`) || "[]");
        return new Set(Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : []);
    } catch {
        return new Set();
    }
}

function writeLocalFavorites(userId: string, ids: Set<string>): boolean {
    try {
        localStorage.setItem(`supdance:discovery:favorites:${userId}`, JSON.stringify([...ids]));
        return true;
    } catch {
        return false;
    }
}

function withFavorite(ids: Set<string>, trackId: string, selected: boolean) {
    const next = new Set(ids);
    if (selected) next.add(trackId);
    else next.delete(trackId);
    return next;
}

function newLibrary() {
    return { localOnly: false, confirmed: new Set<string>(), loading: null as Promise<void> | null };
}

let library = newLibrary();

function isNotFoundError(error: unknown): boolean {
    return error instanceof ApiError && error.status === 404;
}

export const useDiscoveryLibraryStore = create<DiscoveryLibraryState>((set, get) => {
    const commitScope = (scope: DiscoveryScope, seq: number, patch: Partial<ScopedFeedState>) => {
        if (scopeRequestSeq[scope] !== seq) return;
        set((state) => {
            const nextScopeState = { ...state.byScope[scope], ...patch };
            const nextByScope = { ...state.byScope, [scope]: nextScopeState };
            if (state.activeScope !== scope) {
                return { byScope: nextByScope };
            }
            return { byScope: nextByScope, ...nextScopeState };
        });
    };

    return {
        ...emptyScopedState(),
        activeScope: "create",
        byScope: {
            create: emptyScopedState(),
            studio: emptyScopedState(),
        },

        favoriteIds: new Set(),
        favoritePending: new Set(),
        favoritesState: "idle",

        loadFeed: async (t, scope) => {
            const currentScopeState = get().byScope[scope];
            if (get().activeScope !== scope) {
                set({ activeScope: scope, ...currentScopeState });
            }
            if (currentScopeState.loadState === "loading" || (currentScopeState.loadState === "ready" && !currentScopeState.loadError)) return;

            const seq = ++scopeRequestSeq[scope];
            commitScope(scope, seq, { loadState: "loading", loadError: "" });

            // 1) Studio-only: the admin-managed music showcase. "/create" never loads
            // studio showcase tracks or banners so homepage inspiration stays isolated.
            if (scope === "studio") {
                try {
                    const showcase = await fetchMusicShowcase();
                    if (scopeRequestSeq[scope] !== seq) return;
                    const adminBanners = showcaseBannersToCreationBanners(showcase.banners, t);
                    const payload = buildShowcasePayload(showcase, t);
                    if (payload) {
                        commitScope(scope, seq, {
                            feed: payload,
                            showcaseBanners: adminBanners,
                            loadState: "ready",
                            origin: "showcase",
                            available: payload.tracks.length,
                            loadError: "",
                        });
                        return;
                    }
                    commitScope(scope, seq, { showcaseBanners: adminBanners });
                } catch (error) {
                    if (isAbort(error)) {
                        commitScope(scope, seq, { loadState: "idle" });
                        return;
                    }
                    commitScope(scope, seq, { showcaseBanners: [] });
                }
            } else {
                commitScope(scope, seq, { showcaseBanners: [] });
            }

            // 2) Inspiration-centre content, shaped by the admin selection.
            let inspirationError = "";
            try {
                const inspiration = await getHomepageDiscoveryFeed();
                if (scopeRequestSeq[scope] !== seq) return;
                const built = buildShowcase({
                    feed: inspiration,
                    showcase: inspiration.showcase ?? null,
                    origin: originOf(),
                    t,
                });
                if (built.payload) {
                    commitScope(scope, seq, {
                        feed: built.payload,
                        loadState: "ready",
                        origin: "inspiration",
                        available: built.available,
                        loadError: "",
                        ...(scope === "create" ? { showcaseBanners: [] } : {}),
                    });
                    return;
                }
                // Disabled, hidden, empty, or no usable covers: settle cleanly without demo fallback.
                commitScope(scope, seq, {
                    feed: null,
                    loadState: "ready",
                    origin: "none",
                    available: 0,
                    loadError: "",
                    ...(scope === "create" ? { showcaseBanners: [] } : {}),
                });
                return;
            } catch (error) {
                if (isAbort(error)) {
                    commitScope(scope, seq, { loadState: "idle" });
                    return;
                }
                inspirationError = error instanceof Error ? error.message : String(error);
            }

            // 3) Unconfigured / 404 / error fallback: settle cleanly with no fake demo data.
            commitScope(scope, seq, {
                feed: null,
                loadState: "ready",
                origin: "none",
                available: 0,
                loadError: inspirationError,
                ...(scope === "create" ? { showcaseBanners: [] } : {}),
            });
        },

        loadFavorites: async () => {
            const userId = useUserStore.getState().user?.id;
            if (!userId || get().favoritePending.size) return;
            const session = library;
            if (session.loading) return session.loading;
            set({ favoritesState: "loading" });
            session.loading = listMusicFavorites()
                .then(({ trackIds }) => {
                    if (session !== library) return;
                    session.localOnly = false;
                    session.confirmed = new Set(trackIds);
                    writeLocalFavorites(userId, session.confirmed);
                    set({ favoriteIds: session.confirmed, favoritesState: "ready" });
                })
                .catch((error) => {
                    if (session !== library) return;
                    if (isNotFoundError(error)) {
                        session.localOnly = true;
                        session.confirmed = readLocalFavorites(userId);
                        set({ favoriteIds: session.confirmed, favoritesState: "ready" });
                    } else {
                        set({ favoritesState: "error" });
                    }
                })
                .finally(() => {
                    session.loading = null;
                });
            await session.loading;
        },

        toggleFavorite: async (trackId, signedIn) => {
            const userId = useUserStore.getState().user?.id;
            if (!signedIn || !userId || !trackId.trim()) return false;
            const session = library;
            if (get().favoritesState !== "ready") await get().loadFavorites();
            if (session !== library || get().favoritesState !== "ready") return false;
            const { favoriteIds, favoritePending } = get();
            if (favoritePending.has(trackId)) return false;
            const wasFavorite = favoriteIds.has(trackId);
            set({ favoriteIds: withFavorite(favoriteIds, trackId, !wasFavorite), favoritePending: new Set(favoritePending).add(trackId) });
            let saved = true;
            if (!session.localOnly) {
                try {
                    if (wasFavorite) await removeMusicFavorite(trackId);
                    else await addMusicFavorite(trackId);
                } catch {
                    saved = false;
                }
            }
            if (session !== library) return false;
            if (saved) {
                const confirmed = withFavorite(session.confirmed, trackId, !wasFavorite);
                saved = writeLocalFavorites(userId, confirmed) || !session.localOnly;
                if (saved) session.confirmed = confirmed;
            }
            const done = new Set(get().favoritePending);
            done.delete(trackId);
            set({ favoriteIds: saved ? get().favoriteIds : withFavorite(get().favoriteIds, trackId, wasFavorite), favoritePending: done });
            return saved;
        },

        trackById: (id) => get().feed?.tracks.find((track) => track.id === id),
        tracksByIds: (ids) => {
            const tracks = get().feed?.tracks ?? [];
            const index = new Map(tracks.map((track) => [track.id, track]));
            return ids.map((id) => index.get(id)).filter((track): track is QueueTrack => Boolean(track));
        },
        columnTracks: (column) => get().tracksByIds(column.allTrackIds ?? column.trackIds),
    };
});

useUserStore.subscribe((state, previous) => {
    if (state.user?.id === previous.user?.id) return;
    library = newLibrary();
    useDiscoveryLibraryStore.setState({ favoriteIds: new Set(), favoritePending: new Set(), favoritesState: "idle" });
});
