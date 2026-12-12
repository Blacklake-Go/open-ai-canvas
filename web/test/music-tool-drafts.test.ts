import { beforeEach, describe, expect, test } from "bun:test";

import { MUSIC_TOOL_DRAFT_TTL_MS, clearAllMusicToolDrafts, clearMusicToolDraft, readMusicToolDraft, sanitizeMusicToolDraft, writeMusicToolDraft } from "../src/supdance/plugins/music-generation/services/music-tool-drafts";

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
        return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => void store.delete(key),
    setItem: (key: string, value: string) => void store.set(key, String(value)),
} as Storage;

const source = { id: "res-1", title: "Session take", durationMs: 42_000, mimeType: "audio/mpeg", size: 2_000_000 };

describe("music tool drafts", () => {
    beforeEach(() => store.clear());

    test("round trips a draft per account and operation", () => {
        expect(writeMusicToolDraft("user-a", "remix", { source, lyrics: "new words", prompt: "brighter", start: "0", end: "10", modelId: "m1" })).toBe(true);
        const restored = readMusicToolDraft("user-a", "remix");
        expect(restored?.lyrics).toBe("new words");
        expect(restored?.source?.id).toBe("res-1");
        expect(restored?.modelId).toBe("m1");
        // Other accounts and operations stay empty.
        expect(readMusicToolDraft("user-b", "remix")).toBeNull();
        expect(readMusicToolDraft("user-a", "stems")).toBeNull();
    });

    test("never persists a rights grant", () => {
        writeMusicToolDraft("user-a", "persona", { source, lyrics: "la", prompt: "", start: "0", end: "5", modelId: "", rights: true } as never);
        const raw = store.get("supdance:music:tool-drafts:user-a") || "";
        expect(raw).not.toContain("rights");
        expect(readMusicToolDraft("user-a", "persona")).not.toHaveProperty("rights");
    });

    test("expires stale drafts and rejects future timestamps", () => {
        const now = Date.now();
        const base = { source, lyrics: "x", prompt: "", start: "0", end: "5", modelId: "" };
        expect(sanitizeMusicToolDraft({ ...base, savedAt: now - MUSIC_TOOL_DRAFT_TTL_MS - 1 }, now)).toBeNull();
        expect(sanitizeMusicToolDraft({ ...base, savedAt: now - MUSIC_TOOL_DRAFT_TTL_MS + 1000 }, now)).not.toBeNull();
        expect(sanitizeMusicToolDraft({ ...base, savedAt: now + 120_000 }, now)).toBeNull();
    });

    test("drops malformed storage instead of trusting it", () => {
        expect(sanitizeMusicToolDraft(null)).toBeNull();
        expect(sanitizeMusicToolDraft("nope")).toBeNull();
        expect(sanitizeMusicToolDraft({ savedAt: Date.now() })).toBeNull();
        expect(sanitizeMusicToolDraft({ savedAt: Date.now(), source: { title: "no id" }, lyrics: "" })).toBeNull();
        store.set("supdance:music:tool-drafts:user-a", "{not json");
        expect(readMusicToolDraft("user-a", "remix")).toBeNull();
        store.set("supdance:music:tool-drafts:user-a", JSON.stringify([1, 2, 3]));
        expect(readMusicToolDraft("user-a", "remix")).toBeNull();
    });

    test("clamps oversized text and non-numeric ranges", () => {
        const draft = sanitizeMusicToolDraft({
            savedAt: Date.now(),
            lyrics: "a".repeat(9000),
            prompt: "b".repeat(4000),
            start: "not-a-number",
            end: "12345678901234567890",
            source: { id: "res-2", title: "t".repeat(900), size: -5, durationMs: Number.POSITIVE_INFINITY },
        });
        expect(draft?.lyrics.length).toBe(5000);
        expect(draft?.prompt.length).toBe(1024);
        expect(draft?.start).toBe("");
        expect(draft?.end).toBe("");
        expect(draft?.source?.title.length).toBe(300);
        expect(draft?.source?.size).toBeUndefined();
        expect(draft?.source?.durationMs).toBeUndefined();
    });

    test("clears one operation without touching the others", () => {
        writeMusicToolDraft("user-a", "remix", { source, lyrics: "a", prompt: "", start: "0", end: "5", modelId: "" });
        writeMusicToolDraft("user-a", "stems", { source, lyrics: "", prompt: "", start: "0", end: "5", modelId: "" });
        expect(clearMusicToolDraft("user-a", "remix")).toBe(true);
        expect(readMusicToolDraft("user-a", "remix")).toBeNull();
        expect(readMusicToolDraft("user-a", "stems")?.source?.id).toBe("res-1");
        expect(clearAllMusicToolDrafts("user-a")).toBe(true);
        expect(readMusicToolDraft("user-a", "stems")).toBeNull();
        expect(store.has("supdance:music:tool-drafts:user-a")).toBe(false);
    });

    test("rejects unknown operations and empty account ids", () => {
        expect(writeMusicToolDraft("", "remix", { source, lyrics: "", prompt: "", start: "", end: "", modelId: "" })).toBe(false);
        expect(writeMusicToolDraft("user-a", "delete-everything" as never, { source, lyrics: "", prompt: "", start: "", end: "", modelId: "" })).toBe(false);
        expect(readMusicToolDraft("user-a", "delete-everything" as never)).toBeNull();
    });
});
