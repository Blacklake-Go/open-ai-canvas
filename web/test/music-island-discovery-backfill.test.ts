import { describe, expect, test } from "bun:test";

import type { ModelCapabilities } from "../src/supdance/plugins/music-generation/services/music-api";
import { planDiscoveryBackfill } from "../src/supdance/plugins/music-generation/services/music-discovery-backfill";
import type { MusicDraft } from "../src/supdance/plugins/music-generation/stores/use-music-store";

const capability = (overrides: Partial<ModelCapabilities> = {}): ModelCapabilities => ({
    id: "model",
    name: "Model",
    version: "1",
    modes: ["simple", "custom"],
    minDuration: 30,
    maxDuration: 240,
    formats: ["mp3"],
    maxPromptChars: 1500,
    maxLyricsChars: 3000,
    costPerSecondMicrocredits: 0,
    stemSeparation: false,
    available: true,
    ...overrides,
});

const draft = (overrides: Partial<MusicDraft> = {}): MusicDraft => ({
    model: "model",
    mode: "custom",
    prompt: "Existing prompt",
    tags: "Existing style",
    simpleTags: "",
    lyrics: "Existing lyrics",
    title: "My title",
    songLanguage: "",
    instrumental: false,
    duration: 180,
    format: "mp3",
    vocalGender: "auto",
    tempoBpm: 0,
    keySignature: "",
    synthIdWatermark: false,
    stems: [],
    ...overrides,
});

const seed = { prompt: "Gentle piano", style: "" };

describe("music island discovery backfill", () => {
    test("custom models without style support receive a visible simple prompt", () => {
        const current = draft();
        const result = planDiscoveryBackfill(current, "custom", [capability({ styleSupported: false })], seed, undefined);
        expect(result).toMatchObject({ mode: "simple", field: "prompt", value: "Existing prompt\nGentle piano", changed: true });
        expect(current.tags).toBe("Existing style");
        expect(current.lyrics).toBe("Existing lyrics");
    });

    test("custom style remains the visible target when supported", () => {
        expect(planDiscoveryBackfill(draft(), "custom", [capability({ styleSupported: true })], seed, undefined)).toMatchObject({
            mode: "custom",
            field: "tags",
            value: "Existing style\nGentle piano",
            changed: true,
        });
    });

    test("a different style-capable custom model is usable when no simple model exists", () => {
        const caps = [capability({ modes: ["custom"], styleSupported: false }), capability({ id: "style-model", modes: ["custom"], styleSupported: true })];
        expect(planDiscoveryBackfill(draft(), "custom", caps, seed, undefined)).toMatchObject({ mode: "custom", field: "tags", capability: { id: "style-model" } });
    });

    test("rejects unsupported custom-only models rather than hiding text or overwriting lyrics", () => {
        const current = draft();
        const before = { ...current };
        expect(planDiscoveryBackfill(current, "custom", [capability({ modes: ["custom"], styleSupported: false })], seed, undefined)).toEqual({ error: "no-target" });
        expect(current).toEqual(before);
    });

    test("over-limit append preserves every draft field", () => {
        const current = draft();
        const before = { ...current };
        expect(planDiscoveryBackfill(current, "custom", [capability({ styleSupported: true, maxPromptChars: 20 })], seed, undefined)).toEqual({ error: "limit" });
        expect(current).toEqual(before);
    });

    test("over-limit incoming text is rejected instead of silently truncated", () => {
        expect(planDiscoveryBackfill(draft({ prompt: "" }), "simple", [capability({ maxPromptChars: 5 })], seed, undefined)).toEqual({ error: "limit" });
    });

    test("shared prompt budget includes existing simple style and language", () => {
        const current = draft({ prompt: "", simpleTags: "Cinematic", songLanguage: "English" });
        expect(planDiscoveryBackfill(current, "simple", [capability({ styleSharesPromptLimit: true, maxPromptChars: 30 })], seed, undefined)).toEqual({ error: "limit" });
    });

    test("duplicate content and empty seeds are not reported as newly applied", () => {
        expect(planDiscoveryBackfill(draft({ prompt: seed.prompt }), "simple", [], seed, undefined)).toMatchObject({ changed: false });
        expect(planDiscoveryBackfill(draft(), "simple", [], { prompt: "", style: "" }, undefined)).toMatchObject({ changed: false });
    });

    test("unconfigured mode keeps a visible editable draft and counts Unicode code points", () => {
        expect(planDiscoveryBackfill(draft({ tags: "" }), "custom", [], seed, undefined)).toMatchObject({ mode: "custom", field: "tags", value: seed.prompt });
        expect(planDiscoveryBackfill(draft({ prompt: "" }), "simple", [capability({ maxPromptChars: 2 })], { prompt: "🎵🎹", style: "" }, undefined)).toMatchObject({ value: "🎵🎹", changed: true });
    });
});
