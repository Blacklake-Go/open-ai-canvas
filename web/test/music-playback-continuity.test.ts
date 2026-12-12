import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Window } from "happy-dom";
import localforage from "localforage";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { CachedResourceImage } from "../src/components/cached-resource-image";
import { MusicTrackPlayer } from "../src/supdance/plugins/music-generation/components/music-track-player";
import * as api from "../src/supdance/plugins/music-generation/services/music-api";
import { resetMusicDraftStorageForTest, selectPlayerWork, useMusicStore, type MusicDraft } from "../src/supdance/plugins/music-generation/stores/use-music-store";

class TestAudio {
    currentTime = 0;
    duration = 90;
    seeking = false;
    paused = true;
    playCount = 0;
    volume = 1;
    muted = false;
    loop = false;
    preload = "";
    onloadedmetadata: (() => void) | null = null;
    constructor(public src: string) {}
    pause() {
        this.paused = true;
    }
    play() {
        this.paused = false;
        this.playCount += 1;
        return Promise.resolve();
    }
}
const work = (taskId = "detail"): api.MusicTask => ({
    id: taskId,
    taskId,
    userId: "a",
    model: "model",
    mode: "simple",
    prompt: "piano",
    instrumental: false,
    durationTargetSeconds: 90,
    status: "completed",
    stage: "completed",
    createdAt: "",
    updatedAt: "",
    outputs: [{ id: `${taskId}:0`, outputIndex: 0, audioUrl: `https://audio.invalid/${taskId}-old.mp3`, durationMs: 90_000 }],
});
const source = (path: string) => readFileSync(join(import.meta.dir, "../src", path), "utf8");

