import { create } from "zustand";
import localforage from "localforage";
import { fetchMusicCapabilities, listUserMusicTasks, queryMusicTask, submitMusicTask, type AudioFormat, type ModelCapabilities, type MusicTask, type SubmitMusicTaskPayload } from "../services/music-api";

import { validateMusicInput } from "../services/music-input-validation";

let draftStorageInstance: LocalForage | null = null;

export function resetMusicDraftStorageForTest(): void {
    draftStorageInstance = null;
}

function getDraftStorage(): LocalForage {
    if (!draftStorageInstance) {
        draftStorageInstance = localforage.createInstance({
            name: "supdance_music_drafts",
            storeName: "drafts",
        });
    }
    return draftStorageInstance;
}

export type MusicDraft = {
    model: string;
    mode: "simple" | "custom";
    prompt: string;
    title: string;
    lyrics: string;
    tags: string;
    simpleTags: string;
    songLanguage: string;
    instrumental: boolean;
    duration: number;
    format: AudioFormat;
    vocalGender: string;
    tempoBpm: number;
    keySignature: string;
    synthIdWatermark: boolean;
    stems: string[];
};

const DEFAULT_DRAFT: MusicDraft = {
    model: "",
    mode: "simple",
    prompt: "",
    title: "",
    lyrics: "",
    tags: "",
    simpleTags: "",
    songLanguage: "",
    instrumental: false,
    duration: 180,
    format: "mp3",
    vocalGender: "auto",
    tempoBpm: 120,
    keySignature: "C",
    synthIdWatermark: false,
    stems: [],
};

type MusicState = {
    // Form & Draft
    draft: MusicDraft;
    capabilities: ModelCapabilities[];
    loadingCaps: boolean;
    loadError: string;
    resetUser: () => void;
    userId: string | null;
    ensureUser: (userId?: string | null) => void;
    submitting: boolean;
    latestSubmittedTaskId: string | null;
    setSubmittedTask: (taskId: string | null) => void;

    // Task & History
    tasks: MusicTask[];
    historyPage: number;
    historyTotal: number;
    loadingTasks: boolean;
    taskLoadError: { page: number; message: string } | null;
    taskPollErrors: Map<string, string>;
    activeTaskIds: Set<string>;
    activeTrackId: string | null;
    activeTrack: MusicTask | null;

    // Audio Playback Controller (Single Instance Guard & Zero Autoplay)
    playingTaskId: string | null;
    playingWork: MusicTask | null;
    audioElement: HTMLAudioElement | null;
    isPlaying: boolean;
    buffering: boolean;
    playbackError: string;
    currentTime: number;
    duration: number;
    scrubPreview: { trackId: string; seconds: number } | null;
    seekRevision: number;
    volume: number;
    isMuted: boolean;
    isLoop: boolean;

    // Actions
    setActiveTrack: (task: MusicTask | null) => void;
    setDraftField: <K extends keyof MusicDraft>(field: K, value: MusicDraft[K], userId?: string) => void;
    setModel: (model: string, userId?: string) => void;
    loadUserDraft: (userId: string) => Promise<void>;
    loadCapabilities: () => Promise<void>;
    loadTasks: (page?: number) => Promise<void>;
    submitGeneration: (userId: string, quotedMicrocredits?: number, cover?: SubmitMusicTaskPayload["cover"]) => Promise<{ taskId: string } | null>;
    playAudio: (taskId: string, audioUrl: string, pausedPosition?: number, work?: MusicTask) => void;
    pauseAudio: () => void;
    togglePlayback: (taskId: string, audioUrl: string, work?: MusicTask) => void;
    seekAudio: (seconds: number) => void;
    seekTrack: (trackId: string, audioUrl: string, seconds: number) => void;
    setAudioVolume: (volume: number) => void;
    toggleAudioMute: () => void;
    toggleAudioLoop: () => void;
};

