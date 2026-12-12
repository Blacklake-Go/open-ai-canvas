import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { musicModelChoices } from "../src/supdance/plugins/music-generation/components/music-model-picker";
import type { ModelCapabilities } from "../src/supdance/plugins/music-generation/services/music-api";

const cap = (id: string, overrides: Partial<ModelCapabilities> = {}): ModelCapabilities => ({
    id,
    name: id,
    version: "v1",
    modes: ["simple", "custom"],
    minDuration: 0,
    maxDuration: 0,
    formats: ["mp3"],
    maxPromptChars: 500,
    maxLyricsChars: 3000,
    costPerSecondMicrocredits: 0,
    stemSeparation: false,
    available: true,
    ...overrides,
});

describe("capability-driven creation controls", () => {
    test("keeps every ordinary model visible while marking mode incompatibility", () => {
        const choices = musicModelChoices([cap("simple", { modes: ["simple"] }), cap("both"), cap("offline", { available: false }), cap("tool", { operations: ["stems"] })], "custom");
        expect(choices.map(({ cap: item }) => item.id)).toEqual(["simple", "both", "offline"]);
        expect(choices.map(({ compatible }) => compatible)).toEqual([false, true, true]);
        expect(choices[2].cap.available).toBe(false);
    });
    test("instrumental compatibility follows backend flag, not model name", () => {
        const choices = musicModelChoices([cap("ordinary"), cap("instrumental", { instrumentalSupported: true })], "instrumental");
        expect(choices.map(({ compatible }) => compatible)).toEqual([false, true]);
    });
    test("does not manufacture models for an empty catalog", () => {
        expect(musicModelChoices([], "simple")).toEqual([]);
    });
});

describe("workspace integration contracts", () => {
    const island = readFileSync(new URL("../src/supdance/plugins/music-generation/components/music-generation-island.tsx", import.meta.url), "utf8");
    const editor = readFileSync(new URL("../src/supdance/plugins/music-generation/components/lyrics-editor.tsx", import.meta.url), "utf8");
    const overlay = readFileSync(new URL("../src/supdance/plugins/music-generation/components/music-creation-controls.tsx", import.meta.url), "utf8");
    test("framework owns overlay dismissal, not island DOM containment", () => {
        expect(island).not.toContain("islandRef.current?.contains");
        expect(overlay).toContain("getPopupContainer");
        expect(overlay).toContain("AppModal");
    });
    test("expanded editor remains compatible with uncontrolled callers", () => {
        expect(editor).toContain("open ?? internalExpanded");
        expect(editor).toContain("onOpenChange?.(next)");
        expect(island).toContain("validateMusicInput(selectedStandard");
        expect(island).toContain("onOpenChange={setLyricsOpen}");
    });
});
