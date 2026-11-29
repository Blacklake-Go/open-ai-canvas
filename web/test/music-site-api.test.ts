import { describe, expect, test } from "bun:test";
import { projectSiteMusicTask, projectMusicTask, projectAdminMusicTask } from "@/supdance/plugins/music-generation/services/music-site-api";
import { musicCreationAllowed } from "@/supdance/plugins/music-generation/components/music-form";
import type { GenerationTask } from "@/services/api/task-center";
import { musicLyricTimeline } from "@/supdance/plugins/music-generation/services/music-lyric-timeline";
import { musicTrackHref, parseMusicOutputIndex, resolveCreationMusicTrack } from "@/supdance/plugins/music-generation/services/music-track-route";

function task(overrides: Partial<GenerationTask> = {}): GenerationTask {
    return {
        id: "music-task",
        type: "canvas_audio",
        status: "succeeded",
        prompt: "Piano",
        model: "music::suno-v6",
        attempts: 1,
        createdAt: "2026-11-05T00:00:00Z",
        updatedAt: "2026-11-05T00:00:00Z",
        inputJson: JSON.stringify({ metadata: { music: { title: "Piano", instrumental: true, duration: 30 } } }),
        resultJson: JSON.stringify({ mode: "audio", audios: [{ dataUrl: "/audio.mp3", storageKey: "resource:music-audio", durationMs: 31000 }] }),
        ...overrides,
    };
}

describe("music workbench platform integration", () => {
    test("track routing keeps the archived output identity and rejects malformed indexes", () => {
        expect(musicTrackHref(resolveCreationMusicTrack(["task"], 2)!)).toBe("/toolbox/music/tracks/task/2");
        expect(resolveCreationMusicTrack(["one", "two"], 8, { taskId: "two", outputIndex: 1 })).toEqual({ taskId: "two", outputIndex: 1 });
        expect(resolveCreationMusicTrack(["one", "two"], 1, { taskId: "other", outputIndex: 1 })).toBeUndefined();
        expect(parseMusicOutputIndex("0")).toBe(0);
        for (const value of ["-1", "1.1", "1e3", "00", "9007199254740992"]) expect(parseMusicOutputIndex(value)).toBeUndefined();
    });

    test("lyrics estimate skips section labels and waits for a known duration", () => {
        expect(musicLyricTimeline("[Verse]\nFirst line\n\n[Chorus]\nSecond line", 36)).toEqual([
            { text: "Verse", start: null, section: true },
            { text: "First line", start: 0, section: false },
            { text: "Chorus", start: null, section: true },
            { text: "Second line", start: 18, section: false },
        ]);
        expect(musicLyricTimeline("First line", 0)[0].start).toBeNull();
    });

    test("admin playback uses the existing admin resource route and ordinary playback keeps user authorization", () => {
        const ordinary = projectSiteMusicTask(task());
        const admin = projectAdminMusicTask(task());
        expect(ordinary.outputs?.[0].audioUrl).not.toContain("/admin/");
        expect(admin.outputs?.[0]).toMatchObject({ adminResourceId: "music-audio", audioUrl: "/api/admin/resources/music-audio/file" });
    });
    test("preserves the actual archived MIME type and infers the MP3 file extension", () => {
        const result = projectSiteMusicTask(task({ resultJson: JSON.stringify({ mode: "audio", audios: [{ storageKey: "resource:actual-audio", mimeType: "audio/mpeg", durationMs: 152830, bytes: 4892674 }] }) }));
        expect(result.outputs?.[0]).toMatchObject({ format: "mp3", mimeType: "audio/mpeg", durationMs: 152830, bytes: 4892674 });
    });
    test("recognizes native WAV even when the provider reports a default MP3 format", () => {
        const result = projectSiteMusicTask(task({ resultJson: JSON.stringify({ mode: "audio", audios: [{ storageKey: "resource:actual-wav", format: "mp3", mimeType: "audio/x-wav", durationMs: 2500 }] }) }));
        expect(result.outputs?.[0]).toMatchObject({ format: "wav", mimeType: "audio/x-wav" });
    });
    test("blocks a 1500-credit quote with 194.76 credits available, and blocks unknown balances", () => {
        const quote = { logicalModelId: "", billingMode: "fixed_request", quantity: 1, amountMicrocredits: 1500000000, estimated: false };
        expect(musicCreationAllowed(quote, 194760000)).toBe(false);
        expect(musicCreationAllowed(quote, undefined)).toBe(false);
        expect(musicCreationAllowed(quote, null)).toBe(false);
        expect(musicCreationAllowed(quote, 1500000000)).toBe(true);
        expect(musicCreationAllowed(null, 2000000000)).toBe(false);
    });
    test("keeps every real output grouped with its task and preserves millisecond durations", () => {
        const lyricsCues = [{ text: "A rendered line", startMs: 1950, endMs: 5350 }];
        const result = projectSiteMusicTask(
            task({
                resultJson: JSON.stringify({
                    mode: "audio",
                    audios: [
                        { dataUrl: "/one.mp3", format: "mp3", durationMs: 207600, bytes: 4883001 },
                        { dataUrl: "/two.mp3", format: "mp3", durationMs: 209200, bytes: 4743657, lyricsCues },
                    ],
                }),
            }),
        );
        expect(result.outputs?.map((output) => [output.id, output.durationMs])).toEqual([
            ["music-task:0", 207600],
            ["music-task:1", 209200],
        ]);
        expect(projectMusicTask(result).outputs).toEqual(result.outputs);
        expect(result.outputs?.[0].lyricsCues).toBeUndefined();
        expect(result.outputs?.[1].lyricsCues).toEqual(lyricsCues);
    });
    test("recovers stable audio references, target duration and actual duration separately", () => {
        const result = projectSiteMusicTask(task());
        expect(result.status).toBe("completed");
        expect(result.resultStorageKey).toBe("resource:music-audio");
        expect(result.durationTargetSeconds).toBe(30);
        expect(result.resultDurationMs).toBe(31000);
        expect(result.instrumental).toBe(true);
    });

    test("projects actual billing and does not claim a refund for an unsettled failure", () => {
        const settled = projectSiteMusicTask(task({ billing: { amountMicrocredits: 13100000, reservedMicrocredits: 13100000, chargedMicrocredits: 13100000, refundedMicrocredits: 0, status: "settled" } }));
        expect(settled.microcreditsCost).toBe(13100000);
        const failed = projectSiteMusicTask(task({ status: "failed", resultJson: undefined, billing: { amountMicrocredits: 13100000, reservedMicrocredits: 13100000, refundedMicrocredits: 0, status: "uncertain" } }));
        expect(failed.status).toBe("failed");
        expect(failed.billingStatus).toBe("uncertain");
        expect(failed.resultAudioUrl).toBeUndefined();
    });
});
