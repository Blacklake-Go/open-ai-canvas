import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/services/api/request";
import type { MusicOutput } from "./music-api";
import { readMusicLyricCues } from "./music-lyric-timeline";

type AlignmentResponse = { status: "unavailable" | "idle" | "queued" | "running" | "succeeded" | "failed" | "cancelled"; reason?: "runtime_unavailable" | "admission_disabled"; cues?: unknown };

function awaitingAlignment(status?: AlignmentResponse["status"]) {
    return status === "queued" || status === "running";
}

export function useMusicLyricAlignment(userId: string, taskId: string, output: MusicOutput, enabled: boolean) {
    const queryClient = useQueryClient();
    const queryKey = ["music-lyric-alignment", userId, taskId, output.outputIndex] as const;
    const path = `/v1/supdance/music/tasks/${encodeURIComponent(taskId)}/outputs/${output.outputIndex}/lyric-alignment`;
    const query = useQuery({
        queryKey,
        enabled: enabled && Boolean(userId && taskId),
        queryFn: async ({ signal }) => {
            const result = await http.get<AlignmentResponse>(path, { signal });
            return { ...result, cues: readMusicLyricCues(result.cues) };
        },
        refetchInterval: (query) => (awaitingAlignment(query.state.data?.status) ? 2500 : false),
        staleTime: 1000,
    });
    const mutation = useMutation({
        mutationFn: async () => {
            await queryClient.cancelQueries({ queryKey });
            return http.post<AlignmentResponse>(path, {});
        },
        onSuccess: (result) => queryClient.setQueryData(queryKey, { ...result, cues: readMusicLyricCues(result.cues) }),
        onError: () => queryClient.invalidateQueries({ queryKey }),
    });
    const status = query.data?.status;
    return {
        cues: query.data?.cues ?? output.lyricsCues,
        aligning: mutation.isPending || awaitingAlignment(status),
        failed: (mutation.isError && status !== "unavailable") || status === "failed" || status === "cancelled",
        unavailableReason: query.data?.reason,
        canAlign: status === "idle" || status === "failed" || status === "cancelled",
        align: mutation.mutate,
    };
}
