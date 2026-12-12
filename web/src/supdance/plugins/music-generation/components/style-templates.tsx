import { useCallback, useEffect, useRef, useState } from "react";
import { BookmarkPlus, Check, Disc3, Play, Plus, Search, Square, Trash2 } from "lucide-react";
import { Button } from "antd";
import localforage from "localforage";
import { AppModal } from "@/components/ui/product/app-modal";
import { AdminModal } from "@/pages/admin/ui/overlays";
import { Select } from "@/components/ui/base/select";
import { useI18n } from "@/supdance/plugins/i18n";
import { useMusicStore } from "../stores/use-music-store";
import { musicTime } from "../services/music-tools";
import { filterStyleTemplates, styleTemplates, type StyleTemplate } from "./composer-patterns";

type DialogProps = { onClose: () => void; onApply: (style: string) => boolean; admin?: boolean; open?: boolean; afterClose?: () => void };
const genres = [...new Set(styleTemplates.map((p) => p.genre))];
const uses = [...new Set(styleTemplates.map((p) => p.use))];

export function StyleTemplates({ onClose, onApply, current, admin = false }: DialogProps & { current: string }) {
    const Modal = admin ? AdminModal : AppModal;
    const { t, locale } = useI18n();
    const [query, setQuery] = useState("");
    const [genre, setGenre] = useState("");
    const [use, setUse] = useState("");
    const [playing, setPlaying] = useState<{ id: string; time: number; duration: number }>();
    const [error, setError] = useState("");
    const previewAudio = useRef<HTMLAudioElement | null>(null);
    const stop = useCallback((updateUI = true) => {
        const audio = previewAudio.current;
        previewAudio.current = null;
        if (audio) {
            audio.onended = audio.onerror = audio.ontimeupdate = audio.onloadedmetadata = null;
            audio.pause();
            audio.removeAttribute("src");
            audio.load();
        }
        if (updateUI) setPlaying(undefined);
    }, []);

    useEffect(() => {
        const hidden = () => {
            if (document.hidden) stop();
        };
        const pageHide = () => stop();
        document.addEventListener("visibilitychange", hidden);
        window.addEventListener("pagehide", pageHide);
        const unsubscribe = useMusicStore.subscribe((state, previous) => {
            if (previewAudio.current && ((state.isPlaying && !previous.isPlaying) || (state.buffering && state.audioElement !== previous.audioElement))) stop();
            if (previewAudio.current && (state.isMuted !== previous.isMuted || state.volume !== previous.volume)) {
                previewAudio.current.muted = state.isMuted;
                previewAudio.current.volume = state.volume;
            }
        });
        return () => {
            unsubscribe();
            document.removeEventListener("visibilitychange", hidden);
            window.removeEventListener("pagehide", pageHide);
            stop(false);
        };
    }, [stop]);

    async function preview(preset: StyleTemplate) {
        stop();
        setError("");
        if (playing?.id === preset.id) return;
        const audio = new Audio(new URL(`../assets/style-previews/${preset.id}.mp3`, import.meta.url).href);
        const playback = useMusicStore.getState();
        previewAudio.current = audio;
        audio.muted = playback.isMuted;
        audio.volume = playback.volume;
        const update = () => {
            if (previewAudio.current === audio) setPlaying({ id: preset.id, time: audio.currentTime, duration: Number.isFinite(audio.duration) ? audio.duration : 0 });
        };
        const fail = () => {
            if (previewAudio.current !== audio) return;
            stop();
            setError(t("music.pattern_audio_error"));
        };
        audio.onended = () => {
            if (previewAudio.current === audio) stop();
        };
        audio.onerror = fail;
        audio.ontimeupdate = audio.onloadedmetadata = update;
        update();
        playback.pauseAudio();
        try {
            await audio.play();
        } catch {
            fail();
        }
    }
    const visible = filterStyleTemplates({ query, genre, use, locale, t });
    return (
        <Modal rootClassName={`plugin-music-generation${admin ? " music-admin" : ""}`} open centered width={848} title={t("music.pattern_library")} closable={{ "aria-label": t("common.close") }} onCancel={onClose} footer={null}>
            <section className="music-pattern-dialog" aria-label={t("music.pattern_library")}>
                <p className="text-sm text-muted-foreground">{t("music.pattern_intro")}</p>
                <div className="music-pattern-filters">
                    <label className="music-pattern-search">
                        <Search size={16} aria-hidden="true" />
                        <input
                            type="search"
                            aria-label={t("music.patterns_search")}
                            placeholder={t("common.search")}
                            value={query}
                            onChange={(e) => {
                                stop();
                                setQuery(e.target.value);
                            }}
                        />
                    </label>
                    <Select
                        value={genre}
                        ariaLabel={t("music.patterns_genres")}
                        onChange={(v) => {
                            stop();
                            setGenre(v);
                        }}
                        options={[{ value: "", label: t("music.patterns_genres") }, ...genres.map((value) => ({ value, label: t("music.genre_" + value) }))]}
                    />
                    <Select
                        value={use}
                        ariaLabel={t("music.patterns_uses")}
                        onChange={(v) => {
                            stop();
                            setUse(v);
                        }}
                        options={[{ value: "", label: t("music.patterns_uses") }, ...uses.map((value) => ({ value, label: t("music.use_" + value) }))]}
                    />
                </div>
                {error && (
                    <p role="alert" className="text-sm text-destructive">
                        {error}
                    </p>
                )}
                <div className="music-pattern-grid">
                    {visible.map((p) => {
                        const title = t("music.pattern_" + p.id);
                        const style = t("music.pattern_" + p.id + "_style");
                        const genreTitle = t("music.genre_" + p.genre);
                        const stylePrompt = `${genreTitle} · ${p.bpm} BPM\n${style}`;
                        const applied = current.includes(stylePrompt) || current.includes(`${style} · ${p.bpm} BPM`);
                        const applyLabel = t(applied ? "music.pattern_in_draft" : "music.pattern_apply");
                        const active = playing?.id === p.id ? playing : undefined;
                        return (
                            <article key={p.id} className="music-pattern-card">
                                <header>
                                    <div className="music-pattern-art" aria-hidden="true">
                                        <Disc3 />
                                    </div>
                                    <div>
                                        <h3>{genreTitle}</h3>
                                        <small>
                                            {title} · {p.bpm} BPM
                                        </small>
                                    </div>
                                </header>
                                <p>{style}</p>
                                <div className="music-pattern-playback">
                                    {active && active.duration > 0 && (
                                        <>
                                            <progress aria-label={t("music.player_progress") + " · " + title} value={active.time} max={active.duration} />
                                            <small>
                                                {musicTime(active.time)} / {musicTime(active.duration)}
                                            </small>
                                        </>
                                    )}
                                </div>
                                <footer>
                                    <Button
                                        htmlType="button"
                                        type="text"
                                        aria-pressed={Boolean(active)}
                                        aria-label={t(active ? "music.pattern_stop" : "music.pattern_preview") + " · " + title}
                                        onClick={() => void preview(p)}
                                        icon={active ? <Square size={14} /> : <Play size={14} />}
                                    >
                                        {t(active ? "music.pattern_stop" : "music.pattern_preview")}
                                    </Button>
                                    <Button
                                        htmlType="button"
                                        type={applied ? "text" : "primary"}
                                        disabled={applied}
                                        aria-label={applyLabel + " · " + title}
                                        onClick={() => {
                                            if (onApply(stylePrompt)) onClose();
                                            else setError(t("music.pattern_limit"));
                                        }}
                                        icon={applied ? <Check size={14} /> : <Plus size={14} />}
                                    >
                                        {applyLabel}
                                    </Button>
                                </footer>
                            </article>
                        );
                    })}
                    {!visible.length && (
                        <div className="music-pattern-empty">
                            <p>{t("music.pattern_empty")}</p>
                            <Button
                                onClick={() => {
                                    setGenre("");
                                    setUse("");
                                    setQuery("");
                                }}
                            >
                                {t("music.pattern_reset")}
                            </Button>
                        </div>
                    )}
                </div>
            </section>
        </Modal>
    );
}

