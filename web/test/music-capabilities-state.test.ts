import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import * as api from "../src/supdance/plugins/music-generation/services/music-api";
import { useMusicStore } from "../src/supdance/plugins/music-generation/stores/use-music-store";

const capability: api.ModelCapabilities = {
    id: "configured",
    name: "Configured",
    version: "",
    modes: ["simple", "custom"],
    minDuration: 0,
    maxDuration: 0,
    formats: ["mp3"],
    minInputChars: 5,
    maxPromptChars: 700,
    maxLyricsChars: 700,
    costPerSecondMicrocredits: 0,
    stemSeparation: false,
    available: true,
    lyricsSupported: true,
    styleSupported: true,
};
const store = () => useMusicStore.getState();
const song = (id: string, status: api.MusicTask["status"]): api.MusicTask => ({
    id,
    taskId: id,
    userId: "current-user",
    model: capability.id,
    mode: "simple",
    prompt: "piano",
    instrumental: false,
    durationTargetSeconds: 0,
    status,
    stage: status,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
});
const historyPage = (...items: api.MusicTask[]) => ({ items, total: items.length, page: 1, pageSize: 50 });
let previous: ReturnType<typeof store>;
beforeEach(() => {
    previous = store();
    store().resetUser();
    store().ensureUser("current-user");
});
afterEach(() => {
    store().resetUser();
    useMusicStore.setState(previous, true);
});

describe("music task list and polling", () => {
    test("list retries preserve independent model errors and ignore stale success and failure", async () => {
        const slow = Promise.withResolvers<ReturnType<typeof historyPage>>();
        const late = Promise.withResolvers<ReturnType<typeof historyPage>>();
        const latest = song("latest", "completed");
        const list = spyOn(api, "listUserMusicTasks").mockReturnValueOnce(slow.promise).mockReturnValueOnce(late.promise).mockRejectedValueOnce(new Error("history offline")).mockResolvedValueOnce(historyPage(latest));
        try {
            useMusicStore.setState({ loadError: "catalog offline" });
            const first = store().loadTasks();
            const second = store().loadTasks();
            await store().loadTasks(2);
            expect(store().taskLoadError).toEqual({ page: 2, message: "history offline" });
            expect(store().loadError).toBe("catalog offline");
            await store().loadTasks();
            slow.resolve(historyPage(song("stale", "queued")));
            late.reject(new Error("late error"));
            await Promise.all([first, second]);
            expect(store().tasks).toEqual([latest]);
            expect(store().taskLoadError).toBeNull();
            expect(store().loadError).toBe("catalog offline");
            expect(store().loadingTasks).toBe(false);
        } finally {
            list.mockRestore();
        }
    });

    let tick = () => {};
    function capturePolling() {
        return spyOn(globalThis, "setInterval").mockImplementation((callback) => {
            tick = () => {
                if (typeof callback === "function") callback();
            };
            return setTimeout(() => {}, 60000);
        });
    }

    test("poll recovery clears only that task's error and long jobs refresh every third tick", async () => {
        const interval = capturePolling();
        const first = song("first", "queued");
        const second = song("second", "queued");
        const list = spyOn(api, "listUserMusicTasks").mockResolvedValueOnce(historyPage(first, second)).mockRejectedValueOnce(new Error("history offline"));
        const query = spyOn(api, "queryMusicTask").mockRejectedValueOnce(new Error("first offline")).mockResolvedValueOnce(song("second", "completed")).mockResolvedValue(first);
        try {
            await store().loadTasks();
            tick();
            await Promise.resolve();
            expect(store().taskPollErrors.get("first")).toBe("first offline");
            expect(store().loadError).toBe("");
            await store().loadTasks();
            tick();
            await Promise.resolve();
            expect(store().taskPollErrors.size).toBe(0);
            expect(store().taskLoadError?.message).toBe("history offline");
            for (let cycle = 3; cycle <= 21; cycle++) {
                tick();
                await Promise.resolve();
            }
            expect(query.mock.calls.filter(([id]) => id === "first")).toHaveLength(12);
        } finally {
            interval.mockRestore();
            list.mockRestore();
            query.mockRestore();
        }
    });

    test.each(["list", "poll"])("a late %s cannot replace a completed song with a queued one", async (last) => {
        const interval = capturePolling();
        const queued = song("task", "queued");
        const done = song("task", "completed");
        const refresh = Promise.withResolvers<ReturnType<typeof historyPage>>();
        const poll = Promise.withResolvers<api.MusicTask>();
        const list = spyOn(api, "listUserMusicTasks").mockResolvedValueOnce(historyPage(queued)).mockReturnValueOnce(refresh.promise);
        const query = spyOn(api, "queryMusicTask").mockReturnValueOnce(poll.promise);
        try {
            await store().loadTasks();
            tick();
            const loading = store().loadTasks();
            if (last === "list") {
                poll.resolve(done);
                await Promise.resolve();
                refresh.resolve(historyPage(queued));
            } else {
                refresh.resolve(historyPage(done));
                await loading;
                poll.resolve(queued);
            }
            await loading;
            expect(store().tasks).toEqual([done]);
            expect(store().activeTrack?.status).toBe("completed");
            expect(store().activeTaskIds.size).toBe(0);
        } finally {
            interval.mockRestore();
            list.mockRestore();
            query.mockRestore();
        }
    });

    test("a previous account's late poll and list cannot affect the next account", async () => {
        const interval = capturePolling();
        const refresh = Promise.withResolvers<ReturnType<typeof historyPage>>();
        const poll = Promise.withResolvers<api.MusicTask>();
        const list = spyOn(api, "listUserMusicTasks")
            .mockResolvedValueOnce(historyPage(song("task", "queued")))
            .mockReturnValueOnce(refresh.promise);
        const query = spyOn(api, "queryMusicTask").mockReturnValueOnce(poll.promise);
        try {
            await store().loadTasks();
            tick();
            const loading = store().loadTasks();
            store().ensureUser("next-user");
            poll.reject(new Error("previous account"));
            refresh.resolve(historyPage(song("task", "completed")));
            await loading;
            expect(store().tasks).toEqual([]);
            expect(store().taskPollErrors.size).toBe(0);
            expect(store().taskLoadError).toBeNull();
        } finally {
            interval.mockRestore();
            list.mockRestore();
            query.mockRestore();
        }
    });
});

