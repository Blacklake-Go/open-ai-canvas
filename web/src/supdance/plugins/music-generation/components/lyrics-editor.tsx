import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, ChevronDown, ListMusic, Maximize2, Trash2, WandSparkles } from "lucide-react";
import { Button } from "antd";
import { Select } from "@/components/ui/base/select";
import { AppModal } from "@/components/ui/product/app-modal";
import { ApiError } from "@/services/api/request";
import { isGenerationTaskTerminalError } from "@/services/api/task-center";
import { useI18n } from "@/supdance/plugins/i18n";
import { insertLyricSection, lyricSections, songOutline } from "./composer-patterns";
import { applyLyricAIResult, insertLyricSkeleton, lyricAIActions, lyricTopics, songSkeletons, validateLyricStructure, buildTopicStarter, type LyricAIActionId } from "./lyrics-tools";
import { EmptyLyricsResultError, type LyricAIJob, type LyricAIRequest } from "../services/lyrics-ai";
import "../styles/music-composer.css";

export type LyricsIslandProps = {
    value: string;
    onChange: (lyrics: string) => void;
    maxChars: number;
    disabled?: boolean;
    /** 是否显示图 2 的居中大标题与副标题（工作台内嵌时也可显示）。 */
    showHeading?: boolean;
    /** 纯伴奏开启时提示歌词不会用于生成。 */
    instrumental?: boolean;
    /** 演唱语言，透传给 AI service。 */
    language?: string;
    /** 传入即启用 AI 动作条；返回生成的文本，由组件决定插入/替换位置。 */
    onAIAction?: (request: LyricAIRequest) => LyricAIJob;
    /** 图 2 Continue 的语义回调：不传时按钮不渲染（工作台由底部 Create 负责提交）。 */
    onContinue?: () => void;
    inlineCounter?: boolean;
    minimumHint?: string;
    headerAction?: ReactNode;
    className?: string;
};

/**
 * 图 2 歌词输入岛：居中衬线标题 + 半透明玻璃卡片 + 话题 pill + 段落标签 +
 * 整曲骨架 + AI 动作条 + 结构校验 + 橙粉渐变 Continue。
 * 工作台 lyrics 模式与 /create 创作岛弹窗共用同一个实现，避免两套歌词交互。
 */
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const guideSteps = ["start", "lyrics", "style"] as const;