const promptLibrary = localforage.createInstance({ name: "supdance_music_drafts", storeName: "saved_prompts" });

const builderFields = ["genre", "scene", "sound", "rhythm", "vocals", "exclude"] as const;
type BuilderFields = Partial<Record<(typeof builderFields)[number], string>>;
const builderPresets = styleTemplates.filter(({ id }) => id === "lamp" || id === "wind" || id === "rain" || id === "signal");
type BuilderPreset = (typeof builderPresets)[number]["id"] | "custom";

export function PromptBuilder({ onClose, onApply, admin = false, open = true, afterClose }: DialogProps) {
    const Modal = admin ? AdminModal : AppModal;
    const { t } = useI18n();
    const [presetId, setPresetId] = useState<BuilderPreset>("custom");
    const [edits, setEdits] = useState<Partial<Record<BuilderPreset, BuilderFields>>>({});
    const [limit, setLimit] = useState(false);
    const preset = builderPresets.find(({ id }) => id === presetId);
    const defaults: BuilderFields = preset ? { genre: t("music.genre_" + preset.genre), scene: t("music.pattern_" + preset.id + "_style"), rhythm: `${preset.bpm} BPM` } : {};
    const fields = { ...defaults, ...edits[presetId] };
    const text = builderFields.flatMap((field) => (fields[field]?.trim() ? [t("music.builder_" + field) + " · " + fields[field].trim()] : [])).join("\n");
    return (
        <Modal
            rootClassName={`plugin-music-generation${admin ? " music-admin" : ""}`}
            open={open}
            afterClose={afterClose}
            centered
            width={640}
            title={t("music.prompt_builder")}
            closable={{ "aria-label": t("common.close") }}
            onCancel={onClose}
            footer={null}
        >
            <section className="music-pattern-dialog">
                <p className="text-sm text-muted-foreground">{t("music.builder_hint")}</p>
                <fieldset className="music-builder-presets">
                    <legend>{t("music.builder_presets")}</legend>
                    <div>
                        {(["custom", ...builderPresets.map(({ id }) => id)] as const).map((id) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={presetId === id}
                                onClick={() => {
                                    setPresetId(id);
                                    setLimit(false);
                                }}
                            >
                                {t(id === "custom" ? "music.builder_custom" : "music.pattern_" + id)}
                            </button>
                        ))}
                    </div>
                    <small>{t("music.builder_edit_hint")}</small>
                </fieldset>
                <div className="music-builder-fields">
                    {builderFields.map((field) => (
                        <label key={field}>
                            {t("music.builder_" + field)}
                            <textarea
                                rows={field === "scene" ? 2 : 1}
                                value={fields[field] || ""}
                                onChange={(e) => {
                                    const value = e.target.value;
                                    setEdits((current) => ({ ...current, [presetId]: { ...current[presetId], [field]: value } }));
                                    setLimit(false);
                                }}
                            />
                        </label>
                    ))}
                </div>
                {text && (
                    <div className="music-builder-output">
                        <h3>{t("music.builder_result")}</h3>
                        <p>{text}</p>
                    </div>
                )}
                {limit && (
                    <p role="alert" className="text-sm text-destructive">
                        {t("music.pattern_limit")}
                    </p>
                )}
                <Button
                    className="self-end"
                    type="primary"
                    disabled={!text}
                    htmlType="button"
                    icon={<Plus size={15} />}
                    onClick={() => {
                        if (onApply(text)) onClose();
                        else setLimit(true);
                    }}
                >
                    {t("music.use_prompt")}
                </Button>
            </section>
        </Modal>
    );
}

