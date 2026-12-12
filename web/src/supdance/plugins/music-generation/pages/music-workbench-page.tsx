import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { ArrowDownUp, Bot, Check, Disc3, FolderOpen, ListMusic, RefreshCw, Search, SlidersHorizontal } from "lucide-react";
import { App } from "antd";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { AppDrawer } from "@/components/ui/product/app-drawer";
import { IconButton } from "@/components/ui/base/buttons";
import { useAuthEntry } from "@/hooks/use-auth-entry";
import { translate } from "@/i18n";
import { useGlobalAgentStore } from "@/stores/use-global-agent-store";
import { useUserStore } from "@/stores/use-user-store";
import { selectPluginEffectivelyEnabled, usePluginStore } from "@/stores/use-plugin-store";
import { HomepageMusicDiscoverySection } from "@/supdance/music-discovery/components/homepage-music-discovery-section";
import { useDiscoveryLibraryStore } from "@/supdance/music-discovery/stores/use-discovery-library-store";
import { showcaseQueueTrackAsWork } from "@/supdance/music-discovery/adapters/showcase-adapter";
import type { QueueTrack } from "@/supdance/music-discovery/types";
import type { CreationSeed } from "@/supdance/music-discovery/types";
import type { DiscoveryBackfillLocationState } from "@/supdance/music-discovery/utils/discovery-actions";
import { buildBackfillPrompt } from "@/supdance/music-discovery/utils/creation-backfill";
import { readMusicCreationIntent, readMusicCreationTargetModel } from "../services/music-creation-route";
import { planMusicCreationIntent } from "../services/music-creation-intent";
import { MusicSubmissionProgress } from "../components/music-submission-progress";
import { useI18n } from "@/supdance/plugins/i18n";
import { MusicGenerationIsland, type MusicIslandPreload } from "../components/music-generation-island";
import { MusicExpandedPlayer } from "../components/music-expanded-player";
import { useMusicFavorites } from "../components/music-playback-queue";
import { MusicTaskDetails } from "../components/music-task-details";
import { MusicTrackPlayer } from "../components/music-track-player";
import { MusicTrimDialog } from "../components/music-trim-dialog";
import { TrackList } from "../components/track-list";
import { WaveformPlayer, type MusicPlayerQueue } from "../components/waveform-player";
import type { MusicOutput, MusicTask } from "../services/music-api";
import { querySiteMusicTask } from "../services/music-site-api";
import { getMusicAssetHref, saveMusicClip } from "../services/music-assets";
import { resolveStylePreloadFromTask } from "../services/music-island-modes";
import { musicOutputLabel, trackSource, type MusicOperation } from "../services/music-tools";
import { groupMusicHistory } from "../services/workspace-list";
import { selectPlayerWork, useMusicStore } from "../stores/use-music-store";
import { SUPDANCE_MUSIC_PLUGIN_ID } from "../types";
import "../styles/music-workbench.css";
import "../styles/music-track-page.css";
import "../styles/music-island.css";

const musicEnabled = selectPluginEffectivelyEnabled(SUPDANCE_MUSIC_PLUGIN_ID);
const EMPTY_DISCOVERY_TRACKS: QueueTrack[] = [];

export default function MusicWorkbenchPage() {
    const userId = useUserStore((s) => s.user?.id);
    return <MusicStudio key={userId || "guest"} userId={userId} />;
}

