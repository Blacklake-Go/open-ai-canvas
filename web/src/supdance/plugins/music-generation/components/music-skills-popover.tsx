import { useCallback, useEffect, useRef, useState } from "react";
import { BookMarked, Check, Disc3, Play, Plus, Search, Square, WandSparkles } from "lucide-react";
import { Select } from "@/components/ui/base/select";
import { useI18n } from "@/supdance/plugins/i18n";
import { useMusicStore } from "../stores/use-music-store";
import { musicTime } from "../services/music-tools";
import { filterStyleTemplates, styleTemplates, type StyleTemplate } from "./composer-patterns";

const GENRES = [...new Set(styleTemplates.map((item) => item.genre))];
const USES = [...new Set(styleTemplates.map((item) => item.use))];

export function styleTemplatePrompt(preset: StyleTemplate, t: (key: string) => string): string {
    const genreTitle = t("music.genre_" + preset.genre);
    const style = t("music.pattern_" + preset.id + "_style");
    return `${genreTitle} · ${preset.bpm} BPM\n${style}`;
}

export function isStyleTemplateApplied(currentText: string, preset: StyleTemplate, t: (key: string) => string): boolean {
    const genreTitle = t("music.genre_" + preset.genre);
    const style = t("music.pattern_" + preset.id + "_style");
    const multiline = `${genreTitle} · ${preset.bpm} BPM\n${style}`;
    const singleLine = `${genreTitle} · ${preset.bpm} BPM · ${style}`;
    return currentText.includes(multiline) || currentText.includes(singleLine) || currentText.includes(`${style} · ${preset.bpm} BPM`);
}

