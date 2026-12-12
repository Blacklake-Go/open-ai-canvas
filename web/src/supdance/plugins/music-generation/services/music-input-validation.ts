import type { ModelCapabilities } from "./music-api";

export type MusicInput = {
    mode: "simple" | "custom";
    prompt: string;
    lyrics: string;
    tags: string;
    songLanguage: string;
    title?: string;
};

export type MusicInputIssue = "model_unavailable" | "mode_unsupported" | "input_required" | "input_too_short" | "input_too_long" | "style_too_long" | "shared_prompt_too_long" | "title_too_long" | "language_too_long";

export function musicCodePointLength(value: string): number {
    return Array.from(value).length;
}

// Mirrors the site backend's MiniMax prompt composition, including its language prefix.
export function musicSharedPromptLength(prompt: string, style: string, songLanguage: string): number {
    const language = songLanguage.trim();
    return musicCodePointLength([prompt.trim(), style.trim(), language ? "Song language preference: " + language : ""].filter(Boolean).join("\n"));
}

export function validateMusicInput(cap: ModelCapabilities | undefined, input: MusicInput) {
    const issues: MusicInputIssue[] = [];
    const value = input.mode === "simple" ? input.prompt : input.lyrics;
    const inputLength = musicCodePointLength(value);
    const trimmedInputLength = musicCodePointLength(value.trim());
    const minInputChars = Math.max(1, cap?.minInputChars ?? 1);
    const maxInputChars = (input.mode === "simple" ? cap?.maxPromptChars : cap?.maxLyricsChars) ?? 0;
    const styleLength = cap?.styleSupported ? musicCodePointLength(input.tags) : 0;
    const sharedPromptLength = musicSharedPromptLength(input.mode === "simple" ? input.prompt : "", cap?.styleSupported ? input.tags : "", cap?.styleSupported ? input.songLanguage : "");
    if (!cap?.available || cap.operations?.length) issues.push("model_unavailable");
    if (cap && !cap.modes.includes(input.mode)) issues.push("mode_unsupported");
    if (!trimmedInputLength) issues.push("input_required");
    else if (trimmedInputLength < minInputChars) issues.push("input_too_short");
    if (inputLength > maxInputChars) issues.push("input_too_long");
    if (cap?.styleSupported && styleLength > cap.maxPromptChars) issues.push("style_too_long");
    if (cap?.styleSharesPromptLimit && sharedPromptLength > cap.maxPromptChars) issues.push("shared_prompt_too_long");
    if (cap?.titleSupported && musicCodePointLength(input.title ?? "") > 200) issues.push("title_too_long");
    if (cap?.styleSupported && musicCodePointLength(input.songLanguage) > 80) issues.push("language_too_long");
    return { valid: issues.length === 0, issues, inputLength, trimmedInputLength, minInputChars, maxInputChars, styleLength, sharedPromptLength };
}