describe("real music capability state boundaries", () => {
    test.each(["success", "failure"])("previous account's late capability %s cannot write into the next account", async (settlement) => {
        const old = Promise.withResolvers<api.ModelCapabilities[]>();
        const current = Promise.withResolvers<api.ModelCapabilities[]>();
        const fetch = spyOn(api, "fetchMusicCapabilities").mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
        try {
            const a = store().loadCapabilities();
            store().resetUser();
            const b = store().loadCapabilities();
            if (settlement === "success") old.resolve([{ ...capability, id: "old-account" }]);
            else old.reject(new Error("old account unauthorized"));
            await a;
            expect(store().capabilities).toEqual([]);
            expect(store().loadingCaps).toBe(true);
            expect(store().loadError).toBe("");
            current.resolve([capability]);
            await b;
            expect(store().capabilities).toEqual([capability]);
            expect(store().draft.model).toBe(capability.id);
        } finally {
            fetch.mockRestore();
        }
    });
    test("refresh clears stale capabilities; latest started refresh wins, including login failures", async () => {
        useMusicStore.setState({ capabilities: [capability], draft: { ...store().draft, model: capability.id, prompt: "piano" } });
        const old = Promise.withResolvers<api.ModelCapabilities[]>();
        const current = Promise.withResolvers<api.ModelCapabilities[]>();
        const fetch = spyOn(api, "fetchMusicCapabilities").mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise).mockResolvedValueOnce([capability]);
        const submit = spyOn(api, "submitMusicTask");
        try {
            const a = store().loadCapabilities();
            expect(store().capabilities).toEqual([]);
            await expect(store().submitGeneration("current-user", 10)).rejects.toThrow("Refresh the model");
            expect(submit).not.toHaveBeenCalled();
            const b = store().loadCapabilities();
            current.reject(new Error("401 Login required"));
            await b;
            old.resolve([capability]);
            await a;
            expect(store().loadingCaps).toBe(false);
            expect(store().capabilities).toEqual([]);
            expect(store().loadError).toBe("401 Login required");
            await store().loadCapabilities();
            expect(store().loadError).toBe("");
            expect(store().capabilities).toEqual([capability]);
        } finally {
            fetch.mockRestore();
            submit.mockRestore();
        }
    });
    test.each(["short", "long", "shared"])("store rejects %s input before a generation write", async (kind) => {
        const selected = { ...capability, styleSharesPromptLimit: kind === "shared" };
        const prompt = kind === "short" ? "🎶".repeat(4) : kind === "long" ? "🎶".repeat(701) : "piano";
        useMusicStore.setState({ capabilities: [selected], draft: { ...store().draft, model: selected.id, prompt, simpleTags: kind === "shared" ? "x".repeat(699) : "" } });
        const submit = spyOn(api, "submitMusicTask");
        try {
            await expect(store().submitGeneration("current-user", 10)).rejects.toThrow("Invalid music input");
            expect(submit).not.toHaveBeenCalled();
            expect(store().submitting).toBe(false);
        } finally {
            submit.mockRestore();
        }
    });
});