describe("music account lifecycle and explicit playback", () => {
    let originalAudio: PropertyDescriptor | undefined;
    beforeEach(() => {
        useMusicStore.getState().resetUser();
        useMusicStore.getState().ensureUser("a");
        originalAudio = Object.getOwnPropertyDescriptor(globalThis, "Audio");
        Object.defineProperty(globalThis, "Audio", { configurable: true, value: TestAudio });
    });
    afterEach(() => {
        useMusicStore.getState().resetUser();
        if (originalAudio) Object.defineProperty(globalThis, "Audio", originalAudio);
        else Reflect.deleteProperty(globalThis, "Audio");
    });

    test("same account route entry retains audio, time, draft and submitted id; account change clears them", async () => {
        const task = work();
        const store = useMusicStore.getState();
        store.setDraftField("prompt", "edited");
        store.setSubmittedTask("submitted");
        expect(store.activeTrack).toBeNull();
        store.togglePlayback(task.outputs![0].id, task.outputs![0].audioUrl!, task);
        await Promise.resolve();
        store.seekAudio(31);
        const audio = useMusicStore.getState().audioElement;
        store.ensureUser("a");
        expect(useMusicStore.getState().audioElement).toBe(audio);
        expect(useMusicStore.getState().currentTime).toBe(31);
        expect(useMusicStore.getState().isPlaying).toBe(true);
        expect(useMusicStore.getState().draft.prompt).toBe("edited");
        expect(useMusicStore.getState().latestSubmittedTaskId).toBe("submitted");
        store.ensureUser("b");
        expect(audio?.src).toBe("");
        expect(useMusicStore.getState().audioElement).toBeNull();
        expect(useMusicStore.getState().latestSubmittedTaskId).toBeNull();
        expect(useMusicStore.getState().draft.prompt).toBe("");
        expect(selectPlayerWork(useMusicStore.getState())).toBeNull();
    });

    test("detail metadata survives absent history and refreshed URL resumes only on explicit play", async () => {
        const task = work();
        const output = task.outputs![0];
        const store = useMusicStore.getState();
        store.togglePlayback(output.id, output.audioUrl!, task);
        await Promise.resolve();
        store.seekAudio(24);
        store.pauseAudio();
        const oldAudio = useMusicStore.getState().audioElement;
        expect(selectPlayerWork(useMusicStore.getState())).toBe(task);
        const refreshed = { ...task, outputs: [{ ...output, audioUrl: "https://audio.invalid/new.mp3" }] };
        // Query refresh changes props, not the controller; no playback or seek is triggered.
        expect(useMusicStore.getState().audioElement).toBe(oldAudio);
        expect(useMusicStore.getState().currentTime).toBe(24);
        expect(useMusicStore.getState().isPlaying).toBe(false);
        store.togglePlayback(output.id, refreshed.outputs[0].audioUrl, refreshed);
        await Promise.resolve();
        expect(useMusicStore.getState().audioElement?.src).toBe(refreshed.outputs[0].audioUrl);
        expect(useMusicStore.getState().currentTime).toBe(24);
        expect(useMusicStore.getState().isPlaying).toBe(true);
        expect(selectPlayerWork(useMusicStore.getState())).toBe(refreshed);
        expect(oldAudio?.src).toBe("");
    });

    test("explicit detail metadata replaces the matching stale history snapshot", () => {
        const previous = work();
        const detail = { ...previous, title: "Fresh detail title" };
        useMusicStore.setState({ tasks: [previous] });
        useMusicStore.getState().togglePlayback(detail.outputs![0].id, detail.outputs![0].audioUrl!, detail);
        expect(selectPlayerWork(useMusicStore.getState())).toBe(detail);
        expect(useMusicStore.getState().tasks).toEqual([detail]);
    });

    test("newly submitted active work supplies metadata before it appears in history", () => {
        const task = work("new-task");
        useMusicStore.getState().setActiveTrack(task);
        useMusicStore.getState().playAudio(task.outputs![0].id, task.outputs![0].audioUrl!);
        expect(selectPlayerWork(useMusicStore.getState())).toBe(task);
        expect(useMusicStore.getState().tasks).toEqual([]);
    });

    test("late history and capabilities cannot rehydrate a different account", async () => {
        const history = Promise.withResolvers<Awaited<ReturnType<typeof api.listUserMusicTasks>>>();
        const caps = Promise.withResolvers<api.ModelCapabilities[]>();
        const list = spyOn(api, "listUserMusicTasks").mockReturnValueOnce(history.promise);
        const loadCaps = spyOn(api, "fetchMusicCapabilities").mockReturnValueOnce(caps.promise);
        try {
            const loading = useMusicStore.getState().loadTasks();
            const loadingCaps = useMusicStore.getState().loadCapabilities();
            useMusicStore.getState().ensureUser("b");
            history.resolve({ items: [work()], total: 1, page: 1, pageSize: 20 });
            caps.resolve([]);
            await Promise.all([loading, loadingCaps]);
            expect(useMusicStore.getState().userId).toBe("b");
            expect(useMusicStore.getState().tasks).toEqual([]);
            expect(useMusicStore.getState().loadingTasks).toBe(false);
            expect(useMusicStore.getState().loadingCaps).toBe(false);
            await expect(useMusicStore.getState().submitGeneration("a", 1)).rejects.toThrow("account has changed");
        } finally {
            list.mockRestore();
            loadCaps.mockRestore();
        }
    });

    test("draft hydration is once per scope, never overwrites an edit or accepts a late account response", async () => {
        resetMusicDraftStorageForTest();
        const storage = localforage.createInstance({ name: "supdance_music_drafts", storeName: "drafts" });
        const factory = spyOn(localforage, "createInstance").mockReturnValue(storage);
        const first = Promise.withResolvers<MusicDraft | null>();
        const second = Promise.withResolvers<MusicDraft | null>();
        const read = spyOn(storage, "getItem").mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockResolvedValue(null);
        try {
            const saved = { ...useMusicStore.getState().draft, prompt: "saved" };
            const initial = useMusicStore.getState().loadUserDraft("a");
            useMusicStore.getState().setDraftField("prompt", "live edit");
            const repeated = useMusicStore.getState().loadUserDraft("a");
            first.resolve(saved);
            await Promise.all([initial, repeated]);
            await useMusicStore.getState().loadUserDraft("a");
            expect(read).toHaveBeenCalledTimes(1);
            expect(useMusicStore.getState().draft.prompt).toBe("live edit");
            useMusicStore.getState().ensureUser("b");
            const pending = useMusicStore.getState().loadUserDraft("b");
            useMusicStore.getState().ensureUser("c");
            second.resolve(saved);
            await pending;
            expect(useMusicStore.getState().draft.prompt).toBe("");
        } finally {
            read.mockRestore();
            factory.mockRestore();
            resetMusicDraftStorageForTest();
        }
    });

    test("route surfaces never hover-play or route-pause, and refresh is explicitly source-owned", () => {
        const base = "supdance/plugins/music-generation/";
        for (const name of ["track-list", "music-playback-queue"]) {
            const content = source(`${base}components/${name}.tsx`);
            expect(content).not.toContain("onMouseEnter");
            expect(content).not.toContain("setTimeout");
            expect(content).toContain("onClick");
        }
        expect(source(`${base}components/music-track-player.tsx`)).not.toContain("pauseAudio");
        expect(source(`${base}components/waveform-player.tsx`)).not.toContain("loadTasks");
        expect(source(`${base}components/music-expanded-player.tsx`)).toContain("onRefreshAudio={onRefreshAudio}");
        const detail = source(`${base}pages/music-track-page.tsx`);
        expect(detail).toContain("forceRefreshAudio");
        expect(detail).toContain("onRefreshAudio={refreshTrackAudio}");
        const session = source("lib/user-session.ts");
        expect(session).toMatch(/subscribeUserSessionInvalidation\(\(\) => \{\s*clearPreviousMusicScope\(\);\s*useMusicStore\.getState\(\)\.resetUser\(\)/);
        expect(session).toContain("useMusicStore.getState().ensureUser(payload.user?.id)");
        expect(source(`${base}index.ts`)).toMatch(/deactivate: \(\) => \{\s*useMusicStore.getState\(\).resetUser\(\)/);
    });

    test("showPlaybackRate is enabled in workbench, track detail page and expanded player", () => {
        const base = "supdance/plugins/music-generation/";
        expect(source(`${base}pages/music-workbench-page.tsx`)).toMatch(/<WaveformPlayer[\s\S]*?showPlaybackRate/);
        expect(source(`${base}pages/music-track-page.tsx`)).toMatch(/<WaveformPlayer[\s\S]*?showPlaybackRate/);
        expect(source(`${base}components/music-expanded-player.tsx`)).toMatch(/<WaveformPlayer[\s\S]*?showPlaybackRate/);
    });

    test("CachedResourceImage and stage cards omit image elements before the cover is ready", async () => {
        const noSrcHtml = renderToStaticMarkup(React.createElement(CachedResourceImage, { src: "", alt: "cover" }));
        expect(noSrcHtml).not.toContain("<img");

        const pendingRemoteHtml = renderToStaticMarkup(
            React.createElement(CachedResourceImage, {
                src: "https://cdn.example.com/cover.png",
                alt: "cover",
                loadingFallback: React.createElement("span", { "data-testid": "loading-art" }),
            }),
        );
        expect(pendingRemoteHtml).not.toContain("<img");
        expect(pendingRemoteHtml).toContain("loading-art");

        const noCoverWork = work("empty-cover");
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const stageHtml = renderToStaticMarkup(
            React.createElement(
                QueryClientProvider,
                { client },
                React.createElement(
                    MemoryRouter,
                    { initialEntries: ["/toolbox/music"] },
                    React.createElement(MusicTrackPlayer, {
                        task: noCoverWork,
                        output: noCoverWork.outputs![0],
                        onRefresh: () => {},
                        refreshing: false,
                        trackActions: { details: () => {}, trim: () => {} },
                    }),
                ),
            ),
        );
        expect(stageHtml).not.toContain("<img");
        client.clear();

        const dom = new Window({ url: "http://localhost/toolbox/music" });
        const keys = ["window", "document", "HTMLElement", "Element", "Node", "IS_REACT_ACT_ENVIRONMENT"] as const;
        const previous = new Map<string, PropertyDescriptor | undefined>();
        for (const key of keys) previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
        Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: dom });
        Object.defineProperty(globalThis, "document", { configurable: true, writable: true, value: dom.document });
        Object.defineProperty(globalThis, "HTMLElement", { configurable: true, writable: true, value: dom.HTMLElement });
        Object.defineProperty(globalThis, "Element", { configurable: true, writable: true, value: dom.Element });
        Object.defineProperty(globalThis, "Node", { configurable: true, writable: true, value: dom.Node });
        Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { configurable: true, writable: true, value: true });

        try {
            const container = dom.document.createElement("div");
            dom.document.body.appendChild(container);
            const root = createRoot(container);
            await act(async () => {
                root.render(
                    React.createElement(CachedResourceImage, {
                        src: "",
                        alt: "",
                        fallback: React.createElement("span", { "data-testid": "empty-fallback" }, "fallback"),
                    }),
                );
            });
            await act(async () => {
                await Promise.resolve();
            });
            expect(container.querySelector("img")).toBeNull();
            expect(container.querySelector('[data-testid="empty-fallback"]')).not.toBeNull();
            await act(async () => {
                root.unmount();
            });
        } finally {
            for (const key of keys) {
                const desc = previous.get(key);
                if (desc) Object.defineProperty(globalThis, key, desc);
                else Reflect.deleteProperty(globalThis, key);
            }
            dom.close();
        }
    });

    test("MusicTrackPlayer renders an interactive stage play button bound to unified togglePlayback", async () => {
        const dom = new Window({ url: "http://localhost/toolbox/music" });
        const keys = [
            "window",
            "document",
            "HTMLElement",
            "HTMLButtonElement",
            "Element",
            "Node",
            "SVGElement",
            "Event",
            "CustomEvent",
            "requestAnimationFrame",
            "cancelAnimationFrame",
            "getComputedStyle",
            "matchMedia",
            "IS_REACT_ACT_ENVIRONMENT",
        ] as const;
        const previous = new Map<string, PropertyDescriptor | undefined>();
        for (const key of keys) previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
        Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: dom });
        Object.defineProperty(globalThis, "document", { configurable: true, writable: true, value: dom.document });
        Object.defineProperty(globalThis, "HTMLElement", { configurable: true, writable: true, value: dom.HTMLElement });
        Object.defineProperty(globalThis, "HTMLButtonElement", { configurable: true, writable: true, value: dom.HTMLButtonElement });
        Object.defineProperty(globalThis, "Element", { configurable: true, writable: true, value: dom.Element });
        Object.defineProperty(globalThis, "Node", { configurable: true, writable: true, value: dom.Node });
        Object.defineProperty(globalThis, "SVGElement", { configurable: true, writable: true, value: dom.SVGElement });
        Object.defineProperty(globalThis, "Event", { configurable: true, writable: true, value: dom.Event });
        Object.defineProperty(globalThis, "CustomEvent", { configurable: true, writable: true, value: dom.CustomEvent });
        Object.defineProperty(globalThis, "requestAnimationFrame", { configurable: true, writable: true, value: (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0) });
        Object.defineProperty(globalThis, "cancelAnimationFrame", { configurable: true, writable: true, value: (id: number) => clearTimeout(id) });
        Object.defineProperty(globalThis, "getComputedStyle", { configurable: true, writable: true, value: dom.getComputedStyle.bind(dom) });
        Object.defineProperty(globalThis, "matchMedia", {
            configurable: true,
            writable: true,
            value: () => ({ matches: false, media: "", onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }),
        });
        Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { configurable: true, writable: true, value: true });

        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        try {
            const trackWork = work("stage-play");
            const output = trackWork.outputs![0];
            const container = dom.document.createElement("div");
            dom.document.body.appendChild(container);
            const root = createRoot(container);

            await act(async () => {
                root.render(
                    React.createElement(
                        QueryClientProvider,
                        { client },
                        React.createElement(
                            MemoryRouter,
                            { initialEntries: ["/toolbox/music"] },
                            React.createElement(MusicTrackPlayer, {
                                task: trackWork,
                                output,
                                onRefresh: () => {},
                                refreshing: false,
                                trackActions: { details: () => {}, trim: () => {} },
                            }),
                        ),
                    ),
                );
            });

            const playBtn = container.querySelector<HTMLButtonElement>(".creation-music-play-btn");
            expect(playBtn).not.toBeNull();
            expect(playBtn?.disabled).toBe(false);

            await act(async () => {
                playBtn?.click();
                await Promise.resolve();
            });
            expect(useMusicStore.getState().playingTaskId).toBe(output.id);
            expect(useMusicStore.getState().isPlaying).toBe(true);
            expect(selectPlayerWork(useMusicStore.getState())).toBe(trackWork);

            await act(async () => {
                playBtn?.click();
                await Promise.resolve();
            });
            expect(useMusicStore.getState().isPlaying).toBe(false);

            const unplayableWork = { ...trackWork, outputs: [{ ...output, audioUrl: "" }] };
            await act(async () => {
                root.render(
                    React.createElement(
                        QueryClientProvider,
                        { client },
                        React.createElement(
                            MemoryRouter,
                            { initialEntries: ["/toolbox/music"] },
                            React.createElement(MusicTrackPlayer, {
                                task: unplayableWork,
                                output: unplayableWork.outputs[0],
                                onRefresh: () => {},
                                refreshing: false,
                                trackActions: { details: () => {}, trim: () => {} },
                            }),
                        ),
                    ),
                );
            });
            expect(container.querySelector<HTMLButtonElement>(".creation-music-play-btn")?.disabled).toBe(true);

            await act(async () => {
                root.unmount();
            });
        } finally {
            client.clear();
            for (const key of keys) {
                const desc = previous.get(key);
                if (desc) Object.defineProperty(globalThis, key, desc);
                else Reflect.deleteProperty(globalThis, key);
            }
            dom.close();
        }
    });

    test("my-works drawer keeps bottom WaveformPlayer unobstructed and displays library prominently on desktop & mobile", () => {
        const base = "supdance/plugins/music-generation/";
        const workbench = source(`${base}pages/music-workbench-page.tsx`);
        expect(workbench).toContain("[data-workspace-bottom-bar]");
        expect(workbench).toContain("workspace-bottom-bar-change");
        expect(workbench).toContain("focusable={{ trap: false }}");
        expect(workbench).toContain("bottom: drawerBottomInset");

        const islandCss = source(`${base}styles/music-island.css`);
        expect(islandCss).toMatch(/\.music-workbench-library-drawer\s+\.music-drawer-workspace\s*\{[^}]*display:\s*grid[^}]*grid-template-columns:/s);
        expect(islandCss).toMatch(/@media\s*\(max-width:\s*960px\)\s*\{[\s\S]*\.music-workbench-library-drawer\s+\.music-library\s*\{[^}]*order:\s*-1/s);

        const workbenchCss = source(`${base}styles/music-workbench.css`);
        expect(workbenchCss).toMatch(/\.music-workbench-page\s+\.music-player\[data-workspace-bottom-bar\]\s*\{[^}]*z-index:/s);
    });
});