function useLyricsAI({ value, onChange, maxChars, disabled, instrumental, language, onAIAction }: LyricsIslandProps) {
    const { t, locale } = useI18n();
    const latestDraft = useRef({ value, onChange, maxChars });
    useLayoutEffect(() => {
        latestDraft.current = { value, onChange, maxChars };
    }, [value, onChange, maxChars]);
    const current = useRef<{ job: LyricAIJob; controller: AbortController; pending: boolean; cancelling: boolean } | null>(null);
    const [running, setRunning] = useState<LyricAIActionId | null>(null);
    const [cancelling, setCancelling] = useState(false);
    const [feedback, setFeedback] = useState<{ key: string; error?: boolean } | null>(null);
    const [cancelWarning, setCancelWarning] = useState("");
    useEffect(() => () => current.current?.controller.abort(), []);

    async function run(action: LyricAIActionId, topic: string, start: number, end: number) {
        if (!onAIAction || disabled || instrumental || current.current?.pending) return;
        const submittedLyrics = latestDraft.current.value;
        const needsSelection = action === "rewrite" || action === "rhyme";
        const selection = needsSelection ? submittedLyrics.slice(start, end) : "";
        if (needsSelection && !selection.trim()) {
            setFeedback({ key: "music.lyric_ai_need_selection", error: true });
            return;
        }
        current.current?.controller.abort();
        setRunning(action);
        setCancelling(false);
        setFeedback(null);
        setCancelWarning("");
        const controller = new AbortController();
        try {
            const fallbackLanguage = locale === "zh-TW" ? "Traditional Chinese" : locale === "zh-CN" ? "Simplified Chinese" : languageNames.of(locale);
            const job = onAIAction({ action, topic, lyrics: submittedLyrics, selection, language, fallbackLanguage, signal: controller.signal });
            current.current = { job, controller, pending: true, cancelling: false };
            const text = (await job.result).trim();
            if (controller.signal.aborted) return;
            if (!text) throw new EmptyLyricsResultError();
            const draft = latestDraft.current;
            const edited = draft.value !== submittedLyrics;
            if (edited && needsSelection) {
                setFeedback({ key: "music.lyric_ai_draft_changed", error: true });
                return;
            }
            const next = applyLyricAIResult(action, draft.value, start, edited ? draft.value.length : end, text, draft.maxChars);
            if (!next) {
                setFeedback({ key: "music.limit_hint", error: true });
                return;
            }
            draft.onChange(next.lyrics);
            setFeedback({ key: needsSelection ? "music.lyric_ai_replaced" : "music.lyric_ai_inserted" });
        } catch (error) {
            if (controller.signal.aborted) return;
            if (isGenerationTaskTerminalError(error) && error.task.status === "cancelled") {
                setFeedback({ key: "music.lyric_ai_cancelled" });
            } else {
                setFeedback({ key: error instanceof EmptyLyricsResultError ? "music.lyric_ai_empty" : "music.lyric_ai_failed", error: true });
            }
        } finally {
            if (!controller.signal.aborted) {
                if (current.current?.controller === controller) current.current.pending = false;
                setRunning(null);
            }
        }
    }

    async function cancel() {
        const request = current.current;
        if (!request?.pending || request.cancelling) return;
        request.cancelling = true;
        setCancelling(true);
        setCancelWarning("");
        try {
            await request.job.cancel();
        } catch (error) {
            if (!request.controller.signal.aborted) {
                setCancelWarning(error instanceof ApiError && error.reason === "invalid_argument" ? "music.lyric_ai_cancel_rejected" : "music.lyric_ai_cancel_unconfirmed");
            }
        } finally {
            request.cancelling = false;
            if (!request.controller.signal.aborted) setCancelling(false);
        }
    }

    return { running, cancelling, feedback, cancelWarning, run, cancel, clearFeedback: () => setFeedback(null) };
}

export function LyricsIsland(props: LyricsIslandProps) {
    const ai = useLyricsAI(props);
    return <LyricsIslandFields {...props} ai={ai} />;
}

