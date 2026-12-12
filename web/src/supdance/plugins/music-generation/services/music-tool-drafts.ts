import type { MusicOperation, MusicSource } from "./music-tools";

/**
 * Per-account advanced-tool drafts.
 *
 * Deliberately separate from the standard song draft (localforage `draft_<userId>`):
 * tool drafts reference a concrete source audio that can expire, so they must be
 * re-verified on restore and must never authorize a write on their own.
 *
 * `rights` is intentionally NOT persisted. Legal consent for a specific source must be
 * given again in each editing session; restoring a checkbox would turn a stale draft into
 * a standing authorization.
 */

export const MUSIC_TOOL_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_LYRICS = 5000;
const MAX_PROMPT = 1024;

export type MusicToolDraft = {
    source?: MusicSource;
    lyrics: string;
    prompt: string;
    start: string;
    end: string;
    modelId: string;
    savedAt: number;
};

const storageKey = (userId: string) => "supdance:music:tool-drafts:" + userId;

function text(value: unknown, max: number): string {
    return typeof value === "string" ? value.slice(0, max) : "";
}

function seconds(value: unknown): string {
    if (typeof value !== "string" || value.length > 16) return "";
    return /^\d{0,7}(\.\d{0,3})?$/.test(value) ? value : "";
}

function finite(value: unknown, max: number): number | undefined {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max ? value : undefined;
}

function source(value: unknown): MusicSource | undefined {
    if (!value || typeof value !== "object") return undefined;
    const raw = value as Record<string, unknown>;
    const id = text(raw.id, 128);
    if (!id) return undefined;
    return {
        id,
        title: text(raw.title, 300),
        durationMs: finite(raw.durationMs, 86_400_000),
        mimeType: text(raw.mimeType, 100) || undefined,
        size: finite(raw.size, 100_000_000),
    };
}

/** Reject anything that could not have been produced by this module; never trust stored JSON. */
export function sanitizeMusicToolDraft(value: unknown, now = Date.now()): MusicToolDraft | null {
    if (!value || typeof value !== "object") return null;
    const raw = value as Record<string, unknown>;
    const savedAt = finite(raw.savedAt, Number.MAX_SAFE_INTEGER);
    if (savedAt === undefined || now - savedAt > MUSIC_TOOL_DRAFT_TTL_MS || savedAt > now + 60_000) return null;
    const draft: MusicToolDraft = {
        lyrics: text(raw.lyrics, MAX_LYRICS),
        prompt: text(raw.prompt, MAX_PROMPT),
        start: seconds(raw.start),
        end: seconds(raw.end),
        modelId: text(raw.modelId, 200),
        savedAt,
    };
    const resolved = source(raw.source);
    if (resolved) draft.source = resolved;
    // A draft that carries no recoverable input is not worth restoring.
    return draft.source || draft.lyrics || draft.prompt ? draft : null;
}

function readAll(userId: string): Partial<Record<MusicOperation, MusicToolDraft>> {
    if (!userId || typeof localStorage === "undefined") return {};
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) || "{}");
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
        const out: Partial<Record<MusicOperation, MusicToolDraft>> = {};
        for (const [operation, value] of Object.entries(parsed as Record<string, unknown>)) {
            const draft = sanitizeMusicToolDraft(value);
            if (draft && isOperation(operation)) out[operation] = draft;
        }
        return out;
    } catch {
        return {};
    }
}

const OPERATIONS: readonly MusicOperation[] = ["persona", "reference", "remix", "stems", "region"];

function isOperation(value: string): value is MusicOperation {
    return (OPERATIONS as readonly string[]).includes(value);
}

export function readMusicToolDraft(userId: string, operation: MusicOperation): MusicToolDraft | null {
    if (!isOperation(operation)) return null;
    return readAll(userId)[operation] ?? null;
}

export function writeMusicToolDraft(userId: string, operation: MusicOperation, draft: Omit<MusicToolDraft, "savedAt">): boolean {
    if (!userId || !isOperation(operation) || typeof localStorage === "undefined") return false;
    // Pick fields explicitly: a caller passing extra keys (notably `rights`) must not
    // leak them into storage, where they would look like a persisted authorization.
    const record: MusicToolDraft = {
        lyrics: text(draft.lyrics, MAX_LYRICS),
        prompt: text(draft.prompt, MAX_PROMPT),
        start: seconds(draft.start),
        end: seconds(draft.end),
        modelId: text(draft.modelId, 200),
        savedAt: Date.now(),
    };
    const resolved = source(draft.source);
    if (resolved) record.source = resolved;
    const next = { ...readAll(userId), [operation]: record };
    try {
        localStorage.setItem(storageKey(userId), JSON.stringify(next));
        return true;
    } catch {
        return false;
    }
}

export function clearMusicToolDraft(userId: string, operation: MusicOperation): boolean {
    if (!userId || !isOperation(operation) || typeof localStorage === "undefined") return false;
    const all = readAll(userId);
    delete all[operation];
    try {
        if (Object.keys(all).length) localStorage.setItem(storageKey(userId), JSON.stringify(all));
        else localStorage.removeItem(storageKey(userId));
        return true;
    } catch {
        return false;
    }
}

export function clearAllMusicToolDrafts(userId: string): boolean {
    if (!userId || typeof localStorage === "undefined") return false;
    try {
        localStorage.removeItem(storageKey(userId));
        return true;
    } catch {
        return false;
    }
}
