import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowUp, AudioLines, Check, Disc3, FileMusic, Loader2, Mic2, Music2, Plus, Radio, RefreshCw, Scissors, SlidersHorizontal, Sparkles, WandSparkles, X } from "lucide-react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { MusicAdvancedDialog } from "./music-advanced-dialog";
import { MusicControlOverlay, MusicCreationControls, type MusicCreationControl } from "./music-creation-controls";
import { MusicModelPicker } from "./music-model-picker";
import { validateMusicInput } from "../services/music-input-validation";
import { Checkbox } from "@/components/ui/base/checkbox";
import { Select } from "@/components/ui/base/select";
import { AppModal } from "@/components/ui/product/app-modal";
import { useAuthEntry } from "@/hooks/use-auth-entry";
import { useWalletBalance } from "@/hooks/use-wallet-balance";
import type { LogicalModelQuote } from "@/services/api/logical-models";
import { ApiError } from "@/services/api/request";
import { useConfigStore } from "@/stores/use-config-store";
import { useUserStore } from "@/stores/use-user-store";
import { useI18n } from "@/supdance/plugins/i18n";
import { aceternityMotion } from "@/lib/aceternity-motion";
import type { CreationSeed } from "@/supdance/music-discovery/types";
import { planDiscoveryBackfill } from "../services/music-discovery-backfill";
import { generateLyrics, isLyricsAIRuntimeConfigured, type LyricAIRequest } from "../services/lyrics-ai";
import { type ModelCapabilities } from "../services/music-api";
import {
    MUSIC_PRIMARY_MODES,
    MUSIC_TOOL_MODES,
    MUSIC_ISLAND_MODE_CONFIGS,
    allowsCustomStyleInput,
    availableCapabilitiesForIslandMode,
    canUseSkillsForMode,
    islandModeForTask,
    resolveCoverSelectionForMode,
    type MusicIslandMode,
    type MusicIslandStandardMode,
} from "../services/music-island-modes";
import { siteMusicQuote } from "../services/music-site-api";
import { type MusicOperation, type MusicSource } from "../services/music-tools";
import { useMusicStore } from "../stores/use-music-store";
import { appendStyle, sharedMusicPromptLength } from "./composer-patterns";
import { LyricsEditor } from "./lyrics-editor";
import { useMusicCoverOptions } from "./music-cover-controls";
import { MusicSkillsPopover } from "./music-skills-popover";
import { PromptBuilder, SavedPrompts } from "./style-templates";

export type MusicIslandPreload =
    | { seq: number; kind: "style"; mode: MusicIslandStandardMode; label: string }
    | { seq: number; kind: "tool"; operation: MusicOperation; source?: MusicSource; lyrics?: string; label?: string }
    | { seq: number; kind: "template"; stylePrompt: string; label: string }
    | { seq: number; kind: "discovery"; seed: CreationSeed; label: string };

const MODE_ICONS: Record<MusicIslandMode, typeof Sparkles> = {
    simple: Sparkles,
    custom: FileMusic,
    instrumental: Music2,
    remix: Disc3,
    persona: Mic2,
    stems: AudioLines,
    reference: Radio,
    region: Scissors,
};

