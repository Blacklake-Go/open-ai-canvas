import { parseBackendGenerationResult } from "@/services/api/generation-task";
import type { GenerationTask } from "@/services/api/task-center";
import { getResourceAccess, resolveResourceAccessURL, resolveResourceUrl } from "@/services/api/resources";
import { http, apiBaseURL } from "@/services/api/request";
import type { LogicalModelQuote } from "@/services/api/logical-models";
import type { MusicTask } from "./music-api";
import type { MusicOperation } from "./music-tools";
import type { MusicOutput } from "./music-api";
import { downloadBrowserMedia } from "@/services/browser-download";
import { startBrowserDownload } from "@/services/browser-download";
import { adminResourceFileUrl } from "@/services/api/admin-storage";
import { resourceIdFromStorageKey } from "@/services/api/resources";
import { readMusicLyricCues } from "./music-lyric-timeline";

export type MusicDownloadSource = Pick<MusicOutput, "audioUrl" | "storageKey" | "adminResourceId" | "durationMs" | "format" | "mimeType">;

function archivedMusicFormat(output: MusicDownloadSource): MusicOutput["format"] {
    const mime = output.mimeType?.split(";")[0].trim().toLowerCase();
    if (mime === "audio/mpeg") return "mp3";
    if (mime === "audio/wav" || mime === "audio/x-wav" || mime === "audio/wave") return "wav";
    return output.format;
}

export async function downloadMusicOutput(output: MusicDownloadSource, title: string) {
    const format = archivedMusicFormat(output);
    if (output.adminResourceId) {
        startBrowserDownload(adminResourceFileUrl(output.adminResourceId, true), title + (format ? "." + format : ""));
        return;
    }
    return downloadBrowserMedia({ storageKey: output.storageKey, url: output.audioUrl, fileName: title + (format ? "." + format : "") });
}

export async function downloadMusicWav(output: MusicDownloadSource, title: string, signal: AbortSignal) {
    const { exportMusicWav } = await import("./music-wav-export");
    await exportMusicWav(output, title, signal);
}

export async function siteMusicQuote(model: string, _duration = 0, signal?: AbortSignal, operation?: MusicOperation) {
    return http.post<LogicalModelQuote>("/v1/supdance/music/quote", { model, operation }, { signal });
}

type MusicHostTask = GenerationTask & Pick<MusicTask, "cover">;

export function projectSiteMusicTask(task: MusicHostTask): MusicTask {
    const input = task.inputJson ? JSON.parse(task.inputJson) : {};
    const music = input.metadata?.music || {};
    const result = task.resultJson ? parseBackendGenerationResult(task) : undefined;
    const audio = result?.audio || result?.audios?.[0];
    const outputs = (result?.audios || (result?.audio ? [result.audio] : [])).map((item, index) => ({
        id: `${task.id}:${index}`,
        outputIndex: index,
        stemName: "stemName" in item && typeof item.stemName === "string" ? item.stemName : undefined,
        audioUrl: resolveResourceUrl(item.storageKey, item.dataUrl),
        storageKey: item.storageKey,
        durationMs: item.durationMs,
        bytes: item.bytes,
        mimeType: item.mimeType,
        format: archivedMusicFormat({ format: item.format as MusicOutput["format"], mimeType: item.mimeType }),
        lyricsCues: "lyricsCues" in item ? readMusicLyricCues(item.lyricsCues) : undefined,
    }));
    return {
        coverSupported: true,
        cover: task.cover,
        outputs,
        upstreamTaskId: task.providerRequestId,
        mediaStage: task.mediaStage,
        canRecoverMedia: task.canRecoverMedia,
        id: task.id,
        taskId: task.id,
        userId: task.userId || "",
        model: task.model || "",
        mode: music.mode || (music.lyrics ? "custom" : "simple"),
        prompt: task.prompt,
        title: music.title?.trim() || task.prompt.trim().split(/\r?\n/, 1)[0].slice(0, 48),
        lyrics: music.lyrics,
        tags: music.style,
        songLanguage: music.songLanguage,
        instrumental: music.instrumental === true,
        durationTargetSeconds: Number(music.duration) || 0,
        format: outputs[0]?.format,
        resultAudioUrl: audio ? resolveResourceUrl(audio.storageKey, audio.dataUrl) : undefined,
        resultStorageKey: audio?.storageKey,
        resultDurationMs: audio?.durationMs,
        status: task.status === "succeeded" ? "completed" : task.status === "running" ? "generating" : task.status,
        stage: task.stage || "",
        microcreditsCost: task.billing?.chargedMicrocredits,
        billingStatus: task.billing?.status || (music.billingOrigin === "legacy-admin-test" ? "legacy_admin_test" : undefined),
        refundedMicrocredits: task.billing?.refundedMicrocredits,
        errorMessage: task.error,
        createdAt: task.createdAt,
        updatedAt: task.updatedAt,
    };
}