function LyricsIslandFields({
    value,
    onChange,
    maxChars,
    disabled,
    showHeading = true,
    instrumental,
    onAIAction,
    onContinue,
    inlineCounter = false,
    minimumHint,
    headerAction,
    className = "",
    ai,
}: LyricsIslandProps & { ai: ReturnType<typeof useLyricsAI> }) {
    const { t } = useI18n();
    const textarea = useRef<HTMLTextAreaElement>(null);
    const textareaId = useId();
    const [confirmingClear, setConfirmingClear] = useState(false);
    const [limitHit, setLimitHit] = useState(false);
    const [aiTopic, setAiTopic] = useState("");
    const [pendingAI, setPendingAI] = useState<string | null>(null);
    const aiRunning = ai.running;
    const [guideOpen, setGuideOpen] = useState(false);
    const [guideLimit, setGuideLimit] = useState(false);
    const guideCaret = useRef<number>(null);
    const structure = validateLyricStructure(value, maxChars);
    const lyricExample = buildTopicStarter(t("music.lyric_starter_love"));

    useEffect(() => {
        if (!confirmingClear) return;
        const timer = setTimeout(() => setConfirmingClear(false), 3000);
        return () => clearTimeout(timer);
    }, [confirmingClear]);

    function applyInsert(next: { lyrics: string; caret: number } | null) {
        setLimitHit(!next);
        if (!next) return;
        onChange(next.lyrics);
        const field = textarea.current;
        requestAnimationFrame(() => {
            if (field?.isConnected) {
                field.focus();
                field.setSelectionRange(next.caret, next.caret);
            }
        });
    }

    function insert(text: string) {
        const field = textarea.current;
        if (!field || disabled) return false;
        const next = insertLyricSection(value, field.selectionStart, field.selectionEnd, text, maxChars);
        applyInsert(next);
        return Boolean(next);
    }

    function insertOutline(outline: string) {
        const field = textarea.current;
        if (!field || disabled) return;
        applyInsert(insertLyricSkeleton(value, field.selectionStart, field.selectionEnd, outline, maxChars));
    }

    function runAI(action: LyricAIActionId, topic = "") {
        if (disabled || instrumental) return;
        const field = textarea.current;
        if (!field) return;
        setPendingAI(null);
        setLimitHit(false);
        void ai.run(action, topic, field.selectionStart, field.selectionEnd);
    }

    const issueText = instrumental ? t("music.lyric_check_instrumental") : structure.issues.includes("unknown_section") ? t("music.lyric_check_unknown_section") : structure.issues.includes("missing_chorus") ? t("music.lyric_check_missing_chorus") : "";

    return (
        <section className={`music-lyrics-island ${className}`} aria-label={t("music.lyric_island_label")}>
            {showHeading && (
                <header className="music-lyrics-island-intro">
                    <h2>{t("music.lyric_island_title")}</h2>
                    <p>{t("music.lyric_island_hint")}</p>
                </header>
            )}
            <div className="music-lyrics-card">
                <div className="music-lyrics-card-head">
                    <label htmlFor={textareaId} className="music-lyrics-card-label">
                        <ChevronDown size={14} aria-hidden />
                        {t("music.lyric_island_label")}
                    </label>
                    <div className="music-lyrics-card-actions">
                        {inlineCounter && (
                            <span className="music-lyrics-count">
                                {structure.charCount} / {maxChars}
                            </span>
                        )}
                        {onAIAction && !instrumental && (
                            <button type="button" className="music-lyrics-magic" aria-label={t("music.lyric_ai")} title={t("music.lyric_ai")} disabled={disabled || !!aiRunning} onClick={() => void runAI("generate", aiTopic || t(lyricTopics[0].labelKey))}>
                                <WandSparkles size={16} />
                            </button>
                        )}
                        <Button
                            htmlType="button"
                            type="text"
                            className="music-lyrics-guide-trigger"
                            icon={<BookOpen size={15} aria-hidden />}
                            aria-haspopup="dialog"
                            disabled={disabled}
                            onClick={() => {
                                setGuideLimit(false);
                                setGuideOpen(true);
                            }}
                        >
                            {t("music.lyric_guide")}
                        </Button>
                        {headerAction}
                    </div>
                </div>
                <textarea
                    id={textareaId}
                    ref={textarea}
                    rows={6}
                    value={value}
                    disabled={disabled}
                    aria-invalid={structure.charCount > maxChars || Boolean(value && minimumHint)}
                    aria-describedby={minimumHint ? `${textareaId}-hint` : undefined}
                    onChange={(e) => {
                        onChange(e.target.value);
                        setConfirmingClear(false);
                        setLimitHit(false);
                        ai.clearFeedback();
                        setPendingAI(null);
                    }}
                    placeholder={t("music.lyric_island_placeholder")}
                />
                <div className="music-lyrics-topics" role="group" aria-label={t("music.lyric_ai")}>
                    {lyricTopics.map((topic) => (
                        <button
                            key={topic.id}
                            type="button"
                            disabled={disabled || !!aiRunning || instrumental}
                            title={onAIAction ? undefined : t("music.lyric_island_hint")}
                            onClick={() => {
                                // 无 AI 时话题退化为本地起手稿（越过空白页）；有 AI 时直接生成。
                                if (onAIAction) void runAI("generate", t(topic.labelKey));
                                else {
                                    setPendingAI(null);
                                    if (insert(buildTopicStarter(t("music.lyric_starter_" + topic.id)))) setPendingAI(t("music.lyric_ai_inserted"));
                                }
                            }}
                        >
                            {t(topic.labelKey)}
                        </button>
                    ))}
                </div>
            </div>

            <div className="music-lyrics-tools" role="group" aria-label={t("music.lyric_sections")}>
                <Select
                    ariaLabel={t("music.lyric_structure")}
                    placeholder={t("music.lyric_structure")}
                    value={null}
                    disabled={disabled}
                    onChange={(key) => insert("[" + key + "]\n")}
                    options={lyricSections.map((key) => ({ value: key, label: t("music.lyric_section_" + key.toLowerCase().replaceAll(/[ -]/g, "_")) }))}
                />
                <Select
                    ariaLabel={t("music.lyric_skeletons")}
                    placeholder={t("music.lyric_skeletons")}
                    value={null}
                    disabled={disabled}
                    onChange={(key) => insertOutline(songSkeletons.find((item) => item.id === key)?.outline || songOutline)}
                    options={songSkeletons.map((item) => ({ value: item.id, label: t(item.labelKey) }))}
                />
                <Button htmlType="button" disabled={disabled} icon={<ListMusic size={15} />} onClick={() => insertOutline(songOutline)}>
                    {t("music.lyric_outline")}
                </Button>
                <Button
                    htmlType="button"
                    type="text"
                    disabled={disabled || !value}
                    danger={confirmingClear}
                    aria-label={t(confirmingClear ? "music.confirm_clear" : "music.lyric_clear")}
                    title={t(confirmingClear ? "music.confirm_clear" : "music.lyric_clear")}
                    icon={<Trash2 size={15} />}
                    onClick={() => {
                        if (confirmingClear) {
                            onChange("");
                            setConfirmingClear(false);
                        } else setConfirmingClear(true);
                    }}
                >
                    {confirmingClear && t("music.confirm_clear")}
                </Button>
            </div>

            {onAIAction && !instrumental && (
                <div className="music-lyrics-ai">
                    <div className="music-lyrics-ai-row">
                        <input
                            type="text"
                            value={aiTopic}
                            disabled={disabled || !!aiRunning}
                            aria-label={t("music.lyric_ai_generate")}
                            placeholder={t("music.lyric_ai_topic_placeholder")}
                            onChange={(event) => setAiTopic(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter" && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
                                    event.preventDefault();
                                    void runAI("generate", aiTopic.trim());
                                }
                            }}
                        />
                        <Button htmlType="button" loading={aiRunning === "generate"} disabled={disabled || !!aiRunning} icon={<WandSparkles size={15} />} onClick={() => void runAI("generate", aiTopic.trim())}>
                            {t("music.lyric_ai_generate")}
                        </Button>
                    </div>
                    <div className="music-lyrics-ai-actions" role="group" aria-label={t("music.lyric_ai")}>
                        {lyricAIActions
                            .filter((action) => action.id !== "generate")
                            .map((action) => (
                                <Button key={action.id} htmlType="button" loading={aiRunning === action.id} disabled={disabled || !!aiRunning || (action.id === "continue" && !value.trim())} onClick={() => void runAI(action.id)}>
                                    {t(action.labelKey)}
                                </Button>
                            ))}
                        {aiRunning && (
                            <Button htmlType="button" type="text" disabled={disabled} loading={ai.cancelling} onClick={() => void ai.cancel()}>
                                {t("common.cancel")}
                            </Button>
                        )}
                    </div>
                </div>
            )}

            {ai.cancelWarning && (
                <p role="alert" className="text-xs text-destructive">
                    {t(ai.cancelWarning)}
                </p>
            )}
            {!aiRunning && (ai.feedback || pendingAI) && (
                <p role={ai.feedback?.error ? "alert" : "status"} className={ai.feedback?.error ? "text-xs text-destructive" : "music-lyrics-ai-result"}>
                    {ai.feedback ? t(ai.feedback.key) : pendingAI}
                </p>
            )}
            {(limitHit || structure.issues.includes("too_long")) && (
                <p role="alert" className="text-xs text-destructive">
                    {t("music.limit_hint")}
                </p>
            )}
            {(minimumHint || issueText) && (
                <p id={`${textareaId}-hint`} role="status" className="music-lyrics-check">
                    {minimumHint || issueText}
                </p>
            )}
            {!inlineCounter && (
                <p className="music-lyrics-count">
                    {structure.charCount} / {maxChars}
                </p>
            )}
            {onContinue && (
                <button type="button" className="music-lyrics-continue" disabled={disabled || !value.trim()} onClick={onContinue}>
                    {t("music.lyric_island_continue")}
                </button>
            )}
            <AppModal
                rootClassName="plugin-music-generation"
                open={guideOpen}
                centered
                width={640}
                title={t("music.lyric_guide")}
                closable={{ "aria-label": t("common.close") }}
                onCancel={() => setGuideOpen(false)}
                afterOpenChange={(open) => {
                    if (open || guideCaret.current === null) return;
                    const caret = guideCaret.current;
                    guideCaret.current = null;
                    textarea.current?.focus({ preventScroll: true });
                    textarea.current?.setSelectionRange(caret, caret);
                }}
                footer={
                    <Button
                        htmlType="button"
                        type="primary"
                        disabled={disabled || !!aiRunning || instrumental}
                        onClick={() => {
                            const next = insertLyricSection(value, value.length, value.length, lyricExample, maxChars);
                            setGuideLimit(!next);
                            if (!next) return;
                            onChange(next.lyrics);
                            guideCaret.current = next.caret;
                            setPendingAI(t("music.lyric_ai_inserted"));
                            setGuideOpen(false);
                        }}
                    >
                        {t("music.lyric_guide_insert")}
                    </Button>
                }
            >
                <section className="music-pattern-dialog" data-i18n-ignore="true">
                    <ol className="music-lyrics-guide-steps">
                        {guideSteps.map((step) => (
                            <li key={step}>
                                <h3>{t("music.lyric_guide_" + step)}</h3>
                                <p>{t("music.lyric_guide_" + step + "_body")}</p>
                            </li>
                        ))}
                    </ol>
                    <div className="music-builder-output">
                        <p>{lyricExample}</p>
                    </div>
                    {guideLimit && (
                        <p role="alert" className="text-xs text-destructive">
                            {t("music.limit_hint")}
                        </p>
                    )}
                </section>
            </AppModal>
        </section>
    );
}