export function SavedPrompts({ userId, current, onClose, onApply, admin = false, open = true, afterClose }: DialogProps & { userId: string; current: string }) {
    const Modal = admin ? AdminModal : AppModal;
    const { t } = useI18n();
    const [items, setItems] = useState<string[]>([]);
    const [error, setError] = useState(false);
    const [ready, setReady] = useState(false);
    const [busy, setBusy] = useState(false);
    const [limit, setLimit] = useState(false);
    useEffect(() => {
        let active = true;
        void promptLibrary
            .getItem<string[]>(userId)
            .then((saved) => {
                if (active) {
                    setItems(saved ?? []);
                    setReady(true);
                }
            })
            .catch(() => {
                if (active) setError(true);
            });
        return () => {
            active = false;
        };
    }, [userId]);
    async function persist(next: string[]) {
        if (!ready || busy) return;
        setBusy(true);
        setError(false);
        try {
            await promptLibrary.setItem(userId, next);
            setItems(next);
        } catch {
            setError(true);
        } finally {
            setBusy(false);
        }
    }
    const value = current.trim();
    return (
        <Modal
            rootClassName={`plugin-music-generation${admin ? " music-admin" : ""}`}
            open={open}
            afterClose={afterClose}
            centered
            width={640}
            title={t("music.saved_styles")}
            closable={{ "aria-label": t("common.close") }}
            onCancel={onClose}
            footer={null}
        >
            <section className="music-pattern-dialog">
                <p className="text-sm text-muted-foreground">{t("music.saved_device")}</p>
                <Button htmlType="button" className="self-start" icon={items.includes(value) ? <Check size={16} /> : <BookmarkPlus size={16} />} disabled={!ready || busy || !value || items.includes(value)} onClick={() => void persist([value, ...items])}>
                    {t("music.save_style")}
                </Button>
                {error && (
                    <p role="alert" className="text-sm text-destructive">
                        {t("music.saved_error")}
                    </p>
                )}
                {limit && (
                    <p role="alert" className="text-sm text-destructive">
                        {t("music.pattern_limit")}
                    </p>
                )}
                {!ready && !error && <p role="status">{t("common.loading")}</p>}
                {ready && !items.length && <p className="music-pattern-empty">{t("music.empty_styles")}</p>}
                <div className="music-saved-list">
                    {items.map((item) => (
                        <article key={item} className="music-pattern-card">
                            <p>{item}</p>
                            <footer>
                                <Button
                                    htmlType="button"
                                    disabled={busy}
                                    icon={<Plus size={14} />}
                                    onClick={() => {
                                        if (onApply(item)) onClose();
                                        else setLimit(true);
                                    }}
                                >
                                    {t("music.use_prompt")}
                                </Button>
                                <Button htmlType="button" type="text" disabled={busy} icon={<Trash2 size={14} />} onClick={() => void persist(items.filter((v) => v !== item))}>
                                    {t("music.remove_prompt")}
                                </Button>
                            </footer>
                        </article>
                    ))}
                </div>
            </section>
        </Modal>
    );
}
