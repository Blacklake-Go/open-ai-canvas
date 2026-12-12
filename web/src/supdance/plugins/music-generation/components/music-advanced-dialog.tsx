import { useEffect, useRef, useState } from "react";
import { Button } from "antd";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderOpen, Upload } from "lucide-react";
import { AppModal } from "@/components/ui/product/app-modal";
import { Select } from "@/components/ui/base/select";
import { AssetLibraryPickerModal } from "@/components/assets/asset-library-picker-modal";
import { probeMediaDurationMs } from "@/lib/media-metadata";
import { getResource, resourceIdFromStorageKey, resourceStorageKey, uploadResourceFile } from "@/services/api/resources";
import { ApiError } from "@/services/api/request";
import { useWalletBalance } from "@/hooks/use-wallet-balance";
import { useI18n } from "@/supdance/plugins/i18n";
import { useUserStore } from "@/stores/use-user-store";
import { submitMusicTask } from "../services/music-api";
import { siteMusicQuote } from "../services/music-site-api";
import { advancedSubmission, musicOperations, musicToolInputError, musicToolSourceError, resourceSource, type MusicOperation, type MusicSource, type VoicePersona } from "../services/music-tools";
import { useMusicStore } from "../stores/use-music-store";
import { buildMusicToolRequest, readSavedVoicePersonas, writeSavedVoicePersonas } from "../services/music-island-modes";
import { clearMusicToolDraft, readMusicToolDraft, writeMusicToolDraft } from "../services/music-tool-drafts";
import { musicModelUnavailableKey } from "../services/music-model-availability";
import { MusicTrimDialog } from "./music-trim-dialog";
import "../styles/music-advanced.css";