function useStylePreviewAudio() {
    const { t } = useI18n();
    const [playing, setPlaying] = useState<{ id: string; time: number; duration: number }>();
    const [audioError, setAudioError] = useState("");
    const audioRef = useRef<HTMLAudioElement | null>(null);

    const stop = useCallback((updateUI = true) => {
        const audio = audioRef.current;
        audioRef.current = null;
        if (audio) {
            audio.onended = audio.onerror = audio.ontimeupdate = audio.onloadedmetadata = null;
            audio.pause();
            audio.removeAttribute("src");
            audio.load();
        }
        if (updateUI) setPlaying(undefined);
    }, []);

    useEffect(() => {
        const onVisibility = () => {
            if (document.hidden) stop();
        };
        const onPageHide = () => stop();
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pagehide", onPageHide);
        const unsubscribe = useMusicStore.subscribe((state, previous) => {
            if (audioRef.current && ((state.isPlaying && !previous.isPlaying) || (state.buffering && state.audioElement !== previous.audioElement))) {
                stop();
            }
            if (audioRef.current && (state.isMuted !== previous.isMuted || state.volume !== previous.volume)) {
                audioRef.current.muted = state.isMuted;
                audioRef.current.volume = state.volume;
            }
        });
        return () => {
            unsubscribe();
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("pagehide", onPageHide);
            stop(false);
        };
    }, [stop]);

    const togglePreview = useCallback(
        async (preset: StyleTemplate) => {
            const wasSame = playing?.id === preset.id;
            stop();
            setAudioError("");
            if (wasSame) return;
            const audio = new Audio(new URL(`../assets/style-previews/${preset.id}.mp3`, import.meta.url).href);
            const playback = useMusicStore.getState();
            audioRef.current = audio;
            audio.muted = playback.isMuted;
            audio.volume = playback.volume;
            const update = () => {
                if (audioRef.current === audio) {
                    setPlaying({ id: preset.id, time: audio.currentTime, duration: Number.isFinite(audio.duration) ? audio.duration : 0 });
                }
            };
            const fail = () => {
                if (audioRef.current !== audio) return;
                stop();
                setAudioError(t("music.pattern_audio_error"));
            };
            audio.onended = () => {
                if (audioRef.current === audio) stop();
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
        },
        [playing?.id, stop, t],
    );

    return { playing, audioError, togglePreview, stop };
}

export function MusicSkillsPopover({
    currentText,
    disabled,
    onApply,
    onOpenBuilder,
    onOpenSaved,
    onClose,
}: {
    currentText: string;
    disabled?: boolean;
    onApply: (stylePrompt: string, label: string) => boolean;
    onOpenBuilder?: () => void;
    onOpenSaved?: () => void;
    onClose: () => void;
}) {
    const { t, locale } = useI18n();
    const [genre, setGenre] = useState("");
    const [query, setQuery] = useState("");
    const [use, setUse] = useState("");
    const [applyError, setApplyError] = useState("");
    const { playing, audioError, togglePreview, stop } = useStylePreviewAudio();
    const visible = filterStyleTemplates({ query, genre, use, locale, t });

    return (
        <section className="music-skills-popover" aria-label={t("music.island_skills")}>
            <div className="music-skills-popover-head">
                <div className="music-skills-popover-head-top">
                    <p>{t("music.island_skills_hint")}</p>
                    {(onOpenBuilder || onOpenSaved) && (
                        <div className="music-skills-popover-extras">
                            {onOpenBuilder && (
                                <button
                                    type="button"
                                    className="music-skills-extra-btn"
                                    disabled={disabled}
                                    onClick={() => {
                                        stop();
                                        onClose();
                                        onOpenBuilder();
                                    }}
                                >
                                    <WandSparkles size={14} aria-hidden="true" />
                                    {t("music.prompt_builder")}
                                </button>
                            )}
                            {onOpenSaved && (
                                <button
                                    type="button"
                                    className="music-skills-extra-btn"
                                    disabled={disabled}
                                    onClick={() => {
                                        stop();
                                        onClose();
                                        onOpenSaved();
                                    }}
                                >
                                    <BookMarked size={14} aria-hidden="true" />
                                    {t("music.saved_styles")}
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <div className="music-skills-filters">
                <label className="music-skills-search">
                    <Search size={16} aria-hidden="true" />
                    <input
                        type="search"
                        aria-label={t("music.patterns_search")}
                        placeholder={t("music.patterns_search")}
                        value={query}
                        onChange={(event) => {
                            stop();
                            setQuery(event.target.value);
                        }}
                    />
                </label>
                <Select
                    value={use}
                    ariaLabel={t("music.patterns_uses")}
                    onChange={(value) => {
                        stop();
                        setUse(value);
                    }}
                    options={[{ value: "", label: t("music.patterns_uses") }, ...USES.map((value) => ({ value, label: t("music.use_" + value) }))]}
                />
            </div>

            <div className="music-skills-cats" role="group" aria-label={t("music.patterns_genres")}>
                <button
                    type="button"
                    className="music-skills-cat"
                    aria-pressed={genre === ""}
                    onClick={() => {
                        stop();
                        setGenre("");
                    }}
                >
                    {t("music.island_skills_all")}
                </button>
                {GENRES.map((item) => (
                    <button
                        key={item}
                        type="button"
                        className="music-skills-cat"
                        aria-pressed={genre === item}
                        onClick={() => {
                            stop();
                            setGenre(item);
                        }}
                    >
                        {t("music.genre_" + item)}
                    </button>
                ))}
            </div>

            {(audioError || applyError) && (
                <p role="alert" className="music-skills-error">
                    {applyError || audioError}
                </p>
            )}

            {visible.length === 0 && (
                <p className="music-skills-empty" role="status">
                    {t("common.no_results_filter")}
                    <span>{t("common.no_results_hint")}</span>
                </p>
            )}
            <ul className="music-skills-list">
                {visible.map((preset) => {
                    const title = t("music.pattern_" + preset.id);
                    const style = t("music.pattern_" + preset.id + "_style");
                    const genreTitle = t("music.genre_" + preset.genre);
                    const prompt = styleTemplatePrompt(preset, t);
                    const applied = isStyleTemplateApplied(currentText, preset, t);
                    const active = playing?.id === preset.id ? playing : undefined;
                    return (
                        <li key={preset.id} className="music-skill-row" data-playing={Boolean(active) || undefined}>
                            <button
                                type="button"
                                className="music-skill-thumb"
                                data-genre={preset.genre}
                                aria-pressed={Boolean(active)}
                                aria-label={`${t(active ? "music.pattern_stop" : "music.pattern_preview")} · ${title}`}
                                onClick={() => void togglePreview(preset)}
                            >
                                <Disc3 size={18} className="music-skill-disc" aria-hidden="true" />
                                <span className="music-skill-play-overlay">{active ? <Square size={13} aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}</span>
                            </button>
                            <button
                                type="button"
                                className="music-skill-body"
                                disabled={disabled || applied}
                                onClick={() => {
                                    setApplyError("");
                                    if (onApply(prompt, title)) {
                                        stop();
                                        onClose();
                                    } else {
                                        setApplyError(t("music.pattern_limit"));
                                    }
                                }}
                            >
                                <span className="music-skill-title-line">
                                    <strong>{title}</strong>
                                    <span className="music-skill-meta">
                                        {genreTitle} · {preset.bpm} BPM
                                        {active && active.duration > 0 ? ` · ${musicTime(active.time)} / ${musicTime(active.duration)}` : ""}
                                    </span>
                                </span>
                                <span className="music-skill-desc">{style}</span>
                                <span className="music-skill-use">{t("music.use_" + preset.use)}</span>
                            </button>
                            <button
                                type="button"
                                className="music-skill-apply"
                                disabled={disabled || applied}
                                aria-label={`${t(applied ? "music.pattern_in_draft" : "music.pattern_apply")} · ${title}`}
                                onClick={() => {
                                    setApplyError("");
                                    if (onApply(prompt, title)) {
                                        stop();
                                        onClose();
                                    } else {
                                        setApplyError(t("music.pattern_limit"));
                                    }
                                }}
                            >
                                {applied ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

/**
 * Empty-state real audio audition showcase for /toolbox/music when the user has
 * no generated works yet. Uses only the 12 real bundled style-previews/*.mp3 files.
 */
export function StyleShowcaseGrid({ currentText, canApply, onApply }: { currentText: string; canApply: boolean; onApply: (stylePrompt: string, label: string) => void }) {
    const { t } = useI18n();
    const [genre, setGenre] = useState("");
    const { playing, audioError, togglePreview, stop } = useStylePreviewAudio();
    const visible = styleTemplates.filter((item) => !genre || item.genre === genre);

    return (
        <section className="music-style-showcase" aria-label={t("music.island_showcase_title")}>
            <header className="music-style-showcase-head">
                <div>
                    <h2>{t("music.island_showcase_title")}</h2>
                    <p>{t("music.island_showcase_subtitle")}</p>
                </div>
            </header>
            <div className="music-skills-cats" role="group" aria-label={t("music.patterns_genres")}>
                <button
                    type="button"
                    className="music-skills-cat"
                    aria-pressed={genre === ""}
                    onClick={() => {
                        stop();
                        setGenre("");
                    }}
                >
                    {t("music.island_skills_all")}
                </button>
                {GENRES.map((item) => (
                    <button
                        key={item}
                        type="button"
                        className="music-skills-cat"
                        aria-pressed={genre === item}
                        onClick={() => {
                            stop();
                            setGenre(item);
                        }}
                    >
                        {t("music.genre_" + item)}
                    </button>
                ))}
            </div>
            {audioError && (
                <p role="alert" className="music-skills-error">
                    {audioError}
                </p>
            )}
            <div className="music-style-showcase-grid">
                {visible.map((preset) => {
                    const title = t("music.pattern_" + preset.id);
                    const style = t("music.pattern_" + preset.id + "_style");
                    const genreTitle = t("music.genre_" + preset.genre);
                    const prompt = styleTemplatePrompt(preset, t);
                    const applied = isStyleTemplateApplied(currentText, preset, t);
                    const active = playing?.id === preset.id ? playing : undefined;
                    return (
                        <article key={preset.id} className="music-showcase-card" data-playing={Boolean(active) || undefined}>
                            <div className="music-showcase-card-top">
                                <button
                                    type="button"
                                    className="music-skill-thumb"
                                    data-genre={preset.genre}
                                    aria-pressed={Boolean(active)}
                                    aria-label={`${t(active ? "music.pattern_stop" : "music.pattern_preview")} · ${title}`}
                                    onClick={() => void togglePreview(preset)}
                                >
                                    <Disc3 size={18} className="music-skill-disc" aria-hidden="true" />
                                    <span className="music-skill-play-overlay">{active ? <Square size={13} aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}</span>
                                </button>
                                <div className="music-showcase-card-meta">
                                    <strong>{title}</strong>
                                    <span>
                                        {genreTitle} · {preset.bpm} BPM
                                        {active && active.duration > 0 ? ` · ${musicTime(active.time)} / ${musicTime(active.duration)}` : ""}
                                    </span>
                                </div>
                            </div>
                            <p className="music-showcase-card-desc">{style}</p>
                            <div className="music-showcase-card-footer">
                                <button type="button" className="music-showcase-preview-btn" aria-pressed={Boolean(active)} onClick={() => void togglePreview(preset)}>
                                    {active ? <Square size={12} aria-hidden="true" /> : <Play size={12} fill="currentColor" aria-hidden="true" />}
                                    <span>{t(active ? "music.pattern_stop" : "music.pattern_preview")}</span>
                                </button>
                                <button
                                    type="button"
                                    className="music-showcase-use-btn"
                                    disabled={!canApply || applied}
                                    onClick={() => {
                                        stop();
                                        onApply(prompt, title);
                                    }}
                                >
                                    {applied ? <Check size={13} aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
                                    <span>{t(applied ? "music.pattern_in_draft" : "music.pattern_apply")}</span>
                                </button>
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
