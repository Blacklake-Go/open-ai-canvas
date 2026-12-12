import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { ApiError } from "../src/services/api/request";
import { useUserStore } from "../src/stores/use-user-store";
import * as favorites from "../src/supdance/music-discovery/api/discovery-api";
import * as inspiration from "../src/supdance/music-discovery/adapters/inspiration-adapter";
import * as showcase from "../src/supdance/plugins/music-generation/services/music-showcase";
import { useDiscoveryLibraryStore } from "../src/supdance/music-discovery/stores/use-discovery-library-store";

const store = useDiscoveryLibraryStore.getState;
const signIn = (id: string) => useUserStore.getState().setUser({ id, username: id, displayName: id, role: "user", status: "active" });
const cache = new Map<string, string>();
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const previousUser = useUserStore.getState().user;
const missing = new ApiError("not found", { status: 404 });

beforeEach(() => {
    cache.clear();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key: string) => cache.get(key), setItem: (key: string, value: string) => cache.set(key, value) } });
    signIn("alice");
});
afterEach(() => {
    useUserStore.getState().setUser(previousUser);
    useDiscoveryLibraryStore.setState(useDiscoveryLibraryStore.getInitialState(), true);
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
});

test("failed discovery can be retried and studio fallback never invents playable audio", async () => {
    const music = spyOn(showcase, "fetchMusicShowcase")
        .mockRejectedValueOnce(missing)
        .mockRejectedValueOnce(missing)
        .mockResolvedValueOnce({
            banners: [],
            albums: [],
            tracks: [{ id: "rain", title: "Rain", artist: "", audioKey: "builtin:rain", coverKey: "", lyrics: "", durationMs: 39000, useCase: "mv", albumId: "" }],
        });
    const feed = spyOn(inspiration, "getHomepageDiscoveryFeed")
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce({
            enabled: true,
            entries: [{ id: "poster", image: "https://cdn.example/cover.png", mode: "image", prompt: "rain", title: "Rain", description: "", sourceId: "source", addedAt: "2026-01-01" }],
            categories: {},
        });
    try {
        await store().loadFeed((key) => key, "studio");
        expect(store().loadError).toBe("offline");
        await store().loadFeed((key) => key, "studio");
        expect(store().origin).toBe("inspiration");
        expect(store().feed?.tracks[0]).toMatchObject({ id: "poster", isPlayable: false });
        useDiscoveryLibraryStore.setState(useDiscoveryLibraryStore.getInitialState(), true);
        await store().loadFeed((key) => key, "studio");
        expect(store().origin).toBe("showcase");
        expect(store().feed?.tracks[0]).toMatchObject({ id: "rain", isPlayable: true });
        expect(feed).toHaveBeenCalledTimes(2);
    } finally {
        music.mockRestore();
        feed.mockRestore();
    }
});

test("missing favorites API uses only this account's local library and never posts", async () => {
    const list = spyOn(favorites, "listMusicFavorites").mockRejectedValue(missing);
    const add = spyOn(favorites, "addMusicFavorite").mockResolvedValue({});
    try {
        await store().loadFavorites();
        expect(await store().toggleFavorite("rain", true)).toBe(true);
        signIn("bob");
        expect(store().favoriteIds.size).toBe(0);
        await store().loadFavorites();
        expect(await store().toggleFavorite("wind", true)).toBe(true);
        signIn("alice");
        await store().loadFavorites();
        expect([...store().favoriteIds]).toEqual(["rain"]);
        expect(add).not.toHaveBeenCalled();
        expect(cache.get("supdance:discovery:favorites:bob")).toBe('["wind"]');
    } finally {
        list.mockRestore();
        add.mockRestore();
    }
});

test("late loads and mutations cannot cross accounts even after signing back in", async () => {
    const slowRead = Promise.withResolvers<{ trackIds: string[] }>();
    const slowWrite = Promise.withResolvers<unknown>();
    const list = spyOn(favorites, "listMusicFavorites")
        .mockReturnValueOnce(slowRead.promise)
        .mockResolvedValueOnce({ trackIds: ["bob-only"] })
        .mockResolvedValueOnce({ trackIds: ["alice-only"] });
    const add = spyOn(favorites, "addMusicFavorite").mockReturnValueOnce(slowWrite.promise);
    try {
        const read = store().loadFavorites();
        signIn("bob");
        await store().loadFavorites();
        slowRead.resolve({ trackIds: ["late"] });
        await read;
        expect([...store().favoriteIds]).toEqual(["bob-only"]);
        const write = store().toggleFavorite("rain", true);
        signIn("alice");
        await store().loadFavorites();
        slowWrite.resolve({});
        expect(await write).toBe(false);
        expect([...store().favoriteIds]).toEqual(["alice-only"]);
        expect(store().favoritePending.size).toBe(0);
        expect(cache.get("supdance:discovery:favorites:alice")).toBe('["alice-only"]');
    } finally {
        list.mockRestore();
        add.mockRestore();
    }
});

test("out-of-order favorite writes cache only confirmed changes and roll back only the failed track", async () => {
    const remove = Promise.withResolvers<unknown>();
    const slowAdd = Promise.withResolvers<unknown>();
    const list = spyOn(favorites, "listMusicFavorites").mockResolvedValue({ trackIds: ["old"] });
    const deleteFavorite = spyOn(favorites, "removeMusicFavorite").mockReturnValueOnce(remove.promise);
    const add = spyOn(favorites, "addMusicFavorite").mockReturnValueOnce(slowAdd.promise).mockResolvedValueOnce({});
    try {
        await store().loadFavorites();
        const first = store().toggleFavorite("old", true);
        const failed = store().toggleFavorite("rejected", true);
        expect(await store().toggleFavorite("new", true)).toBe(true);
        expect(cache.get("supdance:discovery:favorites:alice")).toBe('["old","new"]');
        remove.resolve({});
        expect(await first).toBe(true);
        slowAdd.reject(new ApiError("denied", { status: 403 }));
        expect(await failed).toBe(false);
        expect([...store().favoriteIds]).toEqual(["new"]);
        expect(cache.get("supdance:discovery:favorites:alice")).toBe('["new"]');
    } finally {
        list.mockRestore();
        deleteFavorite.mockRestore();
        add.mockRestore();
    }
});
