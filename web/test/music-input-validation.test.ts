import { describe, expect, test } from "bun:test";
import { musicCodePointLength, musicSharedPromptLength, validateMusicInput } from "../src/supdance/plugins/music-generation/services/music-input-validation";
import type { ModelCapabilities } from "../src/supdance/plugins/music-generation/services/music-api";

const cap: ModelCapabilities = {
    id: "real-channel-model",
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
const input = { mode: "simple" as const, prompt: "五个音乐字", lyrics: "", tags: "", songLanguage: "" };

describe("music input contract", () => {
    test("minimum counts Unicode code points after trim, not UTF-16 code units", () => {
        expect(musicCodePointLength("🎶中")).toBe(2);
        expect(validateMusicInput(cap, { ...input, prompt: " 🎶🎶🎶🎶 " }).issues).toContain("input_too_short");
        expect(validateMusicInput(cap, { ...input, prompt: " 🎶🎶🎶🎶🎶 " }).valid).toBe(true);
        expect(validateMusicInput(cap, { ...input, prompt: "  \n " }).issues).toContain("input_required");
    });
    test("custom validates lyrics and retains maximum's untrimmed code-point budget", () => {
        expect(validateMusicInput(cap, { ...input, mode: "custom", prompt: "ignored", lyrics: "🎶".repeat(5) }).valid).toBe(true);
        expect(validateMusicInput(cap, { ...input, mode: "custom", lyrics: "🎶".repeat(4) }).issues).toContain("input_too_short");
        expect(validateMusicInput(cap, { ...input, prompt: "🎶".repeat(700) }).valid).toBe(true);
        expect(validateMusicInput(cap, { ...input, prompt: "🎶".repeat(700) + " " }).issues).toContain("input_too_long");
    });
    test("optional minimum defaults to nonempty, without hardcoding a model directory", () => {
        expect(validateMusicInput({ ...cap, minInputChars: undefined }, { ...input, prompt: "🎶" }).valid).toBe(true);
        expect(validateMusicInput(undefined, input).valid).toBe(false);
        expect(validateMusicInput({ ...cap, available: false }, input).issues).toContain("model_unavailable");
        expect(validateMusicInput({ ...cap, modes: ["custom"] }, input).issues).toContain("mode_unsupported");
    });
    test("shared prompt budget mirrors backend style/language separators and excludes custom lyrics", () => {
        const shared = { ...cap, styleSharesPromptLimit: true };
        const expected = Array.from("piano\n民谣\nSong language preference: 中文").length;
        expect(musicSharedPromptLength(" piano ", " 民谣 ", " 中文 ")).toBe(expected);
        expect(validateMusicInput({ ...shared, maxPromptChars: expected }, { ...input, prompt: "piano", tags: "民谣", songLanguage: "中文" }).valid).toBe(true);
        expect(validateMusicInput({ ...shared, maxPromptChars: expected - 1 }, { ...input, prompt: "piano", tags: "民谣", songLanguage: "中文" }).issues).toContain("shared_prompt_too_long");
        expect(validateMusicInput({ ...shared, maxPromptChars: 5 }, { ...input, mode: "custom", lyrics: "🎶".repeat(700), tags: "piano" }).valid).toBe(true);
    });
    test("all submitted text fields respect Unicode maximums", () => {
        expect(validateMusicInput(cap, { ...input, tags: "🎶".repeat(701) }).issues).toContain("style_too_long");
        expect(validateMusicInput({ ...cap, titleSupported: true }, { ...input, title: "🎶".repeat(201) }).issues).toContain("title_too_long");
        expect(validateMusicInput(cap, { ...input, songLanguage: "🎶".repeat(81) }).issues).toContain("language_too_long");
    });
});