export function MusicGenerationIsland({
    userId,
    enabled,
    preload,
    draftLoadedSeq = 0,
    onSkillTargetTextChange,
    onDiscoveryApplied,
    onSubmitted,
}: {
    userId?: string;
    enabled: boolean;
    preload?: MusicIslandPreload | null;
    draftLoadedSeq?: number;
    onSkillTargetTextChange?: (targetText: string) => void;
    onDiscoveryApplied?: (label: string) => void;
    onSubmitted?: (taskId?: string) => void;
}) {
    const { t, locale } = useI18n();
    const { openAuth } = useAuthEntry();
    const config = useConfigStore((s) => s.config);
    const creditsEnabled = useUserStore((s) => s.features.creditsEnabled);

    const draft = useMusicStore((s) => s.draft);
    const capabilities = useMusicStore((s) => s.capabilities);
    const loadingCaps = useMusicStore((s) => s.loadingCaps);
    const loadError = useMusicStore((s) => s.loadError);
    const loadCapabilities = useMusicStore((s) => s.loadCapabilities);
    const submittingStandard = useMusicStore((s) => s.submitting);
    const setField = useMusicStore((s) => s.setDraftField);
    const setModel = useMusicStore((s) => s.setModel);
    const submitStandard = useMusicStore((s) => s.submitGeneration);

    const [activeMode, setActiveMode] = useState<MusicIslandStandardMode>(() => {
        if (draft.instrumental) return "instrumental";
        return draft.mode === "custom" ? "custom" : "simple";
    });
    const modeConfig = MUSIC_ISLAND_MODE_CONFIGS[activeMode];
    const reducedMotion = useReducedMotion();

    // Popovers & secondary modals
    const [openPopover, setOpenPopover] = useState<string | null>(null);
    const [lyricsOpen, setLyricsOpen] = useState(false);
    const [styleModal, setStyleModal] = useState<"builder" | "saved" | null>(null);
    const [preloadedLabel, setPreloadedLabel] = useState("");
    const [styleAdded, setStyleAdded] = useState(false);

    // Standard mode quote & cover state
    const [pricing, setPricing] = useState<{ model: string; capability: ModelCapabilities; user: string; quote: LogicalModelQuote } | null>(null);
    const [quoteError, setQuoteError] = useState("");
    const [quoteRevision, setQuoteRevision] = useState(0);
    const [error, setError] = useState("");
    const coverOptions = useMusicCoverOptions(userId || "", Boolean(userId && enabled));
    const [includeCover, setIncludeCover] = useState(false);
    const [coverModelId, setCoverModelId] = useState("");
    const [confirmCover, setConfirmCover] = useState(false);

    // Each visited tool stays mounted independently; closing never discards either draft.
    const [activeTool, setActiveTool] = useState<MusicOperation | null>(null);
    const [toolDrafts, setToolDrafts] = useState<Partial<Record<MusicOperation, { seq?: number; source?: MusicSource; lyrics?: string }>>>({});
    function openTool(operation: MusicOperation, seed?: { seq: number; source?: MusicSource; lyrics?: string }) {
        setOpenPopover(null);
        setToolDrafts((previous) => ({ ...previous, [operation]: seed ?? previous[operation] ?? {} }));
        setActiveTool(operation);
    }

    const islandRef = useRef<HTMLDivElement>(null);
    // The dialog's own close animation runs after AntD restores focus, so resolve the
    // entrance by operation instead of a possibly stale element captured on open.
    // AntD keeps the closed `.ant-modal-wrap` in the DOM while hiding it, so a wrap match
    // alone cannot mean "another dialog is open": only a still-visible one may keep focus.
    function restoreToolFocus(operation: MusicOperation) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active !== document.body) {
            const openDialog = active.closest<HTMLElement>(".ant-modal-wrap");
            if (openDialog && openDialog.offsetParent !== null && getComputedStyle(openDialog).visibility !== "hidden") return;
        }
        const target = islandRef.current?.querySelector<HTMLButtonElement>(`[data-music-tool="${operation}"]`) ?? islandRef.current?.querySelector<HTMLButtonElement>("[data-music-tool]");
        if (target?.isConnected) target.focus({ preventScroll: true });
    }
    const restoreSkillsFocus = () => {
        if (document.activeElement && document.activeElement !== document.body) return;
        islandRef.current?.querySelector<HTMLButtonElement>("[data-music-skills-trigger]:not(:disabled)")?.focus({ preventScroll: true });
    };
    const restoreLyricsFocus = () => {
        if (document.activeElement && document.activeElement !== document.body) return;
        islandRef.current?.querySelector<HTMLButtonElement>('[data-music-control="lyrics"]:not(:disabled), [data-music-control="conditions"]:not(:disabled)')?.focus({ preventScroll: true });
    };
    const liveRef = useRef(true);
    const lastPreloadSeqRef = useRef<number>(0);
    const userSelectedModeRef = useRef(false);
    const lastDraftLoadedSeqRef = useRef<number>(draftLoadedSeq);

    useEffect(() => {
        liveRef.current = true;
        return () => {
            liveRef.current = false;
        };
    }, []);

    useEffect(() => {
        setActiveTool(null);
        setToolDrafts({});
    }, [userId]);

    // Capability resolution per mode (strictly real backend capabilities, zero mocks)
    const availableCaps = useMemo(() => availableCapabilitiesForIslandMode(capabilities, activeMode), [capabilities, activeMode]);
    const selectedStandard = availableCaps.find((c) => c.id === draft.model) ?? availableCaps[0];
    const activeModel = selectedStandard;

    // Sync activeMode once after async loadUserDraft(userId) settles, unless user already picked a mode
    useEffect(() => {
        if (draftLoadedSeq === 0 || draftLoadedSeq === lastDraftLoadedSeqRef.current) return;
        lastDraftLoadedSeqRef.current = draftLoadedSeq;
        if (userSelectedModeRef.current) return;
        const restored = useMusicStore.getState().draft;
        setActiveMode(islandModeForTask(restored));
    }, [draftLoadedSeq]);

    // Keep store draft model synchronized with valid standard model when capabilities load
    useEffect(() => {
        if (!selectedStandard || (userId && !draftLoadedSeq) || (preload?.kind === "style" && preload.seq !== lastPreloadSeqRef.current && preload.mode !== activeMode)) return;
        if (islandModeForTask(useMusicStore.getState().draft) !== activeMode && !userSelectedModeRef.current) return;
        if (draft.model !== selectedStandard.id) {
            setModel(selectedStandard.id, userId);
        }
    }, [activeMode, draft.model, draftLoadedSeq, preload, selectedStandard, setModel, userId]);

    const customStyleAllowed = allowsCustomStyleInput(selectedStandard);

    // Handle external preloads from track actions / style showcase inside /toolbox/music
    useEffect(() => {
        if (!preload || preload.seq === lastPreloadSeqRef.current || loadingCaps || (userId && draftLoadedSeq === 0)) return;
        lastPreloadSeqRef.current = preload.seq;
        userSelectedModeRef.current = true;
        setOpenPopover(null);
        setError("");
        setStyleAdded(false);

        if (preload.kind === "style") {
            setActiveMode(preload.mode);
            setPreloadedLabel(preload.label);
            return;
        }
        if (preload.kind === "tool") {
            openTool(preload.operation, preload);
            return;
        }
        if (preload.kind === "discovery") {
            const current = useMusicStore.getState().draft;
            const result = planDiscoveryBackfill(current, activeMode, capabilities, preload.seed, t);
            if ("error" in result) {
                setPreloadedLabel("");
                setError(t(result.error === "limit" ? "music.pattern_limit" : "music.no_models"));
                return;
            }

            setActiveMode(result.mode);
            setField("mode", result.mode === "custom" ? "custom" : "simple", userId);
            setField("instrumental", result.mode === "instrumental", userId);
            if (result.capability && current.model !== result.capability.id) {
                setModel(result.capability.id, userId);
            }
            if (result.changed) {
                setField(result.field, result.value, userId);
                setStyleAdded(true);
                setPreloadedLabel(preload.label);
                onDiscoveryApplied?.(preload.label);
            }
            window.requestAnimationFrame(() => {
                const focusId = result.field === "tags" ? "music-island-custom-style" : "music-island-prompt";
                document.getElementById(focusId)?.focus({ preventScroll: true });
            });
            return;
        }
        if (preload.kind === "template") {
            let targetMode = activeMode;
            let targetStandard = selectedStandard;
            if (!canUseSkillsForMode(targetMode, selectedStandard)) {
                targetMode = "simple";
                setActiveMode("simple");
                setField("mode", "simple", userId);
                setField("instrumental", false, userId);
                const simpleCandidates = availableCapabilitiesForIslandMode(capabilities, "simple");
                targetStandard = simpleCandidates.find((c) => c.id === useMusicStore.getState().draft.model) ?? simpleCandidates[0];
                if (targetStandard && useMusicStore.getState().draft.model !== targetStandard.id) {
                    setModel(targetStandard.id, userId);
                }
            }
            {
                const field = targetMode === "custom" ? "tags" : "prompt";
                const limit = targetStandard?.maxPromptChars || 1500;
                const current = useMusicStore.getState().draft;
                const normalized = field === "tags" ? preload.stylePrompt.replace(/\s*\n+\s*/g, " · ").trim() : preload.stylePrompt;
                const updated = appendStyle(current[field], normalized, limit);
                if (updated === null || (targetStandard?.styleSharesPromptLimit && sharedMusicPromptLength(field === "prompt" ? updated : "", field === "tags" ? updated : current.simpleTags, current.songLanguage) > targetStandard.maxPromptChars)) {
                    setError(t("music.pattern_limit"));
                    return;
                }
                setField(field, updated, userId);
            }
            setStyleAdded(true);
            setPreloadedLabel(preload.label);
        }
    }, [activeMode, capabilities, draftLoadedSeq, loadingCaps, onDiscoveryApplied, preload, selectedStandard, setField, setModel, t, userId]);

    // Wallet & Quotes
    const wallet = useWalletBalance(userId, creditsEnabled && Boolean(userId));

    // Standard mode live quote
    useEffect(() => {
        if (!userId || !enabled) {
            setPricing(null);
            setQuoteError("");
            return;
        }
        const controller = new AbortController();
        setPricing(null);
        setQuoteError("");
        if (selectedStandard?.available) {
            void siteMusicQuote(selectedStandard.id, 0, controller.signal)
                .then((value) => {
                    if (!controller.signal.aborted) setPricing({ model: selectedStandard.id, capability: selectedStandard, user: userId, quote: value });
                })
                .catch((cause: unknown) => {
                    if (!controller.signal.aborted) setQuoteError(cause instanceof Error ? cause.message : String(cause));
                });
        }
        return () => controller.abort();
    }, [enabled, selectedStandard, userId, quoteRevision]);

    const standardQuote = pricing && pricing.model === selectedStandard?.id && pricing.capability === selectedStandard && pricing.user === userId ? pricing.quote : null;

    // Cover art strictly allowed only in standard modes (allowsCover === true)
    const availableCover = modeConfig.allowsCover && coverOptions.data?.enabled ? coverOptions.data : undefined;
    const coverModel = availableCover?.models.find((item) => item.id === coverModelId) ?? availableCover?.models.find((item) => item.id === availableCover.defaultModel);
    const rawCoverSelection = includeCover && coverModel ? { model: coverModel.id, quotedMicrocredits: coverModel.quoteMicrocredits } : undefined;
    const coverSelection = resolveCoverSelectionForMode(activeMode, rawCoverSelection);

    const activeQuoteMicrocredits = standardQuote?.amountMicrocredits;
    const totalMicrocredits = activeQuoteMicrocredits !== undefined ? activeQuoteMicrocredits + (coverSelection?.quotedMicrocredits ?? 0) : undefined;

    const formatCredits = (microcredits?: number, maximumFractionDigits = 6) => (microcredits === undefined ? "—" : new Intl.NumberFormat(locale, { maximumFractionDigits }).format(microcredits / 1_000_000));

    // Lyrics AI helper (only when text model protocol is genuinely configured)
    const lyricsAIEnabled = isLyricsAIRuntimeConfigured(config);
    const runLyricsAI = (request: LyricAIRequest) => generateLyrics(request, { config });

    // Mode switching
    function handleSelectMode(nextMode: MusicIslandStandardMode) {
        if (nextMode === activeMode) return;
        userSelectedModeRef.current = true;
        setActiveMode(nextMode);
        setOpenPopover(null);
        setError("");
        setStyleAdded(false);
        setPreloadedLabel("");

        const nextConfig = MUSIC_ISLAND_MODE_CONFIGS[nextMode];
        setField("mode", nextConfig.draftMode, userId);
        setField("instrumental", nextConfig.forceInstrumental, userId);
        const candidates = availableCapabilitiesForIslandMode(capabilities, nextMode);
        if (candidates.length > 0 && !candidates.some((c) => c.id === draft.model)) setModel(candidates[0].id, userId);
    }

    // Standard validation
    const styleField = modeConfig.draftMode === "simple" ? "simpleTags" : "tags";
    const styleLength = Array.from(draft[styleField]).length;
    const standardValidation = validateMusicInput(selectedStandard, { mode: modeConfig.draftMode, prompt: draft.prompt, lyrics: draft.lyrics, tags: draft[styleField], songLanguage: draft.songLanguage, title: draft.title });
    const combinedTooLong = standardValidation.issues.includes("shared_prompt_too_long");
    const exceedsLimit = selectedStandard && standardValidation.issues.some((issue) => issue.endsWith("_too_long"));
    // The minimum-length hint shares the counter line: the fixed island height has no room for
    // another row, and a clipped notice is worse than a compact one.
    const needsMoreInput = Boolean(selectedStandard && standardValidation.minInputChars > 1 && standardValidation.trimmedInputLength < standardValidation.minInputChars);
    const minimumHint = needsMoreInput ? t("music.input_min_hint", { min: standardValidation.minInputChars }) : "";
    const standardInputValid = !loadingCaps && standardValidation.valid && (!modeConfig.forceInstrumental || Boolean(selectedStandard?.instrumentalSupported));
    const standardEnough = (!includeCover || Boolean(coverSelection)) && totalMicrocredits !== undefined && (!creditsEnabled || (wallet.availableMicrocredits != null && wallet.availableMicrocredits >= totalMicrocredits));

    const isSubmitting = submittingStandard;
    const canSubmit = Boolean(userId && enabled && activeModel?.available && draft.model === activeModel.id && !isSubmitting && standardInputValid && standardEnough && standardQuote);
    const currentSkillTargetText = activeMode === "custom" && customStyleAllowed ? draft.tags : draft.prompt;
    const canUseSkills = Boolean(canUseSkillsForMode(activeMode, selectedStandard) && !isSubmitting);

    useEffect(() => {
        onSkillTargetTextChange?.(currentSkillTargetText);
    }, [currentSkillTargetText, onSkillTargetTextChange]);

    function applyStyleText(styleText: string, label?: string): boolean {
        if (!canUseSkillsForMode(activeMode, selectedStandard)) return false;
        const field = modeConfig.draftMode === "simple" ? "prompt" : "tags";
        const limit = selectedStandard?.maxPromptChars || 1500;
        const current = useMusicStore.getState().draft;
        const normalized = field === "tags" ? styleText.replace(/\s*\n+\s*/g, " · ").trim() : styleText;
        const updated = appendStyle(current[field], normalized, limit);
        if (updated === null) return false;
        if (selectedStandard?.styleSharesPromptLimit && sharedMusicPromptLength(field === "prompt" ? updated : "", field === "tags" ? updated : current.simpleTags, current.songLanguage) > selectedStandard.maxPromptChars) {
            return false;
        }
        setField(field, updated, userId);
        setStyleAdded(true);
        if (label) setPreloadedLabel(label);
        return true;
    }

    function isCurrentUser() {
        return liveRef.current && Boolean(userId) && useUserStore.getState().user?.id === userId;
    }

    async function submitStandardSong() {
        if (!canSubmit || !isCurrentUser() || !userId || !standardQuote || useMusicStore.getState().draft.model !== selectedStandard?.id) return;
        // Enforce exact mode & instrumental flag in draft before submitting
        setField("mode", modeConfig.draftMode, userId);
        setField("instrumental", modeConfig.forceInstrumental, userId);
        setConfirmCover(false);
        setError("");
        try {
            const result = await submitStandard(userId, standardQuote.amountMicrocredits, coverSelection);
            if (result && isCurrentUser()) onSubmitted?.(result.taskId);
        } catch (cause) {
            if (!isCurrentUser()) return;
            if (cause instanceof ApiError && ["music_quote_changed", "music_cover_quote_changed"].includes(cause.reason || "")) {
                setError(t("music.quote_changed"));
                setQuoteRevision((v) => v + 1);
                if (includeCover) void coverOptions.refetch();
            } else {
                setError(cause instanceof Error ? cause.message : String(cause));
            }
        } finally {
            if (creditsEnabled && isCurrentUser()) await wallet.refresh();
        }
    }

    const coverBreakdown = coverSelection && (
        <dl className="music-cover-quote">
            <dt>{t("music.cover_audio_credits")}</dt>
            <dd>{formatCredits(standardQuote?.amountMicrocredits)}</dd>
            <dt>{t("music.cover_image_credits")}</dt>
            <dd>{formatCredits(coverSelection.quotedMicrocredits)}</dd>
            <dt>{t("music.cover_total_credits")}</dt>
            <dd>
                <strong>{formatCredits(totalMicrocredits)}</strong>
            </dd>
        </dl>
    );

    const showUnconfiguredNotice = Boolean(userId && enabled && !loadingCaps && !loadError && !activeModel);
    const languageNames = new Intl.DisplayNames([locale], { type: "language" });
    const styleSupported = Boolean(selectedStandard?.styleSupported);
    const lyricsSupported = activeMode !== "instrumental" && Boolean(capabilities.some((cap) => cap.available && !cap.operations?.length && cap.lyricsSupported && cap.modes.includes("custom")));
    const coverControlContent = (
        <div className="music-creation-fields">
            <Checkbox checked={includeCover} onChange={(event) => setIncludeCover(event.target.checked)} disabled={isSubmitting || !modeConfig.allowsCover || (!availableCover && !includeCover)}>
                {t("music.cover_include")}
            </Checkbox>
            {includeCover && availableCover && coverModel && (
                <Select<string> ariaLabel={t("music.cover_allowed_models")} options={availableCover.models.map((item) => ({ value: item.id, label: item.name }))} value={coverModel.id} onChange={setCoverModelId} disabled={isSubmitting} />
            )}
            {includeCover && !availableCover && <p role="alert">{t("music.quote_changed")}</p>}
            {coverBreakdown}
        </div>
    );
    const creationControls: MusicCreationControl[] = [
        {
            id: "model",
            label: t("music.creation_model"),
            trigger: (
                <span className="music-creation-model-trigger" title={activeModel?.name}>
                    {activeModel?.name || t("music.select_model")}
                </span>
            ),
            content: (
                <div className="music-creation-fields">
                    <MusicModelPicker
                        capabilities={capabilities}
                        mode={activeMode}
                        value={selectedStandard?.id}
                        disabled={loadingCaps || isSubmitting}
                        onChange={(id) => {
                            setStyleAdded(false);
                            setError("");
                            setModel(id, userId);
                            if (openPopover === "model") setOpenPopover(null);
                        }}
                    />
                </div>
            ),
        },
        {
            id: "style",
            label: t("music.style_field"),
            disabled: !styleSupported,
            active: styleSupported && Boolean(draft[styleField].trim()),
            content: (
                <div className="music-creation-fields">
                    <label>
                        <span>{t("music.style_field")}</span>
                        <textarea
                            rows={4}
                            value={draft[styleField]}
                            disabled={isSubmitting || !styleSupported}
                            onChange={(event) => {
                                setField(styleField, event.target.value, userId);
                                setStyleAdded(false);
                            }}
                            placeholder={t("music.style_hint")}
                        />
                    </label>
                    <div className="music-creation-actions">
                        <button
                            type="button"
                            className="music-island-pill-btn"
                            disabled={!canUseSkills}
                            onClick={() => {
                                setOpenPopover(null);
                                setStyleModal("builder");
                            }}
                        >
                            {t("music.prompt_builder")}
                        </button>
                        {userId && (
                            <button
                                type="button"
                                className="music-island-pill-btn"
                                disabled={!canUseSkills}
                                onClick={() => {
                                    setOpenPopover(null);
                                    setStyleModal("saved");
                                }}
                            >
                                {t("music.saved_styles")}
                            </button>
                        )}
                    </div>
                </div>
            ),
        },
        {
            id: "lyrics",
            label: t("music.adv_lyrics"),
            disabled: !lyricsSupported,
            active: lyricsSupported && Boolean(draft.lyrics.trim()),
            onClick: () => {
                setOpenPopover(null);
                {
                    const lyricModels = availableCapabilitiesForIslandMode(capabilities, "custom").filter((cap) => cap.lyricsSupported);
                    const lyricModel = lyricModels.find((cap) => cap.id === draft.model) ?? lyricModels[0];
                    if (!lyricModel) return;
                    if (activeMode !== "custom") handleSelectMode("custom");
                    if (lyricModel.id !== draft.model) setModel(lyricModel.id, userId);
                }
                setLyricsOpen(true);
            },
        },
        {
            id: "language",
            label: t("music.song_language"),
            disabled: !selectedStandard?.styleSupported,
            active: Boolean(selectedStandard?.styleSupported) && Boolean(draft.songLanguage.trim()),
            content: (
                <div className="music-creation-fields">
                    <Select
                        ariaLabel={t("music.song_language")}
                        value={["zh", "en", "ja", "ko", "fr", "de", "es"].includes(draft.songLanguage) ? draft.songLanguage : undefined}
                        allowClear
                        placeholder={t("music.song_language")}
                        options={["zh", "en", "ja", "ko", "fr", "de", "es"].map((code) => ({ value: code, label: languageNames.of(code) || code }))}
                        disabled={isSubmitting || !selectedStandard?.styleSupported}
                        onChange={(value) => setField("songLanguage", value || "", userId)}
                    />
                    <label>
                        <span>{t("music.creation_language_custom")}</span>
                        <input maxLength={80} value={draft.songLanguage} disabled={isSubmitting || !selectedStandard?.styleSupported} onChange={(event) => setField("songLanguage", event.target.value, userId)} />
                        <small>{t("music.language_preference_hint")}</small>
                    </label>
                </div>
            ),
        },
        {
            id: "cover",
            label: t("music.island_cover_badge"),
            disabled: !modeConfig.allowsCover || (!availableCover && !includeCover),
            active: modeConfig.allowsCover && Boolean(availableCover || includeCover) && includeCover,
            content: coverControlContent,
            inline: (
                <>
                    <Checkbox checked={includeCover} disabled={isSubmitting || !modeConfig.allowsCover || (!availableCover && !includeCover)} onChange={(event) => setIncludeCover(event.target.checked)}>
                        {t("music.island_cover_badge")}
                    </Checkbox>
                    {includeCover && (
                        <MusicControlOverlay title={t("music.cover_allowed_models")} open={openPopover === "cover"} onOpenChange={(next) => setOpenPopover(next ? "cover" : null)} content={coverControlContent}>
                            <button type="button" className="music-island-pill-btn" aria-label={t("music.cover_allowed_models")} aria-haspopup="dialog" aria-expanded={openPopover === "cover"} disabled={isSubmitting}>
                                <SlidersHorizontal size={13} aria-hidden="true" />
                            </button>
                        </MusicControlOverlay>
                    )}
                </>
            ),
        },
        {
            id: "more",
            label: t("music.creation_more"),
            content: (
                <div className="music-creation-fields">
                    {selectedStandard?.titleSupported && (
                        <label>
                            <span>{t("music.song_title")}</span>
                            <input value={draft.title} maxLength={200} disabled={isSubmitting} onChange={(event) => setField("title", event.target.value, userId)} />
                        </label>
                    )}
                    <div className="music-creation-readonly">
                        <span>MP3</span>
                        <span>{t("music.creation_native_duration")}</span>
                    </div>
                    <p>{t("music.native_output_hint")}</p>
                </div>
            ),
        },
    ];

    return (
        <div ref={islandRef} className="music-generation-island-wrap">
            {/* Layered Floating Music Generation Island */}
            <form
                className="music-island-shell"
                data-island-mode={activeMode}
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!canSubmit) return;
                    if (coverSelection) {
                        setConfirmCover(true);
                    } else {
                        void submitStandardSong();
                    }
                }}
            >
                <div className="music-island-inner">
                    {/* Mode switching belongs to the card's own top edge: as a floating strip above
                        the shell it read as a detached control hovering over the card. */}
                    <LayoutGroup id="music-island-mode-capsules">
                        <div className="music-mode-capsules" role="group" aria-label={t("music.island_modes_aria")}>
                            {MUSIC_PRIMARY_MODES.map((mode) => {
                                const Icon = MODE_ICONS[mode];
                                return (
                                    <button key={mode} type="button" className="music-mode-capsule" data-mode={mode} aria-pressed={activeMode === mode} disabled={isSubmitting} onClick={() => handleSelectMode(mode)}>
                                        {activeMode === mode ? <motion.span layoutId="music-mode-indicator" className="music-mode-indicator" aria-hidden transition={reducedMotion ? { duration: 0 } : aceternityMotion.spring.dock} /> : null}
                                        <Icon size={15} aria-hidden="true" />
                                        <span>{t(MUSIC_ISLAND_MODE_CONFIGS[mode].labelKey)}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </LayoutGroup>
                    <div className="music-island-content">
                        {/* Contextual controls stay inside the fixed writing surface; the dock never moves. */}
                        {activeMode === "instrumental" && (
                            <div className="music-island-shelf music-island-shelf-info">
                                <Music2 size={14} aria-hidden="true" />
                                <span>{t("music.island_instrumental_hint")}</span>
                            </div>
                        )}

                        {activeMode === "custom" && customStyleAllowed && (
                            <div className="music-island-shelf music-island-shelf-style">
                                <label htmlFor="music-island-custom-style">{t("music.style_field")}</label>
                                <input
                                    id="music-island-custom-style"
                                    type="text"
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter" && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) event.preventDefault();
                                    }}
                                    value={draft.tags}
                                    disabled={isSubmitting}
                                    aria-invalid={Boolean(selectedStandard && (styleLength > selectedStandard.maxPromptChars || combinedTooLong))}
                                    placeholder={t("music.style_hint")}
                                    onChange={(e) => {
                                        setField("tags", e.target.value, userId);
                                        setStyleAdded(false);
                                    }}
                                />
                                <span className="music-island-counter">
                                    {styleLength} / {selectedStandard?.maxPromptChars ?? 1500}
                                </span>
                            </div>
                        )}

                        {preloadedLabel && (
                            <div className="music-island-preload-banner" role="status">
                                <Check size={14} aria-hidden="true" />
                                <span>{t("music.island_preloaded_notice", { title: preloadedLabel })}</span>
                                <button type="button" aria-label={t("common.close")} onClick={() => setPreloadedLabel("")}>
                                    <X size={13} aria-hidden="true" />
                                </button>
                            </div>
                        )}

                        {/* Inner Recessed Composer Card */}
                        {/* Standard: simple / instrumental */}
                        {(activeMode === "simple" || activeMode === "instrumental") && (
                            <div className="music-island-prompt-area">
                                <textarea
                                    id="music-island-prompt"
                                    rows={3}
                                    value={draft.prompt}
                                    disabled={isSubmitting}
                                    aria-label={t("music.prompt_label")}
                                    aria-invalid={Boolean(selectedStandard && (Array.from(draft.prompt).length > selectedStandard.maxPromptChars || combinedTooLong))}
                                    placeholder={activeMode === "instrumental" ? t("music.island_instrumental_placeholder") : t("music.description_hint")}
                                    onChange={(e) => {
                                        setField("prompt", e.target.value, userId);
                                        setStyleAdded(false);
                                    }}
                                />
                                <div className="music-island-prompt-aside">
                                    <button
                                        type="button"
                                        className="music-island-sparkle-btn"
                                        aria-label={t("music.prompt_builder")}
                                        title={t("music.prompt_builder")}
                                        disabled={!canUseSkills}
                                        onClick={() => {
                                            setOpenPopover(null);
                                            setStyleModal("builder");
                                        }}
                                    >
                                        <WandSparkles size={16} aria-hidden="true" />
                                    </button>
                                    {selectedStandard && (
                                        <span className="music-island-counter" role={needsMoreInput ? "status" : undefined} data-state={needsMoreInput ? "pending" : undefined} title={minimumHint || undefined}>
                                            {minimumHint || `${standardValidation.inputLength} / ${selectedStandard.maxPromptChars}`}
                                        </span>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Standard: custom lyrics */}
                        <div className="music-island-lyrics-wrap" hidden={activeMode !== "custom"}>
                            <LyricsEditor
                                inlineCounter
                                hideInline={activeMode !== "custom"}
                                open={activeMode === "custom" && lyricsOpen}
                                onOpenChange={setLyricsOpen}
                                afterClose={restoreLyricsFocus}
                                value={draft.lyrics}
                                onChange={(value) => setField("lyrics", value, userId)}
                                maxChars={selectedStandard?.maxLyricsChars || 3000}
                                minimumHint={minimumHint}
                                disabled={isSubmitting}
                                instrumental={false}
                                language={draft.songLanguage}
                                onAIAction={lyricsAIEnabled ? runLyricsAI : undefined}
                                settings={
                                    selectedStandard && (selectedStandard.styleSupported || selectedStandard.titleSupported) ? (
                                        <section className="plugin-music-form music-lyrics-workspace-settings">
                                            {selectedStandard.styleSupported && (
                                                <section className="music-composer-panel">
                                                    <div className="music-composer-heading">
                                                        <label htmlFor="music-island-expanded-style">{t("music.style_field")}</label>
                                                        <span>
                                                            {styleLength} / {selectedStandard.maxPromptChars}
                                                        </span>
                                                    </div>
                                                    <textarea
                                                        id="music-island-expanded-style"
                                                        rows={3}
                                                        value={draft.tags}
                                                        disabled={isSubmitting}
                                                        aria-invalid={styleLength > selectedStandard.maxPromptChars || combinedTooLong}
                                                        onChange={(e) => {
                                                            setField("tags", e.target.value, userId);
                                                            setStyleAdded(false);
                                                        }}
                                                        placeholder={t("music.style_hint")}
                                                    />
                                                </section>
                                            )}
                                            <div className="music-composer-options music-lyrics-workspace-preferences">
                                                {selectedStandard.titleSupported && (
                                                    <label>
                                                        {t("music.song_title")}
                                                        <input value={draft.title} maxLength={200} disabled={isSubmitting} onChange={(e) => setField("title", e.target.value, userId)} />
                                                    </label>
                                                )}
                                                {selectedStandard.styleSupported && (
                                                    <label>
                                                        {t("music.song_language")}
                                                        <input maxLength={80} value={draft.songLanguage} disabled={isSubmitting} onChange={(e) => setField("songLanguage", e.target.value, userId)} />
                                                        <small>{t("music.language_preference_hint")}</small>
                                                    </label>
                                                )}
                                            </div>
                                        </section>
                                    ) : undefined
                                }
                            />
                        </div>

                        {/* Honest Status & Error Feedback Area */}
                        {!userId && (
                            <div className="music-island-notice" role="status">
                                <AlertCircle size={15} aria-hidden="true" />
                                <span>{t("music.island_login_required")}</span>
                                <button type="button" className="music-island-notice-action" onClick={() => openAuth({ view: "login", next: window.location.pathname + window.location.search, preferDialog: true })}>
                                    {t("music.island_sign_in")}
                                </button>
                            </div>
                        )}

                        {userId && !enabled && (
                            <div className="music-island-notice" role="status">
                                <AlertCircle size={15} aria-hidden="true" />
                                <span>{t("music.generation_disabled", undefined, "New music generation is disabled. Your tasks and saved works remain available.")}</span>
                            </div>
                        )}

                        {loadError && userId && (
                            <div className="music-island-alert-row" role="alert">
                                <span>{loadError}</span>
                                <button type="button" className="music-island-retry-btn" disabled={loadingCaps} onClick={() => void loadCapabilities()}>
                                    <RefreshCw size={13} aria-hidden="true" />
                                    {t("common.retry")}
                                </button>
                            </div>
                        )}

                        {showUnconfiguredNotice && (
                            <div className="music-island-notice is-unconfigured" role="status" data-testid="music-island-unconfigured" title={t("music.island_unconfigured_hint")}>
                                <AlertCircle size={15} aria-hidden="true" />
                                <div>
                                    <strong>{t("music.island_unconfigured_notice")}</strong>
                                    <span className="sr-only">{t("music.island_unconfigured_hint")}</span>
                                </div>
                            </div>
                        )}

                        {exceedsLimit && !(activeMode === "custom" && standardValidation.issues.includes("input_too_long")) && (
                            <p role="alert" className="music-island-alert">
                                {t("music.limit_hint")}
                            </p>
                        )}

                        {styleAdded && (
                            <p role="status" className="music-island-status-ok">
                                {t("music.pattern_applied")}
                            </p>
                        )}

                        {(error || quoteError || (creditsEnabled && wallet.isError && activeModel?.available)) && (
                            <div role="alert" className="music-island-alert-row">
                                <span>{error || quoteError || (creditsEnabled && wallet.isError ? t("music.wallet_unavailable") : "")}</span>
                                {(quoteError || wallet.isError) && activeModel?.available && (
                                    <button
                                        type="button"
                                        className="music-island-retry-btn"
                                        onClick={() => {
                                            setQuoteRevision((v) => v + 1);
                                            if (creditsEnabled) void wallet.refresh();
                                        }}
                                    >
                                        <RefreshCw size={13} aria-hidden="true" />
                                        {t("music.refresh_quote")}
                                    </button>
                                )}
                            </div>
                        )}

                        {creditsEnabled && totalMicrocredits !== undefined && wallet.availableMicrocredits != null && wallet.availableMicrocredits < totalMicrocredits && (
                            <p role="alert" className="music-island-alert">
                                {t("music.insufficient_balance")}
                            </p>
                        )}
                    </div>
                    {/* Fixed dock, shared visual rhythm with the homepage composer. */}
                    <div className="music-island-toolbar">
                        <div className="music-island-toolbar-left">
                            <button
                                type="button"
                                className="music-island-plus-btn"
                                aria-label={t("music.island_insert_menu")}
                                title={t("music.island_insert_menu")}
                                disabled={isSubmitting || !canUseSkills}
                                onClick={() => {
                                    setOpenPopover(null);
                                    setStyleModal("builder");
                                }}
                            >
                                <Plus size={16} aria-hidden="true" />
                            </button>

                            <span className="music-island-divider" aria-hidden="true" />

                            {modeConfig.allowsSkillsPopover && (
                                <MusicControlOverlay
                                    skills
                                    title={t("music.island_skills")}
                                    open={openPopover === "skills"}
                                    onOpenChange={(next) => setOpenPopover(next ? "skills" : null)}
                                    content={
                                        <MusicSkillsPopover
                                            currentText={currentSkillTargetText}
                                            disabled={!canUseSkills}
                                            onApply={(prompt, label) => applyStyleText(prompt, label)}
                                            onOpenBuilder={() => {
                                                setOpenPopover(null);
                                                setStyleModal("builder");
                                            }}
                                            onOpenSaved={
                                                userId
                                                    ? () => {
                                                          setOpenPopover(null);
                                                          setStyleModal("saved");
                                                      }
                                                    : undefined
                                            }
                                            onClose={() => setOpenPopover(null)}
                                        />
                                    }
                                >
                                    <button
                                        type="button"
                                        data-music-skills-trigger
                                        className="music-island-pill-btn"
                                        title={t("music.island_skills")}
                                        aria-label={t("music.island_skills")}
                                        aria-expanded={openPopover === "skills"}
                                        aria-haspopup="dialog"
                                        disabled={!canUseSkills}
                                    >
                                        <Sparkles size={14} aria-hidden="true" />
                                        <span>{t("music.island_skills")}</span>
                                    </button>
                                </MusicControlOverlay>
                            )}
                            <MusicCreationControls items={creationControls} open={openPopover} onOpenChange={setOpenPopover} disabled={isSubmitting || loadingCaps} />
                        </div>

                        <div className="music-island-toolbar-right">
                            {activeModel && (
                                <div className="music-island-quote-pill">
                                    <span>
                                        {standardQuote || quoteError ? t("music.estimated_credits") : t("music.admin_quote_pending")} <strong>{formatCredits(totalMicrocredits)}</strong>
                                    </span>
                                    {creditsEnabled && wallet.availableMicrocredits != null && (
                                        <span className="music-island-balance-sep">
                                            · {t("music.available_balance")} {formatCredits(wallet.availableMicrocredits, 2)}
                                        </span>
                                    )}
                                </div>
                            )}
                            <button
                                type="submit"
                                className="music-island-submit-btn"
                                disabled={!canSubmit}
                                onClick={(event) => {
                                    if (event.detail > 1) event.preventDefault();
                                }}
                                aria-label={t(isSubmitting ? "music.submitting" : "music.island_submit_aria")}
                                title={t(isSubmitting ? "music.submitting" : "music.create_music")}
                            >
                                {isSubmitting ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <ArrowUp size={18} aria-hidden="true" />}
                            </button>
                        </div>
                    </div>
                </div>
            </form>
            <section className="music-tool-entrances" aria-label={t("music.island_tools_heading")}>
                <div className="music-tool-entrances-heading">
                    <strong>{t("music.island_tools_heading")}</strong>
                    <span>{t("music.island_tools_hint")}</span>
                </div>
                <div className="music-tool-entrances-list">
                    {MUSIC_TOOL_MODES.map((operation) => {
                        const Icon = MODE_ICONS[operation];
                        return (
                            <button
                                key={operation}
                                type="button"
                                className="music-island-pill-btn"
                                data-music-tool={operation}
                                aria-haspopup="dialog"
                                aria-expanded={activeTool === operation}
                                disabled={isSubmitting}
                                onClick={() => {
                                    if (!userId) {
                                        openAuth({ view: "login", next: window.location.pathname + window.location.search, preferDialog: true });
                                        return;
                                    }
                                    openTool(operation);
                                }}
                            >
                                <Icon size={15} aria-hidden="true" />
                                <span>{t(MUSIC_ISLAND_MODE_CONFIGS[operation].labelKey)}</span>
                            </button>
                        );
                    })}
                </div>
            </section>
            {userId &&
                MUSIC_TOOL_MODES.filter((operation) => toolDrafts[operation]).map((operation) => (
                    <MusicAdvancedDialog
                        key={`${userId}:${operation}`}
                        userId={userId}
                        open={activeTool === operation}
                        enabled={enabled}
                        dedicated
                        initialOp={operation}
                        initialSource={toolDrafts[operation]?.source}
                        initialLyrics={toolDrafts[operation]?.lyrics}
                        preloadSeq={toolDrafts[operation]?.seq}
                        afterClose={() => restoreToolFocus(operation)}
                        onClose={() => setActiveTool(null)}
                        onSubmitted={(taskId) => {
                            setActiveTool(null);
                            onSubmitted?.(taskId);
                        }}
                    />
                ))}

            {/* Secondary Modals: PromptBuilder, SavedPrompts, Cover Confirm, Asset Picker, Region Trim */}
            <PromptBuilder open={styleModal === "builder"} afterClose={restoreSkillsFocus} onClose={() => setStyleModal(null)} onApply={(text) => applyStyleText(text)} />
            {userId && <SavedPrompts key={userId} open={styleModal === "saved"} afterClose={restoreSkillsFocus} userId={userId} current={currentSkillTargetText} onClose={() => setStyleModal(null)} onApply={(text) => applyStyleText(text)} />}

            <AppModal
                rootClassName="plugin-music-generation"
                open={confirmCover && Boolean(coverSelection)}
                centered
                title={t("music.cover_include")}
                closable={{ "aria-label": t("common.close") }}
                onCancel={() => setConfirmCover(false)}
                onOk={() => void submitStandardSong()}
                okText={t("music.create_music")}
                okButtonProps={{ disabled: !canSubmit }}
            >
                <p className="mb-3 text-sm text-muted-foreground">{t("music.cover_after_audio")}</p>
                {coverBreakdown}
            </AppModal>
        </div>
    );
}