export function projectMusicTask(task: GenerationTask | MusicTask): MusicTask {
    if ("type" in task) return projectSiteMusicTask(task);
    const legacy = { ...task };
    if (!legacy.outputs?.length && legacy.resultAudioUrl && legacy.status === "completed") {
        legacy.outputs = [
            {
                id: `${legacy.taskId}:0`,
                outputIndex: 0,
                durationMs: legacy.resultDurationMs,
                format: legacy.format,
                audioUrl: `${apiBaseURL}/v1/supdance/music/tasks/${encodeURIComponent(legacy.taskId)}/download?format=${encodeURIComponent(legacy.format || "mp3")}`,
            },
        ];
    }
    return legacy;
}

export function projectAdminMusicTask(task: GenerationTask | MusicTask): MusicTask {
    const projected = projectMusicTask(task);
    projected.outputs = (projected.outputs || []).map((output) => {
        const id = resourceIdFromStorageKey(output.storageKey);
        return id ? { ...output, adminResourceId: id, audioUrl: adminResourceFileUrl(id) } : { ...output };
    });
    projected.resultAudioUrl = projected.outputs?.[0]?.audioUrl;
    return projected;
}

type MusicReadOptions = { signal?: AbortSignal; forceRefreshAudio?: boolean };

async function accessibleMusicTask(task: GenerationTask | MusicTask, options: MusicReadOptions = {}) {
    const projected = projectMusicTask(task);
    await Promise.all(
        (projected.outputs || []).map(async (output) => {
            if (!output.storageKey) return;
            try {
                const access = await getResourceAccess(output.storageKey, "display", "original", "", { forceRefresh: options.forceRefreshAudio });
                output.audioUrl = resolveResourceAccessURL(access.url);
            } catch {
                output.audioUrl = undefined;
                projected.errorMessage = "Audio resource is unavailable";
                console.warn("Music resource access unavailable", task.id);
            }
        }),
    );
    options.signal?.throwIfAborted();
    projected.resultAudioUrl = projected.outputs?.[0]?.audioUrl;
    return projected;
}

export async function querySiteMusicTask(taskId: string, admin = false, options: MusicReadOptions = {}) {
    const task = await http.get<GenerationTask | MusicTask>(`/v1/supdance/music/tasks/${encodeURIComponent(taskId)}`, { signal: options.signal });
    return admin ? projectAdminMusicTask(task) : accessibleMusicTask(task, options);
}

export async function listSiteMusicTasks(page: number, pageSize: number) {
    const response = await http.get<{ items: GenerationTask[]; legacyItems?: MusicTask[]; total: number }>("/v1/supdance/music/tasks", { params: { page, pageSize } });
    const items = await Promise.all([...response.items, ...(response.legacyItems || [])].map((task) => accessibleMusicTask(task)));
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return { items, total: response.total, page, pageSize };
}