let pollInterval: ReturnType<typeof setInterval> | null = null;
let userScopeSequence = 0;
let capabilitiesRequestSequence = 0;
let historyRequestSequence = 0;
let pendingSubmission: { fingerprint: string; nonce: string } | null = null;
let draftLoad: { sequence: number; promise: Promise<void> } | null = null;
const pollingTasks = new Set<string>();
const activeStatuses = new Set<MusicTask["status"]>(["submitted", "queued", "generating", "transcoding"]);

export function selectPlayerWork(state: MusicState) {
    if (!state.playingTaskId) return state.activeTrack;
    return state.tasks.find((task) => task.outputs?.some((output) => output.id === state.playingTaskId && output.audioUrl)) ?? state.playingWork;
}

export const useMusicStore = create<MusicState>((set, get) => ({
    draft: { ...DEFAULT_DRAFT },
    capabilities: [],
    loadingCaps: false,
    loadError: "",
    userId: null,
    ensureUser: (userId) => {
        const nextUserId = userId || null;
        if (get().userId === nextUserId) return;
        get().resetUser();
        set({ userId: nextUserId });
    },
    latestSubmittedTaskId: null,
    setSubmittedTask: (taskId) => set({ latestSubmittedTaskId: taskId }),
    resetUser: () => {
        pendingSubmission = null;
        draftLoad = null;
        pollingTasks.clear();
        userScopeSequence += 1;
        if (pollInterval) clearInterval(pollInterval);
        pollInterval = null;
        get().pauseAudio();
        const audio = get().audioElement;
        if (audio) {
            audio.ontimeupdate = null;
            audio.onseeked = null;
            audio.onloadedmetadata = null;
            audio.onended = null;
            audio.onerror = null;
            audio.onwaiting = null;
            audio.onplaying = null;
            audio.src = "";
        }
        set({
            userId: null,
            latestSubmittedTaskId: null,
            draft: { ...DEFAULT_DRAFT },
            capabilities: [],
            loadingCaps: false,
            tasks: [],
            historyPage: 0,
            historyTotal: 0,
            activeTaskIds: new Set(),
            activeTrack: null,
            activeTrackId: null,
            playingTaskId: null,
            playingWork: null,
            audioElement: null,
            currentTime: 0,
            duration: 0,
            scrubPreview: null,
            seekRevision: 0,
            buffering: false,
            playbackError: "",
            submitting: false,
            loadingTasks: false,
            taskLoadError: null,
            taskPollErrors: new Map(),
            loadError: "",
        });
    },
    submitting: false,
    tasks: [],
    historyPage: 0,
    historyTotal: 0,
    loadingTasks: false,
    taskLoadError: null,
    taskPollErrors: new Map(),
    activeTaskIds: new Set<string>(),
    activeTrackId: null,
    activeTrack: null,

    playingTaskId: null,
    playingWork: null,
    audioElement: null,
    isPlaying: false,
    buffering: false,
    playbackError: "",
    currentTime: 0,
    duration: 0,
    scrubPreview: null,
    seekRevision: 0,
    volume: 0.8,
    isMuted: false,
    isLoop: false,

    setActiveTrack: (task) => {
        set({
            activeTrack: task,
            activeTrackId: task ? task.taskId || task.id : null,
        });
    },

    setDraftField: (field, value, userId) => {
        if (userId && get().userId !== userId) return;
        set((state) => {
            const updated = { ...state.draft, [field]: value };
            if (userId) {
                void getDraftStorage().setItem(`draft_${userId}`, updated);
            }
            return { draft: updated };
        });
    },

    setModel: (model, userId) => {
        if (userId && get().userId !== userId) return;
        set((state) => {
            const caps = state.capabilities.find((c) => c.id === model);
            const modes = caps?.modes || ["simple", "custom"];
            let mode = state.draft.mode;
            if (!modes.includes(mode)) {
                mode = modes[0];
            }
            const updated: MusicDraft = {
                ...state.draft,
                model,
                mode,
                duration: Math.min(Math.max(state.draft.duration, caps?.minDuration || 30), caps?.maxDuration || 240),
            };
            if (userId) {
                void getDraftStorage().setItem(`draft_${userId}`, updated);
            }
            return { draft: updated };
        });
    },

    loadUserDraft: async (userId: string) => {
        if (!userId) return;
        // The account boundary owns reset; repeated route mounts only hydrate once.
        if (!get().userId) get().ensureUser(userId);
        if (get().userId !== userId) return;
        const sequence = userScopeSequence;
        if (draftLoad?.sequence === sequence) return draftLoad.promise;
        const initialDraft = get().draft;
        const promise = (async () => {
            try {
                const saved = await getDraftStorage().getItem<MusicDraft>(`draft_${userId}`);
                if (saved && sequence === userScopeSequence && get().draft === initialDraft) {
                    const simpleTags = saved.simpleTags ?? (saved.mode === "simple" ? saved.tags : "") ?? "";
                    set({ draft: { ...DEFAULT_DRAFT, ...saved, simpleTags } });
                }
            } catch {
                // Storage is optional; preserve the current in-memory draft.
            }
        })();
        draftLoad = { sequence, promise };
        return promise;
    },

    loadCapabilities: async () => {
        const sequence = userScopeSequence;
        const request = ++capabilitiesRequestSequence;
        // Refreshed authorization must settle before old capabilities can authorize a write.
        set({ capabilities: [], loadingCaps: true, loadError: "" });
        const isCurrent = () => sequence === userScopeSequence && request === capabilitiesRequestSequence;
        try {
            const caps = await fetchMusicCapabilities();
            if (!isCurrent()) return;
            set({ capabilities: caps, loadingCaps: false, loadError: "" });
            const models = caps.filter((item) => !item.operations?.length);
            const model = models.find((item) => item.id === get().draft.model && item.available) || models.find((item) => item.available);
            if (model) get().setModel(model.id);
        } catch (error) {
            if (isCurrent()) set({ capabilities: [], loadingCaps: false, loadError: error instanceof Error ? error.message : String(error) });
        }
    },

    loadTasks: async (page = 1) => {
        const sequence = userScopeSequence;
        const request = ++historyRequestSequence;
        const isCurrent = () => sequence === userScopeSequence && request === historyRequestSequence;
        set({ loadingTasks: true });
        try {
            const res = await listUserMusicTasks(page, 50);
            if (!isCurrent()) return;
            const current = new Map(get().tasks.map((task) => [task.taskId || task.id, task]));
            const history = page > 1 ? new Map(current) : new Map<string, MusicTask>();
            const taskPollErrors = page > 1 ? new Map(get().taskPollErrors) : new Map<string, string>();
            for (const task of res.items) {
                const id = task.taskId || task.id;
                const latest = current.get(id);
                const stale = latest && (Date.parse(latest.updatedAt) > Date.parse(task.updatedAt) || (latest.status === "completed" && activeStatuses.has(task.status)));
                history.set(id, stale ? latest : task);
                taskPollErrors.delete(id);
            }
            const items = [...history.values()];
            const activeIds = new Set(items.filter((task) => activeStatuses.has(task.status)).map((task) => task.taskId || task.id));

            const currentActiveTrack = get().activeTrack;
            // 若当前未选定播放曲目，默认载入最新一条完成作品（或第一条作品）
            let nextActiveTrack = items.find((item) => item.taskId === currentActiveTrack?.taskId) || null;
            if (!nextActiveTrack && items.length > 0) {
                nextActiveTrack = items.find((item) => item.status === "completed" && item.resultAudioUrl) || items[0];
            }

            set({
                tasks: items,
                historyPage: page,
                historyTotal: res.total,
                loadingTasks: false,
                taskLoadError: null,
                taskPollErrors,
                activeTaskIds: activeIds,
                activeTrack: nextActiveTrack,
                activeTrackId: nextActiveTrack ? nextActiveTrack.taskId || nextActiveTrack.id : null,
            });

            // 启动自适应退避轮询
            if (activeIds.size > 0 && !pollInterval) {
                let pollCycles = 0;
                pollInterval = setInterval(() => {
                    if (sequence !== userScopeSequence) return;
                    pollCycles += 1;
                    const currentActive = get().activeTaskIds;
                    if (currentActive.size === 0) {
                        if (pollInterval) {
                            clearInterval(pollInterval);
                            pollInterval = null;
                        }
                        return;
                    }

                    // 自适应轮询间隔：前 5 次 (约 10s) 每次执行，后续每 2 次执行一次，超过 15 次每 3 次执行一次
                    const stride = pollCycles > 15 ? 3 : pollCycles > 5 ? 2 : 1;
                    if (pollCycles % stride !== 0) return;

                    currentActive.forEach(async (tid) => {
                        const key = `${sequence}:${tid}`;
                        if (pollingTasks.has(key)) return;
                        const task = get().tasks.find((item) => (item.taskId || item.id) === tid);
                        if (!task) return;
                        pollingTasks.add(key);
                        const isCurrentTask = () => sequence === userScopeSequence && get().tasks.includes(task);
                        try {
                            const updated = await queryMusicTask(tid);
                            if (!isCurrentTask() || Date.parse(task.updatedAt) > Date.parse(updated.updatedAt)) return;
                            const terminal = !activeStatuses.has(updated.status);
                            set((state) => {
                                const newActive = new Set(state.activeTaskIds);
                                if (terminal) newActive.delete(tid);
                                const errors = new Map(state.taskPollErrors);
                                errors.delete(tid);
                                const updatedTasks = state.tasks.map((item) => ((item.taskId || item.id) === tid ? updated : item));
                                const currentTrackId = state.activeTrackId;
                                const isCur = currentTrackId === tid || (!currentTrackId && updated.status === "completed");
                                return {
                                    tasks: updatedTasks,
                                    activeTaskIds: newActive,
                                    taskPollErrors: errors,
                                    activeTrack: isCur ? updated : state.activeTrack,
                                    activeTrackId: isCur ? updated.taskId || updated.id : state.activeTrackId,
                                };
                            });
                            if (terminal) {
                                if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("wallet:updated"));
                            }
                        } catch (error) {
                            if (isCurrentTask()) set((state) => ({ taskPollErrors: new Map(state.taskPollErrors).set(tid, error instanceof Error ? error.message : String(error)) }));
                        } finally {
                            pollingTasks.delete(key);
                        }
                    });
                }, 2000);
            }
        } catch (error) {
            if (isCurrent()) set({ loadingTasks: false, taskLoadError: { page, message: error instanceof Error ? error.message : String(error) } });
        }
    },

    submitGeneration: async (userId, quotedMicrocredits, cover) => {
        const sequence = userScopeSequence;
        const { draft, submitting } = get();
        if (!userId) throw new Error("Login is required to generate music");
        if (get().userId !== userId) throw new DOMException("The music account has changed", "AbortError");
        if (submitting) return null;
        const cap = get().capabilities.find((item) => item.id === draft.model);
        if (get().loadingCaps || !cap?.available || quotedMicrocredits === undefined) throw new Error("Refresh the model and quote before creating music");
        const validation = validateMusicInput(cap, { ...draft, tags: draft.mode === "simple" ? draft.simpleTags : draft.tags });
        if (!validation.valid) throw new Error(`Invalid music input: ${validation.issues.join(", ")}`);

        set({ submitting: true });
        try {
            const fingerprint = JSON.stringify({ userId, draft, quotedMicrocredits, cover });
            if (pendingSubmission?.fingerprint !== fingerprint) pendingSubmission = { fingerprint, nonce: crypto.randomUUID() };
            const payload: SubmitMusicTaskPayload = {
                quotedMicrocredits,
                cover,
                model: draft.model,
                mode: draft.mode,
                prompt: draft.mode === "simple" ? draft.prompt.trim() : "",
                title: cap.titleSupported ? draft.title.trim() || undefined : undefined,
                lyrics: cap.lyricsSupported && draft.mode === "custom" ? draft.lyrics : undefined,
                tags: cap.styleSupported ? (draft.mode === "simple" ? draft.simpleTags : draft.tags).trim() || undefined : undefined,
                songLanguage: cap.styleSupported ? draft.songLanguage.trim() || undefined : undefined,
                instrumental: cap.instrumentalSupported && draft.instrumental,
                format: "mp3",
                idempotencyNonce: pendingSubmission!.nonce,
            };

            const result = await submitMusicTask(payload);
            if (sequence !== userScopeSequence) return null;
            pendingSubmission = null;
            set({ submitting: false });

            // Refresh tasks list
            void get().loadTasks();
            return result;
        } catch (error) {
            if (sequence !== userScopeSequence) return null;
            set({ submitting: false });
            throw error;
        }
    },

    // Single-Instance Playback Guard (Feature 27): Stops any playing audio before starting new track
    playAudio: (taskId: string, audioUrl: string, pausedPosition?: number, work?: MusicTask) => {
        const { audioElement } = get();

        if (audioElement) {
            audioElement.pause();
            audioElement.onended = null;
            audioElement.onerror = null;
            audioElement.ontimeupdate = null;
            audioElement.onseeked = null;
            audioElement.onloadedmetadata = null;
            audioElement.onwaiting = null;
            audioElement.onplaying = null;
            audioElement.src = "";
        }

        const audio = new Audio(audioUrl);
        const { volume, isMuted, isLoop } = get();
        audio.volume = isMuted ? 0 : volume;
        audio.muted = isMuted;
        audio.loop = isLoop;

        let initialPosition = pausedPosition;
        const readTime = () => {
            if (get().audioElement === audio && !audio.seeking && initialPosition === undefined) set({ currentTime: audio.currentTime });
        };
        audio.ontimeupdate = readTime;
        audio.onseeked = readTime;
        audio.onloadedmetadata = () => {
            if (get().audioElement !== audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
            set({ duration: audio.duration });
            if (initialPosition !== undefined) {
                const target = get().currentTime;
                initialPosition = undefined;
                get().seekAudio(target);
            }
        };
        audio.onended = () => {
            if (!get().isLoop) {
                set({ isPlaying: false, currentTime: audio.currentTime });
            }
        };
        audio.onerror = () => {
            if (get().audioElement === audio) set({ isPlaying: false, buffering: false, playbackError: "music.playback_failed" });
        };
        audio.onwaiting = () => {
            if (get().audioElement === audio) set({ buffering: true });
        };
        audio.onplaying = () => {
            if (get().audioElement === audio) set({ buffering: false, isPlaying: true });
        };

        const matches = (item: MusicTask | null | undefined) => item?.outputs?.some((output) => output.id === taskId);
        const task = (matches(work) ? work : undefined) ?? get().tasks.find(matches) ?? (matches(get().activeTrack) ? get().activeTrack : null);
        set({
            playingTaskId: taskId,
            playingWork: task ?? (get().playingTaskId === taskId ? get().playingWork : null),
            tasks: work && task === work ? get().tasks.map((item) => (item.taskId === work.taskId ? work : item)) : get().tasks,
            audioElement: audio,
            isPlaying: false,
            buffering: pausedPosition === undefined,
            playbackError: "",
            currentTime: pausedPosition ?? 0,
            duration: Number.isFinite(audio.duration) ? audio.duration : 0,
            scrubPreview: null,
            seekRevision: get().seekRevision + 1,
        });
        if (task) get().setActiveTrack(task);
        if (pausedPosition !== undefined) {
            audio.preload = "metadata";
            if (Number.isFinite(audio.duration) && audio.duration > 0) audio.onloadedmetadata(new Event("loadedmetadata"));
            return;
        }
        void audio
            .play()
            .then(() => {
                if (get().audioElement === audio) set({ isPlaying: true, buffering: false });
            })
            .catch(() => {
                if (get().audioElement === audio) set({ isPlaying: false, buffering: false, playbackError: "music.playback_failed" });
            });
    },

    pauseAudio: () => {
        const { audioElement } = get();
        if (audioElement) {
            audioElement.pause();
        }
        set({ isPlaying: false, currentTime: audioElement?.currentTime ?? 0 });
    },

    togglePlayback: (taskId: string, audioUrl: string, work?: MusicTask) => {
        const { playingTaskId, isPlaying, playAudio, pauseAudio, audioElement } = get();
        if (playingTaskId === taskId && work?.outputs?.some((output) => output.id === taskId)) {
            set({ playingWork: work, tasks: get().tasks.map((item) => (item.taskId === work.taskId ? work : item)) });
        }
        // A refresh updates metadata only. The next explicit play adopts its URL at the saved position.
        if (playingTaskId === taskId && isPlaying) {
            pauseAudio();
            return;
        }
        const source = audioElement?.getAttribute?.("src") || audioElement?.src;
        if (playingTaskId === taskId && audioElement && source !== audioUrl) {
            playAudio(taskId, audioUrl, get().currentTime, work);
            get().togglePlayback(taskId, audioUrl, work);
            return;
        }
        if (playingTaskId === taskId) {
            if (isPlaying) {
                pauseAudio();
            } else if (audioElement) {
                void audioElement
                    .play()
                    .then(() => {
                        if (get().audioElement === audioElement) set({ isPlaying: true, playbackError: "" });
                    })
                    .catch(() => {
                        if (get().audioElement === audioElement) set({ isPlaying: false, playbackError: "music.playback_failed" });
                    });
            } else {
                playAudio(taskId, audioUrl, undefined, work);
            }
        } else {
            playAudio(taskId, audioUrl, undefined, work);
        }
    },

    seekAudio: (seconds: number) => {
        if (!Number.isFinite(seconds)) return;
        const { audioElement, duration, seekRevision } = get();
        const target = Math.max(0, duration > 0 ? Math.min(duration, seconds) : seconds);
        if (audioElement) {
            audioElement.currentTime = target;
        }
        set({ currentTime: target, scrubPreview: null, seekRevision: seekRevision + 1 });
    },

    seekTrack: (trackId, audioUrl, seconds) => {
        if (!Number.isFinite(seconds)) return;
        const { audioElement, playingTaskId, playbackError, seekAudio, playAudio } = get();
        if (audioElement && playingTaskId === trackId && !playbackError) seekAudio(seconds);
        else playAudio(trackId, audioUrl, Math.max(0, seconds));
    },

    setAudioVolume: (volume: number) => {
        const { audioElement } = get();
        const clamped = Math.max(0, Math.min(1, volume));
        if (audioElement) {
            audioElement.volume = clamped;
            audioElement.muted = clamped === 0;
        }
        set({ volume: clamped, isMuted: clamped === 0 });
    },

    toggleAudioMute: () => {
        const { audioElement, isMuted, volume } = get();
        const nextMute = !isMuted;
        if (audioElement) {
            audioElement.muted = nextMute;
            if (!nextMute && volume === 0) {
                audioElement.volume = 0.5;
            }
        }
        set({
            isMuted: nextMute,
            volume: !nextMute && volume === 0 ? 0.5 : volume,
        });
    },

    toggleAudioLoop: () => {
        const { audioElement, isLoop } = get();
        const nextLoop = !isLoop;
        if (audioElement) {
            audioElement.loop = nextLoop;
        }
        set({ isLoop: nextLoop });
    },
}));