function MusicStudio({ userId }: { userId?: string }) {
    const { t, locale } = useI18n();
    const { message: toast } = App.useApp();
    const navigate = useNavigate();
    const location = useLocation();
    const { openAuth } = useAuthEntry();
    const consumedRouteRef = useRef<string | null>(null);
    const [searchParams] = useSearchParams();
    const favorites = useMusicFavorites(userId);
    const [oldestFirst, setOldestFirst] = useState(false);
    const studio = useRef<HTMLDivElement>(null);
    const scrollBodyRef = useRef<HTMLDivElement>(null);
    const preloadSeqRef = useRef(0);
    const [detailOutput, setDetailOutput] = useState<string>();
    const [preload, setPreload] = useState<MusicIslandPreload | null>(null);
    const [draftLoadedSeq, setDraftLoadedSeq] = useState(0);
    const [trim, setTrim] = useState<{ task: MusicTask; output: MusicOutput; opener?: HTMLButtonElement | null } | null>(null);
    const [savedHref, setSavedHref] = useState("");

    const enabled = usePluginStore(musicEnabled);
    const tasks = useMusicStore((s) => s.tasks);
    const historyPage = useMusicStore((s) => s.historyPage);
    const historyTotal = useMusicStore((s) => s.historyTotal);
    const loading = useMusicStore((s) => s.loadingTasks);
    const taskLoadError = useMusicStore((s) => s.taskLoadError);
    const pollError = useMusicStore((s) => s.taskPollErrors.values().next().value);
    const loadTasks = useMusicStore((s) => s.loadTasks);
    const selected = useMusicStore(selectPlayerWork);
    const playingId = useMusicStore((s) => s.playingTaskId);
    const submittedTaskId = useMusicStore((s) => s.latestSubmittedTaskId);
    const [previewWork, setPreviewWork] = useState<{ task: MusicTask; output: MusicOutput }>();
    const [discoveryQueue, setDiscoveryQueue] = useState<QueueTrack[]>([]);
    const discoveryFeedTracks = useDiscoveryLibraryStore((s) => s.feed?.tracks ?? EMPTY_DISCOVERY_TRACKS);
    const discoveryFavoriteIds = useDiscoveryLibraryStore((s) => s.favoriteIds);
    const toggleDiscoveryFavorite = useDiscoveryLibraryStore((s) => s.toggleFavorite);

    const [selectedOutputId, setSelectedOutputId] = useState<string>();
    const [lyricsExpanded, setLyricsExpanded] = useState(false);
    const [libraryOpen, setLibraryOpen] = useState(() => searchParams.get("tab") === "library");
    const [drawerBottomInset, setDrawerBottomInset] = useState(0);
    const [filter, setFilter] = useState("all");
    const [showFilters, setShowFilters] = useState(false);
    const [search, setSearch] = useState("");
    const [detailId, setDetailId] = useState<string | null>(null);

    function scrollToIsland() {
        scrollBodyRef.current?.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }

    function showSubmitted(taskId?: string) {
        if (!taskId) return;
        useMusicStore.getState().setSubmittedTask(taskId);
        setLibraryOpen(false);
        scrollToIsland();
    }

    const openDetails = (task: MusicTask, output?: MusicOutput) => {
        setLyricsExpanded(false);
        setDetailId(task.taskId);
        setDetailOutput(output?.id);
    };

    const preloadToolInIsland = (task?: MusicTask, output?: MusicOutput, operation: MusicOperation = "remix") => {
        setLyricsExpanded(false);
        setDetailId(null);
        setLibraryOpen(false);
        const source = task && output ? trackSource(task, output, musicOutputLabel(output, t)) : undefined;
        preloadSeqRef.current += 1;
        setPreload({
            seq: preloadSeqRef.current,
            kind: "tool",
            operation: source ? operation : "reference",
            source,
            lyrics: task?.lyrics,
            label: task?.title || source?.title,
        });
        scrollToIsland();
    };

    const preloadStyleInIsland = (task: MusicTask) => {
        setLyricsExpanded(false);
        setDetailId(null);
        setLibraryOpen(false);
        const store = useMusicStore.getState();
        const resolved = resolveStylePreloadFromTask(task, store.capabilities);
        if (resolved.modelId) store.setModel(resolved.modelId, userId);
        store.setDraftField("mode", resolved.draftMode, userId);
        store.setDraftField("prompt", resolved.prompt, userId);
        store.setDraftField("lyrics", resolved.lyrics, userId);
        store.setDraftField("title", resolved.title, userId);
        store.setDraftField(resolved.styleField, resolved.styleValue, userId);
        store.setDraftField("songLanguage", resolved.songLanguage, userId);
        store.setDraftField("instrumental", resolved.instrumental, userId);
        preloadSeqRef.current += 1;
        setPreload({
            seq: preloadSeqRef.current,
            kind: "style",
            mode: resolved.targetMode,
            label: task.title || t("music.default_track_title"),
        });
        scrollToIsland();
    };

    /**
     * A row click starts the real audio and opens the lyrics player in one step.
     *
     * The row is already a QueueTrack built from the admin showcase, so the store
     * receives the same id the dock and player read.
     */
    const playDiscoveryTrack = (item: QueueTrack, context?: QueueTrack[]) => {
        const store = useMusicStore.getState();
        const audioUrl = item.audioUrl || "";
        if (!audioUrl) return;
        const work = showcaseQueueTrackAsWork(item, userId || "showcase");
        const output = work.outputs?.[0];
        if (!output) return;
        setSelectedOutputId(output.id);
        setPreviewWork({ task: work, output });
        setDiscoveryQueue(context?.length ? context : discoveryFeedTracks);
        store.setActiveTrack(work);
        store.togglePlayback(item.id, audioUrl, work);
        setLibraryOpen(false);
        setDetailId(null);
        setLyricsExpanded(true);
    };

    const backfillDiscoveryInIsland = (seed: CreationSeed, label: string) => {
        setLyricsExpanded(false);
        setDetailId(null);
        setLibraryOpen(false);
        preloadSeqRef.current += 1;
        setPreload({
            seq: preloadSeqRef.current,
            kind: "discovery",
            seed,
            label,
        });
        scrollToIsland();
    };

    const handoffMvToCreate = (seed: CreationSeed) => {
        void navigate("/create?mode=video", { state: { musicVideoPrompt: buildBackfillPrompt(seed, t) } });
    };

    const openTrim = (task: MusicTask, output: MusicOutput) => {
        useMusicStore.getState().pauseAudio();
        setLyricsExpanded(false);
        setDetailId(null);
        setSavedHref("");
        setTrim({ task, output, opener: studio.current?.querySelector<HTMLButtonElement>(".plugin-music-track-actions > button:focus") });
    };

    useEffect(() => {
        let active = true;
        const store = useMusicStore.getState();
        store.ensureUser(userId);
        if (userId) {
            void store.loadUserDraft(userId).then(async () => {
                if (!active) return;
                await useMusicStore.getState().loadCapabilities();
                if (active) setDraftLoadedSeq((v) => v + 1);
            });
            void store.loadTasks();
        }
        return () => {
            active = false;
        };
    }, [userId]);

    // Both banners and homepage backfill enter the same hydrated music draft.
    // Consume only our fields: unrelated history state and query parameters survive.
    useEffect(() => {
        if (!userId || !draftLoadedSeq || consumedRouteRef.current === location.key) return;
        const intent = readMusicCreationIntent(location.search, location.state);
        const incoming = (location.state as DiscoveryBackfillLocationState | null)?.discoveryBackfill;
        if (!intent && incoming?.mode !== "music") return;
        consumedRouteRef.current = location.key;
        const store = useMusicStore.getState();
        if (intent) {
            const targetModel = readMusicCreationTargetModel(location.state);
            const plan = planMusicCreationIntent(intent, store.draft, store.capabilities, targetModel);
            if (plan.modelId) store.setModel(plan.modelId, userId);
            store.setDraftField("mode", plan.draftMode, userId);
            store.setDraftField("instrumental", plan.instrumental, userId);
            setPreload({ seq: ++preloadSeqRef.current, kind: "style", mode: plan.mode, label: t("music.island_mode_" + plan.mode) });
        } else if (incoming) {
            setPreload({ seq: ++preloadSeqRef.current, kind: "discovery", seed: incoming.seed, label: incoming.title });
        }
        setLibraryOpen(false);
        setLyricsExpanded(false);
        scrollToIsland();
        const params = new URLSearchParams(location.search);
        if (intent) params.delete("intent");
        const state = { ...(location.state || {}) };
        delete state.musicCreationIntent;
        delete state.musicCreationTargetModel;
        if (incoming?.mode === "music") delete state.discoveryBackfill;
        void navigate({ pathname: location.pathname, search: params.toString() ? "?" + params : "", hash: location.hash }, { replace: true, state });
    }, [draftLoadedSeq, location, navigate, t, userId]);

    const days = useMemo(() => groupMusicHistory(tasks, search, filter, oldestFirst, favorites.ids, locale), [tasks, search, filter, oldestFirst, favorites.ids, locale]);
    const works = useMemo(() => tasks.filter((task) => task.status === "completed").flatMap((task) => (task.outputs || []).map((output) => ({ task, output }))), [tasks]);
    const playingOutput = selected?.outputs?.find((item) => item.id === playingId);
    const track =
        (previewWork?.output.id === selectedOutputId ? previewWork : undefined) ??
        works.find(({ output }) => output.id === selectedOutputId) ??
        (selected && playingOutput ? { task: selected, output: playingOutput } : undefined) ??
        works.find(({ output }) => output.audioUrl) ??
        works[0];
    const playable = useMemo(() => works.filter(({ output }) => output.audioUrl), [works]);
    const isShowcase = track?.task.model === "showcase";
    const showcasePlayable = useMemo(() => {
        if (!isShowcase || !track) return [];
        const source = discoveryQueue.length ? discoveryQueue : discoveryFeedTracks;
        const owner = userId || "showcase";
        const items = source
            .filter((item) => item.isPlayable !== false && Boolean(item.audioUrl))
            .map((item) => {
                const work = showcaseQueueTrackAsWork(item, owner);
                return { task: work, output: work.outputs![0] };
            });
        if (!items.some((item) => item.output.id === track.output.id)) {
            items.unshift(track);
        }
        return items;
    }, [discoveryFeedTracks, discoveryQueue, isShowcase, track, userId]);
    const activePlayable = isShowcase ? showcasePlayable : playable;
    const trackIndex = activePlayable.findIndex(({ output }) => output.id === track?.output.id);
    const currentOutputRef = useRef<string | undefined>(undefined);
    currentOutputRef.current = track?.output.id;
    const hasBottomBar = Boolean(track);

    useEffect(() => {
        if (!libraryOpen) {
            setDrawerBottomInset(0);
            return;
        }
        const updateInset = () => {
            const bottomBar = studio.current?.querySelector<HTMLElement>("[data-workspace-bottom-bar]") ?? document.querySelector<HTMLElement>("[data-workspace-bottom-bar]");
            const rect = bottomBar?.getBoundingClientRect();
            setDrawerBottomInset(rect && rect.height > 0 ? Math.max(0, Math.ceil(window.innerHeight - rect.top)) : 0);
        };
        updateInset();
        const rafId = requestAnimationFrame(updateInset);
        window.addEventListener("resize", updateInset);
        window.addEventListener("workspace-bottom-bar-change", updateInset);
        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener("resize", updateInset);
            window.removeEventListener("workspace-bottom-bar-change", updateInset);
        };
    }, [libraryOpen, hasBottomBar]);
    const refreshTrackAudio = async () => {
        if (!track || !userId || track.task.model === "showcase") return;
        const outputId = track.output.id;
        try {
            const updated = await querySiteMusicTask(track.task.taskId, false, { forceRefreshAudio: true });
            if (useUserStore.getState().user?.id !== userId || updated.userId !== userId) return;
            const output = updated.outputs?.find((item) => item.id === outputId);
            if (output && currentOutputRef.current === outputId) {
                setPreviewWork({ task: updated, output });
                setSelectedOutputId(outputId);
            }
            useMusicStore.setState((state) => ({ tasks: state.tasks.map((task) => (task.taskId === updated.taskId ? updated : task)) }));
        } catch {
            if (useUserStore.getState().user?.id === userId) toast.error(t("music.track_load_failed"));
        }
    };

    const handleShowcaseFavorite = async (trackId: string) => {
        if (!userId) {
            openAuth({ view: "login", next: window.location.pathname + window.location.search, preferDialog: true });
            toast.info(t("music.discovery.login_required"));
            return;
        }
        const ok = await toggleDiscoveryFavorite(trackId, true);
        if (!ok && useUserStore.getState().user?.id === userId) toast.error(t("music.discovery.favorite_failed"));
    };

    const activeFavorites = useMemo(
        () =>
            isShowcase
                ? {
                      ids: discoveryFavoriteIds,
                      toggle: (id: string) => {
                          void handleShowcaseFavorite(id);
                      },
                  }
                : favorites,
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [discoveryFavoriteIds, favorites, isShowcase, userId],
    );

    const chooseTrack = (output: MusicOutput) => {
        setSelectedOutputId(output.id);
        const playback = useMusicStore.getState();
        if (playback.playingTaskId !== output.id) playback.pauseAudio();
    };

    const playTrack = (output: MusicOutput, task?: MusicTask) => {
        setSelectedOutputId(output.id);
        if (task) {
            setPreviewWork({ task, output });
            useMusicStore.getState().setActiveTrack(task);
        }
        if (output.audioUrl) useMusicStore.getState().togglePlayback(output.id, output.audioUrl, task);
    };

    const trackQueue: MusicPlayerQueue = {
        items: activePlayable,
        play: ({ task, output }) => playTrack(output, task),
        actions: {
            details: ({ task, output }) => openDetails(task, output),
            trim: ({ task, output }) => openTrim(task, output),
            asset: async ({ task, output }) => {
                void navigate(await getMusicAssetHref(task, output));
            },
            advanced: enabled && userId ? ({ task, output }) => preloadToolInIsland(task, output, "remix") : undefined,
            createStyle: enabled && userId ? ({ task }) => preloadStyleInIsland(task) : undefined,
        },
        previous: trackIndex > 0 ? () => playTrack(activePlayable[trackIndex - 1].output, activePlayable[trackIndex - 1].task) : undefined,
        next: trackIndex >= 0 && trackIndex + 1 < activePlayable.length ? () => playTrack(activePlayable[trackIndex + 1].output, activePlayable[trackIndex + 1].task) : undefined,
    };

    const detail = tasks.find((task) => task.taskId === detailId) ?? (track?.task.taskId === detailId ? track.task : undefined) ?? showcasePlayable.find((item) => item.task.taskId === detailId)?.task;

    return (
        <WorkspacePage fluid scroll={false} className="creation-home plugin-music-generation music-workbench-page">
            <div ref={studio} className="music-studio-shell" translate="no" data-i18n-ignore="true" data-plugin-scope="supdance-music-generation">
                <div ref={scrollBodyRef} className="music-studio-body">
                    {/* Top Floating Music Generation Island Hero */}
                    <section className="music-island-hero" aria-label={t("music.compose_heading")}>
                        <div className="music-island-hero-bar">
                            <h1>{t("music.compose_heading")}</h1>
                            <div className="music-island-hero-actions">
                                {userId && (
                                    <button type="button" className="music-island-works-trigger" aria-expanded={libraryOpen} onClick={() => setLibraryOpen(true)}>
                                        <ListMusic size={15} aria-hidden="true" />
                                        <span>{t("music.my_works")}</span>
                                        {works.length > 0 && <span className="music-island-works-count">{works.length}</span>}
                                    </button>
                                )}
                                {userId && <IconButton icon={Bot} className="size-11" aria-label={translate("shell.palette.agent")} title={translate("shell.palette.agent")} onClick={() => useGlobalAgentStore.getState().openAgent()} />}
                            </div>
                        </div>
                        <MusicGenerationIsland
                            userId={userId}
                            enabled={enabled}
                            preload={preload}
                            draftLoadedSeq={draftLoadedSeq}
                            onDiscoveryApplied={(label) => toast.success(t("music.discovery.backfill_applied", { title: label }))}
                            onSubmitted={showSubmitted}
                        />
                        {userId && submittedTaskId && (
                            <MusicSubmissionProgress
                                key={submittedTaskId}
                                userId={userId}
                                taskId={submittedTaskId}
                                onPlay={(task, output) => playTrack(output, task)}
                                onExpand={(task, output) => {
                                    chooseTrack(output);
                                    setPreviewWork({ task, output });
                                    setLyricsExpanded(true);
                                }}
                                onDismiss={() => useMusicStore.getState().setSubmittedTask(null)}
                            />
                        )}
                    </section>

                    {/* Three-column discovery layout with its details drawer, unchanged.
                        Admin-managed banners and real tracks are merged inside the section. */}
                    <HomepageMusicDiscoverySection
                        inMusicStudio
                        onPlayTrack={playDiscoveryTrack}
                        onBackfill={backfillDiscoveryInIsland}
                        onUseForMv={handoffMvToCreate}
                        onOpenMusicStudio={() => {
                            scrollToIsland();
                            document.getElementById("music-island-prompt")?.focus({ preventScroll: true });
                        }}
                    />
                </div>

                {/* Slide-Over My Music Tracks Drawer (Full Works Stage + Track List + Tools, Preserving Page Layout) */}
                <AppDrawer
                    rootClassName="plugin-music-generation music-workbench-library-drawer"
                    open={libraryOpen}
                    onClose={() => setLibraryOpen(false)}
                    title={t("music.my_works")}
                    size="min(100vw, 980px)"
                    zIndex={300}
                    focusable={{ trap: false }}
                    styles={{
                        root: { bottom: drawerBottomInset },
                        mask: { bottom: 0 },
                        wrapper: { bottom: 0 },
                    }}
                    closable={{ "aria-label": t("common.close") }}
                >
                    <div className="music-drawer-workspace">
                        {track && (
                            <section className="music-stage" aria-label={t("music.track_playing_panel")}>
                                <MusicTrackPlayer
                                    studio
                                    task={track.task}
                                    output={track.output}
                                    refreshing={loading}
                                    trackActions={trackQueue.actions}
                                    onOpenGeneralTools={trackQueue.actions.advanced ? () => preloadToolInIsland() : undefined}
                                    onRefresh={() => void refreshTrackAudio()}
                                    onExpand={() => setLyricsExpanded(true)}
                                />
                            </section>
                        )}

                        <section className="music-library" aria-label={t("music.my_works")}>
                            <div className="music-library-toolbar">
                                <div className="music-library-header">
                                    <h2>{t("music.my_works")}</h2>
                                    <div className="music-header-actions">
                                        <IconButton icon={FolderOpen} className="size-11" aria-label={t("music.assets_heading")} title={t("music.assets_heading")} onClick={() => void navigate("/assets")} />
                                        <IconButton icon={RefreshCw} className="size-11" title={t("music.refresh_works")} aria-label={t("music.refresh_works")} aria-busy={loading} onClick={() => void loadTasks()} disabled={loading} />
                                    </div>
                                </div>
                                <div className="music-tools">
                                    <label className="music-search">
                                        <Search size={16} aria-hidden />
                                        <input type="search" aria-label={t("music.search_works")} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("music.search_works")} />
                                    </label>
                                    <IconButton
                                        icon={SlidersHorizontal}
                                        className="size-11 music-filter-toggle"
                                        aria-expanded={showFilters}
                                        aria-controls={showFilters ? "music-work-filters" : undefined}
                                        data-filtered={filter !== "all"}
                                        title={t("music.workspace_filters")}
                                        aria-label={t("music.workspace_filters")}
                                        onClick={() => setShowFilters((open) => !open)}
                                    />
                                    <IconButton
                                        icon={ArrowDownUp}
                                        className="size-11 music-order-toggle"
                                        aria-pressed={oldestFirst}
                                        title={t(oldestFirst ? "music.order_old" : "music.order_new")}
                                        aria-label={t(oldestFirst ? "music.order_old" : "music.order_new")}
                                        onClick={() => setOldestFirst((oldest) => !oldest)}
                                    />
                                </div>
                                {showFilters && (
                                    <div className="music-filters" id="music-work-filters" role="group" aria-label={t("music.filter_works")}>
                                        {["all", "favorites", "instrumental", "generating", "completed", "failed"].map((status) => (
                                            <button type="button" key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}>
                                                {t("music.filter_" + status)}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            {savedHref && (
                                <div className="music-saved-clip" role="status">
                                    <Check size={16} />
                                    {t("music.clip_saved")}
                                    <IconButton icon={FolderOpen} className="size-11" aria-label={t("music.manage_in_assets")} title={t("music.manage_in_assets")} onClick={() => void navigate(savedHref)} />
                                </div>
                            )}
                            {(taskLoadError || pollError) && (
                                <div role="alert" className="music-island-alert-row">
                                    <span className="min-w-0 wrap-anywhere">{taskLoadError?.message || pollError}</span>
                                    <button type="button" className="min-h-11 rounded-lg border border-border px-3" disabled={loading} onClick={() => void loadTasks(taskLoadError?.page)}>
                                        {t("common.retry")}
                                    </button>
                                </div>
                            )}
                            <div className="music-work-list">
                                {loading && !tasks.length ? (
                                    <p role="status">{t("common.loading")}</p>
                                ) : days.size ? (
                                    [...days].map(([day, list]) => (
                                        <section key={day} className="music-day">
                                            <h3>{day}</h3>
                                            {list.map((task) => (
                                                <TrackList
                                                    key={task.taskId}
                                                    task={task}
                                                    favorites={favorites.ids}
                                                    selectedOutputId={track?.output.id}
                                                    onSelect={chooseTrack}
                                                    onFavorite={(output) => favorites.toggle(output.id)}
                                                    onDetails={(output) => openDetails(task, output)}
                                                    onAdvanced={enabled && userId ? (output) => preloadToolInIsland(task, output, "remix") : undefined}
                                                    onCreateStyle={enabled && userId ? () => preloadStyleInIsland(task) : undefined}
                                                    onTrim={(output) => openTrim(task, output)}
                                                    onAsset={async (output) => {
                                                        void navigate(await getMusicAssetHref(task, output));
                                                    }}
                                                />
                                            ))}
                                        </section>
                                    ))
                                ) : taskLoadError ? null : (
                                    <p className="music-empty">
                                        <Disc3 size={36} aria-hidden />
                                        {t(
                                            search || filter !== "all" ? "music.no_matching_works" : "music.empty_works",
                                            undefined,
                                            search || filter !== "all" ? "No works match this search." : "Your music will appear here. Start with a description or your own lyrics.",
                                        )}
                                    </p>
                                )}
                            </div>
                            {tasks.length < historyTotal && (
                                <button type="button" className="music-load-more min-h-11 rounded-lg border border-border px-4" disabled={loading} onClick={() => void loadTasks(historyPage + 1)}>
                                    {t("music.load_more_works")}
                                </button>
                            )}
                        </section>
                    </div>
                </AppDrawer>

                {track && (
                    <WaveformPlayer
                        taskId={track.output.id}
                        work={track.task}
                        onRefreshAudio={isShowcase ? undefined : refreshTrackAudio}
                        audioUrl={track.output.audioUrl}
                        title={track.task.title}
                        durationSeconds={(track.output.durationMs || 0) / 1000}
                        output={track.output}
                        showPlaybackRate
                        coverKey={track.task.cover?.storageKey}
                        coverUrl={track.task.coverUrl}
                        queue={trackQueue}
                        favorites={activeFavorites}
                        onToggleLyrics={() => setLyricsExpanded(true)}
                    />
                )}
                {track && (
                    <MusicExpandedPlayer task={track.task} output={track.output} onRefreshAudio={isShowcase ? undefined : refreshTrackAudio} open={lyricsExpanded} onClose={() => setLyricsExpanded(false)} queue={trackQueue} favorites={activeFavorites} />
                )}
                <AppDrawer rootClassName="plugin-music-generation" open={Boolean(detail)} onClose={() => setDetailId(null)} title={detail?.title || t("music.default_track_title")} closable={{ "aria-label": t("common.close") }}>
                    {detail && (
                        <MusicTaskDetails
                            task={detail}
                            selectedOutputId={detailOutput}
                            onReuse={() => preloadStyleInIsland(detail)}
                            onTrim={detail.model === "showcase" ? undefined : (output) => openTrim(detail, output)}
                            onAsset={
                                detail.model === "showcase"
                                    ? undefined
                                    : async (output) => {
                                          void navigate(await getMusicAssetHref(detail, output));
                                      }
                            }
                        />
                    )}
                </AppDrawer>
                {trim && (
                    <MusicTrimDialog
                        returnFocusTo={trim.opener ?? studio.current?.querySelector<HTMLButtonElement>('[data-output-id="' + CSS.escape(trim.output.id) + '"] .music-track-actions-trigger')}
                        url={trim.output.audioUrl || ""}
                        storageKey={trim.output.storageKey}
                        title={[trim.task.title || t("music.default_track_title"), musicOutputLabel(trim.output, t)].join(" · ")}
                        onClose={() => setTrim(null)}
                        onPreviewStart={() => useMusicStore.getState().pauseAudio()}
                        onSave={async ({ blob, start, end }) => {
                            const asset = await saveMusicClip(trim.task, trim.output, blob, { start, end });
                            setSavedHref(asset.href);
                        }}
                    />
                )}
            </div>
        </WorkspacePage>
    );
}