export function MusicAdvancedDialog({
    userId,
    open = true,
    enabled = true,
    dedicated = false,
    preloadSeq,
    afterClose,
    initialSource,
    initialOp,
    initialLyrics,
    onClose,
    onSubmitted,
}: {
    userId: string;
    /** Optional controlled lifecycle; legacy track callers remain open on mount. */
    open?: boolean;
    enabled?: boolean;
    dedicated?: boolean;
    preloadSeq?: number;
    afterClose?: () => void;
    initialSource?: MusicSource;
    initialOp?: MusicOperation;
    initialLyrics?: string;
    onClose: () => void;
    onSubmitted: (taskId?: string) => void;
}) {
    const { t, locale } = useI18n();
    const caps = useMusicStore((s) => s.capabilities);
    const [op, setOp] = useState<MusicOperation>(initialOp ?? "reference");
    const [source, setSource] = useState(initialSource);
    const [modelId, setModelId] = useState("");
    const [lyrics, setLyrics] = useState(initialLyrics || "");
    const [prompt, setPrompt] = useState("");
    const [start, setStart] = useState("0"),
        [end, setEnd] = useState(initialSource?.durationMs ? String(Math.min(10000, initialSource.durationMs) / 1000) : "3");
    const [toolsPanel, setToolsPanel] = useState<"source" | "range" | null>(null);
    const [busy, setBusy] = useState<"" | "upload" | "submit">("");
    const [message, setMessage] = useState("");
    const [rights, setRights] = useState(false);
    const [profiles, setProfiles] = useState(() => readSavedVoicePersonas(userId));
    const [profileName, setProfileName] = useState("");
    const client = useQueryClient();
    const lock = useRef(false);
    const fileInput = useRef<HTMLInputElement>(null);
    const live = useRef(true);
    const lastPreload = useRef(preloadSeq);
    const dialogRef = useRef<HTMLElement>(null);
    const creditsEnabled = useUserStore((s) => s.features.creditsEnabled);
    useEffect(() => {
        live.current = true;
        return () => {
            live.current = false;
        };
    }, []);
    useEffect(() => {
        if (open) useMusicStore.getState().pauseAudio();
        else {
            setToolsPanel(null);
            setRights(false);
        }
    }, [open]);
    // A deliberate track handoff replaces source/lyrics, not ordinary close/reopen.
    // Wait for a pending write to settle before applying a newer handoff.
    useEffect(() => {
        if (preloadSeq === undefined || preloadSeq === lastPreload.current || busy) return;
        lastPreload.current = preloadSeq;
        if (initialSource) chooseSource(initialSource);
        if (initialLyrics !== undefined) setLyrics(initialLyrics);
        setRights(false);
        setMessage("");
    }, [preloadSeq, initialSource, initialLyrics, busy]);
    function current() {
        return live.current && useUserStore.getState().user?.id === userId;
    }
    const matching = caps.filter((c) => c.operations?.includes(op));
    const candidates = matching.filter((c) => c.available);
    const model = candidates.find((c) => c.id === modelId) || candidates[0];
    const quote = useQuery({ queryKey: ["music-tool-quote", userId, model?.id, op], queryFn: ({ signal }) => siteMusicQuote(model!.id, 0, signal, op), enabled: Boolean(open && enabled && userId && model), retry: false, staleTime: 0 });
    const wallet = useWalletBalance(userId, creditsEnabled && open);
    const price = quote.data?.amountMicrocredits;
    const startMs = start.trim() === "" ? NaN : Math.round(Number(start) * 1000),
        endMs = end.trim() === "" ? NaN : Math.round(Number(end) * 1000);
    const inputError = musicToolInputError(op, source, prompt, lyrics, startMs, endMs);
    const enough = price !== undefined && (!creditsEnabled || (wallet.availableMicrocredits ?? -1) >= price);
    const sourceRevision = useRef(0);
    function chooseSource(next: MusicSource) {
        sourceRevision.current++;
        setSource(next);
        setStart("0");
        setEnd(String(Math.min(next.durationMs ?? 3000, 10000) / 1000));
        setRights(false);
        setMessage("");
    }
    function changeOp(next: MusicOperation) {
        if (next === op) return;
        setOp(next);
        setModelId("");
        setMessage("");
        setRights(false);
    }
    // Cross-navigation restore: only text/range/model/source reference. Consent is never restored,
    // and a source the account can no longer read is dropped instead of shown as usable.
    const restoredOps = useRef(new Set<MusicOperation>());
    const restoringSource = useRef<MusicSource | undefined>(undefined);
    useEffect(() => {
        if (!open || !userId || initialSource || initialLyrics !== undefined) return;
        if (restoredOps.current.has(op)) return;
        restoredOps.current.add(op);
        const saved = readMusicToolDraft(userId, op);
        if (!saved) return;
        if (saved.prompt) setPrompt(saved.prompt);
        if (saved.lyrics) setLyrics(saved.lyrics);
        if (saved.start) setStart(saved.start);
        if (saved.end) setEnd(saved.end);
        if (saved.modelId) setModelId(saved.modelId);
        if (!saved.source) return;
        const expected = saved.source;
        restoringSource.current = expected;
        const revision = sourceRevision.current;
        void getResource(expected.id)
            .then((resource) => {
                if (!current() || revision !== sourceRevision.current) return;
                restoringSource.current = undefined;
                // Re-validate ownership/kind/readiness through the same guard the picker uses.
                setSource(resourceSource(resource, expected.title || resource.id, userId));
                setRights(false);
                setMessage(t("music.adv_draft_restored"));
            })
            .catch(() => {
                if (current() && revision === sourceRevision.current) {
                    restoringSource.current = undefined;
                    setMessage(t("music.adv_draft_source_expired"));
                }
            });
        // Runs once per operation on this mounted dialog; later edits stay in component state.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, userId, op]);
    function saveDraft() {
        if (!current() || !restoredOps.current.has(op)) return;
        writeMusicToolDraft(userId, op, { source: source ?? restoringSource.current, lyrics, prompt, start, end, modelId });
    }
    useEffect(() => {
        if (!open || !userId || !restoredOps.current.has(op)) return;
        const timer = setTimeout(saveDraft, 600);
        window.addEventListener("pagehide", saveDraft);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("pagehide", saveDraft);
        };
    }, [open, userId, op, source, lyrics, prompt, start, end, modelId]);
    function persistProfiles(next: VoicePersona[]) {
        if (!current()) return;
        if (writeSavedVoicePersonas(userId, next)) {
            setProfiles(next);
            setMessage(t("music.adv_profile_saved"));
        } else setMessage(t("music.trim_save_error"));
    }
    async function pickResource(id: string, title: string) {
        const resource = await getResource(id);
        if (current()) chooseSource(resourceSource(resource, title, userId));
    }
    async function upload(file: File) {
        if (!open || !enabled || !model || lock.current || !current()) return;
        if (!/\.(mp3|m4a)$/i.test(file.name) || file.size <= 0 || file.size > 10_000_000) {
            setMessage(t("music.adv_source_format"));
            return;
        }
        lock.current = true;
        setBusy("upload");
        setMessage("");
        try {
            const durationMs = await probeMediaDurationMs(file);
            if (!current()) return;
            const sourceError = musicToolSourceError(op, { durationMs, size: file.size, mimeType: file.type || (/\.m4a$/i.test(file.name) ? "audio/mp4" : "audio/mpeg") });
            if (sourceError) throw new Error(t(sourceError));
            const resource = await uploadResourceFile(file, "audio", { fileName: file.name, durationMs, idempotencyKey: crypto.randomUUID() });
            if (current()) chooseSource(resourceSource(resource, file.name, userId));
        } catch (e) {
            if (current()) setMessage(e instanceof Error ? t(e.message, undefined, e.message) : t("music.adv_source_format"));
        } finally {
            lock.current = false;
            if (current()) setBusy("");
        }
    }
    async function submit() {
        if (!open || !enabled || lock.current || !current() || !source || !model || quote.isFetching || quote.isError || inputError || !rights || !enough || price === undefined) return;
        lock.current = true;
        setBusy("submit");
        setMessage("");
        const request = buildMusicToolRequest({
            modelId: model.id,
            operation: op,
            source,
            operationLabel: t("music.adv_" + op),
            quotedMicrocredits: price,
            prompt,
            lyrics,
            startMs,
            endMs,
        });
        try {
            const receipt = await advancedSubmission(userId, request);
            if (!current()) return;
            const result = await submitMusicTask({ ...request, idempotencyNonce: receipt.nonce });
            if (!result.taskId) throw new Error(t("music.adv_reconcile"));
            receipt.clear();
            if (current()) {
                // The work was accepted, so this draft no longer needs to survive a reload.
                clearMusicToolDraft(userId, op);
                void useMusicStore.getState().loadTasks();
                void client.invalidateQueries({ queryKey: ["wallet-balance", userId] });
                onSubmitted(result.taskId);
            }
        } catch (e) {
            if (current()) {
                if (e instanceof ApiError && e.reason === "music_quote_changed") {
                    setMessage(t("music.quote_changed"));
                    void quote.refetch();
                } else setMessage(e instanceof Error ? e.message : t("music.adv_retry_same"));
                if (creditsEnabled) void wallet.refresh();
            }
        } finally {
            lock.current = false;
            if (current()) setBusy("");
        }
    }
    const disabled = Boolean(busy) || !enabled;
    const textInput = op === "persona" || op === "remix";
    return (
        <>
            <AppModal
                rootClassName="plugin-music-generation"
                open={open}
                afterClose={afterClose}
                destroyOnHidden={false}
                centered
                width={640}
                title={t(dedicated ? "music.adv_" + op : "music.adv_tools")}
                onCancel={() => {
                    if (lock.current) return;
                    saveDraft();
                    onClose();
                }}
                keyboard={!busy}
                closable={busy ? false : { "aria-label": t("common.close") }}
                mask={{ closable: false }}
                footer={null}
            >
                <section ref={dialogRef} className="music-advanced" translate="no" data-i18n-ignore="true">
                    <fieldset disabled={disabled}>
                        {!dedicated && (
                            <div className="music-tool-pills" role="group" aria-label={t("music.adv_tools")}>
                                {musicOperations.map((operation) => (
                                    <Button key={operation} htmlType="button" type="text" aria-pressed={operation === op} onClick={() => changeOp(operation)} disabled={disabled}>
                                        {t("music.adv_" + operation)}
                                    </Button>
                                ))}
                            </div>
                        )}
                        <p className="music-tool-help" role="status">
                            {t("music.adv_" + op + "_help")}
                        </p>
                        {!enabled && <p role="status">{t("music.generation_disabled")}</p>}
                        {matching.length > 0 && (
                            <label>
                                {t("music.adv_model")}
                                <Select
                                    value={model?.id}
                                    ariaLabel={t("music.adv_model")}
                                    options={matching.map((c) => ({ value: c.id, label: c.name, disabled: !c.available, title: c.available ? c.name : t(musicModelUnavailableKey(c.unavailableReason)) }))}
                                    onChange={setModelId}
                                    disabled={disabled}
                                />
                            </label>
                        )}
                        {!model && (
                            <p role="status" className="music-tool-note">
                                {t("music.adv_unavailable")}
                            </p>
                        )}
                        {op === "persona" && profiles.length > 0 && (
                            <label>
                                {t("music.adv_profiles")}
                                <Select
                                    value={profiles.find((p) => p.name === profileName && p.source.id === source?.id)?.name || ""}
                                    ariaLabel={t("music.adv_profiles")}
                                    options={profiles.map((p) => ({ value: p.name, label: p.name }))}
                                    placeholder={t("music.adv_choose")}
                                    onChange={(v) => {
                                        const p = profiles.find((item) => item.name === v);
                                        if (p) {
                                            chooseSource(p.source);
                                            setPrompt(p.style);
                                            setProfileName(p.name);
                                        }
                                    }}
                                />
                            </label>
                        )}
                        <div className="music-tool-source">
                            <strong>{t("music.adv_source")}</strong>
                            <span>{source?.title || t("music.adv_no_source")}</span>
                            <small>{t("music.adv_source_format")}</small>
                            <div className="music-tool-actions">
                                <Button htmlType="button" icon={<FolderOpen size={15} />} disabled={!model || disabled} onClick={() => setToolsPanel("source")}>
                                    {t("music.adv_assets")}
                                </Button>
                                <Button htmlType="button" icon={<Upload size={15} />} disabled={!model || disabled} loading={busy === "upload"} onClick={() => fileInput.current?.click()}>
                                    {t("music.adv_upload")}
                                </Button>
                                <input
                                    type="file"
                                    hidden
                                    ref={fileInput}
                                    accept=".mp3,.m4a,audio/mpeg,audio/mp4"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        e.target.value = "";
                                        if (file) void upload(file);
                                    }}
                                />
                            </div>
                        </div>
                        {textInput && (
                            <label>
                                {t("music.adv_prompt")}
                                <textarea maxLength={1024} value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} />
                            </label>
                        )}
                        {op !== "stems" && (
                            <label>
                                {t("music.adv_lyrics")}
                                <textarea maxLength={op === "region" ? 3000 : 5000} value={lyrics} onChange={(e) => setLyrics(e.target.value)} rows={3} />
                            </label>
                        )}
                        {op === "region" && (
                            <div className="music-tool-range">
                                <label>
                                    {t("music.adv_start")}
                                    <input type="number" min="0" step="0.001" value={start} onChange={(e) => setStart(e.target.value)} />
                                </label>
                                <label>
                                    {t("music.adv_end")}
                                    <input type="number" min="3" max={(source?.durationMs || 0) / 1000 || undefined} step="0.001" value={end} onChange={(e) => setEnd(e.target.value)} />
                                </label>
                                <Button data-music-tool-range disabled={disabled || !model || Boolean(musicToolSourceError(op, source))} onClick={() => setToolsPanel("range")}>
                                    {t("music.adv_clip_preview")}
                                </Button>
                            </div>
                        )}
                        {op === "persona" && (
                            <div>
                                <label>
                                    {t("music.adv_profile_name")}
                                    <input maxLength={60} value={profileName} onChange={(e) => setProfileName(e.target.value)} />
                                </label>
                                <div className="music-tool-actions">
                                    <Button
                                        disabled={disabled || !source || Boolean(musicToolSourceError("persona", source)) || !profileName.trim() || !rights}
                                        onClick={() => {
                                            if (source) {
                                                const name = profileName.trim();
                                                persistProfiles([{ name, source, style: prompt }, ...profiles.filter((p) => p.name !== name)].slice(0, 30));
                                            }
                                        }}
                                    >
                                        {t("music.adv_profile_save")}
                                    </Button>
                                    {profiles.some((p) => p.name === profileName) && (
                                        <Button
                                            onClick={() => {
                                                persistProfiles(profiles.filter((p) => p.name !== profileName));
                                                setProfileName("");
                                            }}
                                        >
                                            {t("music.adv_profile_delete")}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        )}
                        <label className="music-tool-rights">
                            <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />
                            {t("music.adv_rights")}
                        </label>
                    </fieldset>
                    {dedicated && <p className="music-tool-note">{t("music.island_tool_draft_hint")}</p>}
                    {source && inputError && !["music.adv_lyrics", "music.adv_prompt"].includes(inputError) && <p role="status">{t(inputError)}</p>}
                    {message && <p role="status">{message}</p>}
                    {creditsEnabled && wallet.isError && (
                        <div role="alert">
                            {t("music.wallet_unavailable")} <Button onClick={() => void wallet.refresh()}>{t("common.retry")}</Button>
                        </div>
                    )}
                    {quote.isError && (
                        <div role="alert">
                            {quote.error.message} <Button onClick={() => void quote.refetch()}>{t("common.retry")}</Button>
                        </div>
                    )}
                    {model && (
                        <div className="music-tool-footer">
                            <span>
                                {t("music.adv_quote")} <b>{price === undefined || quote.isFetching || quote.isError ? "—" : (price / 1_000_000).toLocaleString(locale)}</b>
                            </span>
                            {price !== undefined && !enough && <small>{t("music.adv_quota")}</small>}
                            <Button type="primary" loading={busy === "submit"} disabled={disabled || !!inputError || !rights || !enough || quote.isFetching || quote.isError} onClick={() => void submit()}>
                                {t("music.adv_submit")}
                            </Button>
                        </div>
                    )}
                </section>
            </AppModal>
            <AssetLibraryPickerModal
                open={open && toolsPanel === "source"}
                remoteLibrary
                remoteKind="audio"
                acceptRemoteItems
                multiple={false}
                items={[]}
                categoryLabels={{}}
                title={t("music.adv_assets")}
                remoteItemDisabledReason={(asset) => (asset.kind === "audio" && resourceIdFromStorageKey(asset.data.storageKey) ? undefined : t("music.adv_no_source"))}
                onClose={() => setToolsPanel(null)}
                onConfirm={async (ids, items) => {
                    try {
                        const asset = items?.find((item) => item.id === ids[0])?.asset;
                        if (asset?.kind !== "audio") throw new Error(t("music.adv_no_source"));
                        await pickResource(resourceIdFromStorageKey(asset.data.storageKey), asset.title);
                    } catch (e) {
                        if (current()) setMessage(e instanceof Error ? t(e.message, undefined, e.message) : t("music.adv_no_source"));
                    } finally {
                        if (current()) setToolsPanel(null);
                    }
                }}
            />
            {source && (
                <MusicTrimDialog
                    open={open && toolsPanel === "range"}
                    returnFocusTo={dialogRef.current?.querySelector<HTMLButtonElement>("[data-music-tool-range]")}
                    initialRangeMs={[startMs, endMs]}
                    title={source.title}
                    url=""
                    storageKey={resourceStorageKey(source.id)}
                    onClose={() => setToolsPanel(null)}
                    onPreviewStart={() => useMusicStore.getState().pauseAudio()}
                    onSelectRange={(a, b) => {
                        setStart(String(a / 1000));
                        setEnd(String(b / 1000));
                    }}
                />
            )}
        </>
    );
}
