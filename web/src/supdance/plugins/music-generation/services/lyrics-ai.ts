import { parseBackendGenerationResult, submitBackendGenerationTask } from "@/services/api/generation-task";
import { cancelGenerationTask, waitForGenerationTask } from "@/services/api/task-center";
import { buildLyricPrompt, type LyricAIActionId } from "../components/lyrics-tools";
import { modelCapabilityConfigFor } from "@/lib/model-capabilities";
import { resolveGenerationWorkflowExecution } from "@/lib/generation-workflow-execution";
import { selectableModelsByCapability, logicalModelIDForConfig, resolveModelRequestConfig, type AiConfig } from "@/stores/use-config-store";

function hasCandidateTextRuntime(config: AiConfig, model: string): AiConfig | null {
    const candidateConfig: AiConfig = { ...config, model, textModel: model };
    if (!modelCapabilityConfigFor(candidateConfig, model).text) return null;
    try {
        if (logicalModelIDForConfig(candidateConfig)) return candidateConfig;
        const requestConfig = resolveModelRequestConfig(candidateConfig, model);
        return requestConfig.channelId || requestConfig.interfaceType ? candidateConfig : null;
    } catch {
        return null;
    }
}

/**
 * 解析用于 AI 歌词生成的文本模型配置（镜像后端 assertBackendRuntimeConfigured）。
 * 即便全局 config.model 当前指向生图/视频模型，也应优先回落到 config.textModel 或站点/渠道可用的文本模型；
 * 仅当没有任何可用的文本协议或工作流时返回 null，此时 UI 降级为本地起手稿。
 */
export function resolveLyricsTextConfig(config: AiConfig): AiConfig | null {
    try {
        if (resolveGenerationWorkflowExecution(config, "text")) return config;
    } catch {
        // Ignore workflow check errors and fall back to channel text models.
    }
    const textModels = selectableModelsByCapability(config, "text");
    if (!textModels.length) return null;
    const textSet = new Set(textModels);
    const ordered = [...new Set([config.model, config.textModel, ...textModels].filter((item): item is string => Boolean(item) && textSet.has(item)))];
    for (const candidate of ordered) {
        const resolved = hasCandidateTextRuntime(config, candidate);
        if (resolved) return resolved;
    }
    return null;
}

export function isLyricsAIRuntimeConfigured(config: AiConfig): boolean {
    return Boolean(resolveLyricsTextConfig(config));
}

export type LyricAIRequest = {
    action: LyricAIActionId;
    topic?: string;
    lyrics: string;
    selection: string;
    language?: string;
    fallbackLanguage?: string;
    signal: AbortSignal;
};

export type LyricAIJob = {
    result: Promise<string>;
    cancel: () => Promise<void>;
};

export class EmptyLyricsResultError extends Error {}

export function generateLyrics(request: LyricAIRequest, options: { config: AiConfig }): LyricAIJob {
    const { config } = options;
    const { signal } = request;
    const textConfig = resolveLyricsTextConfig(config);
    if (!textConfig) throw new Error("No lyrics text model is configured");
    const prompt = buildLyricPrompt({
        action: request.action,
        topic: request.topic,
        lyrics: request.lyrics,
        selection: request.selection,
        language: request.language,
        fallbackLanguage: request.fallbackLanguage,
    });
    const submitted = submitBackendGenerationTask({
        mode: "text",
        prompt,
        config: textConfig,
        streamText: true,
        signal,
        metadata: { source: "music-lyrics-ai", operation: request.action },
    });
    return {
        // 歌词编辑器只消费最终结果。直接读取已落库的结果，不依赖 SSE 终态事件。
        result: submitted.then(async (task) => {
            const completed = await waitForGenerationTask(task.id, { initialTask: task, signal });
            const text = parseBackendGenerationResult(completed).text?.trim();
            if (!text) throw new EmptyLyricsResultError();
            return text;
        }),
        cancel: async () => {
            const task = await submitted;
            await cancelGenerationTask(task.id);
        },
    };
}