type LyricsEditorProps = Pick<LyricsIslandProps, "value" | "onChange" | "maxChars" | "disabled" | "instrumental" | "language" | "onAIAction" | "inlineCounter" | "minimumHint"> & {
    settings?: ReactNode;
    toolDialog?: ReactNode;
    onClose?: () => void;
    /** Optional controlled workspace expansion; existing inline callers remain uncontrolled. */
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    afterClose?: () => void;
    hideInline?: boolean;
};

export function LyricsEditor({ settings, toolDialog, onClose, open, onOpenChange, afterClose, hideInline = false, inlineCounter = false, ...props }: LyricsEditorProps) {
    const { t } = useI18n();
    const ai = useLyricsAI(props);
    const [internalExpanded, setInternalExpanded] = useState(false);
    const expanded = open ?? internalExpanded;
    const setExpanded = (next: boolean) => {
        setInternalExpanded(next);
        onOpenChange?.(next);
    };
    const opener = useRef<HTMLElement | null>(null);
    const editor = useRef<HTMLDivElement>(null);
    const close = () => {
        onClose?.();
        setExpanded(false);
    };
    return (
        <>
            {!hideInline && (
                <LyricsIslandFields
                    {...props}
                    ai={ai}
                    inlineCounter={inlineCounter}
                    disabled={props.disabled || expanded}
                    headerAction={
                        <Button
                            htmlType="button"
                            type="text"
                            className="music-lyrics-expand-editor"
                            icon={<Maximize2 size={15} />}
                            aria-haspopup="dialog"
                            disabled={props.disabled}
                            onClick={(event) => {
                                opener.current = event.currentTarget;
                                setExpanded(true);
                            }}
                        >
                            {t("music.lyric_workspace_open")}
                        </Button>
                    }
                />
            )}
            <AppModal
                rootClassName="plugin-music-generation music-lyrics-workspace-modal"
                open={expanded}
                title={t("music.lyric_workspace_title")}
                closable={{ "aria-label": t("common.close") }}
                centered
                width={960}
                mask={{ closable: false }}
                onCancel={close}
                afterClose={afterClose}
                afterOpenChange={(open) => {
                    if (open) editor.current?.querySelector("textarea")?.focus({ preventScroll: true });
                    else opener.current?.focus({ preventScroll: true });
                }}
                footer={
                    <Button htmlType="button" type="primary" onClick={close}>
                        {t("music.lyric_workspace_done")}
                    </Button>
                }
            >
                <div ref={editor} className={`music-lyrics-workspace-scroll${settings ? " music-lyrics-workspace-columns" : ""}`} data-i18n-ignore="true">
                    <LyricsIslandFields {...props} ai={ai} disabled={props.disabled || !expanded} showHeading={false} />
                    {settings}
                </div>
                {expanded && toolDialog}
            </AppModal>
        </>
    );
}
