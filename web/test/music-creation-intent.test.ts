import { describe, expect, test } from "bun:test";
import { planMusicCreationIntent } from "../src/supdance/plugins/music-generation/services/music-creation-intent";
import type { ModelCapabilities } from "../src/supdance/plugins/music-generation/services/music-api";

const cap = (overrides: Partial<ModelCapabilities> = {}): ModelCapabilities => ({
    id: "configured::music",
    name: "Configured model",
    version: "v1",
    modes: ["simple", "custom"],
    available: true,
    minDuration: 0,
    maxDuration: 0,
    formats: ["mp3"],
    maxPromptChars: 1500,
    maxLyricsChars: 3000,
    costPerSecondMicrocredits: 0,
    stemSeparation: false,
    instrumentalSupported: true,
    ...overrides,
});

describe("banner destination is a capability-aware editing intent", () => {
    test("keeps the current compatible model without depending on a brand name", () => {
        const plan = planMusicCreationIntent("song", { mode: "custom", model: "current" }, [cap(), cap({ id: "current" })]);
        expect(plan).toEqual({ mode: "custom", draftMode: "custom", instrumental: false, modelId: "current" });
    });
    test("chooses custom-only real configuration if simple generation is unavailable", () => {
        const plan = planMusicCreationIntent("song", { mode: "simple", model: "removed" }, [cap({ modes: ["custom"] })]);
        expect(plan.mode).toBe("custom");
        expect(plan.modelId).toBe("configured::music");
    });
    test("does not downgrade an instrumental request to vocals or an audio tool", () => {
        const caps = [cap({ instrumentalSupported: false }), cap({ id: "tool", operations: ["remix"] }), cap({ id: "offline", available: false })];
        expect(planMusicCreationIntent("instrumental", { mode: "custom", model: "configured::music" }, caps)).toEqual({ mode: "instrumental", draftMode: "simple", instrumental: true, modelId: undefined });
    });
    test("unconfigured banners still open the requested draft but never fabricate a model", () => {
        expect(planMusicCreationIntent("song", { mode: "simple", model: "stale" }, []).modelId).toBeUndefined();
    });
    test("planning never mutates prompt, lyrics or current model", () => {
        const draft = { mode: "custom" as const, model: "old", prompt: "我的原文", lyrics: "[Verse]\nÉté" };
        const original = structuredClone(draft);
        planMusicCreationIntent("instrumental", draft, [cap()]);
        expect(draft).toEqual(original);
    });
});
