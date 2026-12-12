import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { ConfigProvider, Popover } from "antd";
import { SlidersHorizontal } from "lucide-react";
import { AppModal } from "@/components/ui/product/app-modal";
import { useI18n } from "@/supdance/plugins/i18n";
import "../styles/music-creation-controls.css";

function useMusicNarrowScreen(query: string) {
    const [matches, setMatches] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
    useEffect(() => {
        const media = window.matchMedia(query);
        const update = () => setMatches(media.matches);
        update();
        media.addEventListener("change", update);
        return () => media.removeEventListener("change", update);
    }, [query]);
    return matches;
}

/** Keep nested Select portals in the owning overlay so framework dismissal sees them as inside. */
export function MusicControlOverlay({
    title,
    open,
    onOpenChange,
    children,
    content,
    skills = false,
    spacious = false,
}: {
    title: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: ReactElement;
    content: ReactNode;
    skills?: boolean;
    spacious?: boolean;
}) {
    const { t } = useI18n();
    const triggerRef = useRef<HTMLSpanElement>(null);
    const mobile = useMusicNarrowScreen("(max-width: 640px)");
    const useModal = mobile || skills || spacious;
    const body = (
        <ConfigProvider getPopupContainer={(trigger) => trigger?.closest<HTMLElement>(".music-creation-overlay-body") ?? document.body}>
            <div className="music-creation-overlay-body" data-canvas-no-zoom data-canvas-wheel-scroll>
                {content}
            </div>
        </ConfigProvider>
    );
    if (useModal)
        return (
            <>
                <span ref={triggerRef} className="music-creation-modal-trigger" onClick={() => onOpenChange(!open)}>
                    {children}
                </span>
                <AppModal
                    rootClassName={`plugin-music-generation music-creation-modal${skills ? " music-skills-modal" : ""}`}
                    open={open}
                    title={title}
                    closable={{ "aria-label": t("common.close") }}
                    onCancel={() => onOpenChange(false)}
                    focusable={{ focusTriggerAfterClose: false }}
                    afterClose={() => {
                        // A newly opened secondary dialog owns focus; never steal it back.
                        if (document.activeElement && document.activeElement !== document.body) return;
                        triggerRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
                    }}
                    footer={null}
                    centered
                    destroyOnHidden
                    width={mobile ? "calc(100vw - 24px)" : skills ? 820 : 760}
                >
                    {body}
                </AppModal>
            </>
        );
    return (
        <Popover open={open} onOpenChange={onOpenChange} trigger="click" placement="topLeft" arrow={false} destroyOnHidden rootClassName={`plugin-music-generation music-creation-popover${skills ? " music-skills-overlay" : ""}`} content={body}>
            {children}
        </Popover>
    );
}

export type MusicCreationControl = { id: string; label: string; content?: ReactNode; trigger?: ReactNode; inline?: ReactNode; disabled?: boolean; active?: boolean; onClick?: () => void };

export function MusicCreationControls({ items, open, onOpenChange, disabled }: { items: MusicCreationControl[]; open: string | null; onOpenChange: (id: string | null) => void; disabled: boolean }) {
    const { t } = useI18n();
    const narrow = useMusicNarrowScreen("(max-width: 1279px)");
    const button = (item: MusicCreationControl) => (
        <button
            type="button"
            className="music-island-pill-btn"
            disabled={disabled || item.disabled}
            data-active={(!disabled && !item.disabled && item.active) || undefined}
            aria-label={item.label}
            title={item.label}
            data-music-control={item.id}
            aria-expanded={item.content ? open === item.id : undefined}
            aria-haspopup={item.content ? "dialog" : undefined}
            onClick={item.content ? undefined : item.onClick}
        >
            {item.trigger ?? <span className="music-creation-control-label">{item.label}</span>}
        </button>
    );
    if (narrow)
        return (
            <MusicControlOverlay
                spacious
                title={t("music.creation_conditions")}
                open={open === "conditions"}
                onOpenChange={(next) => onOpenChange(next ? "conditions" : null)}
                content={
                    <div className="music-creation-conditions">
                        {items.map((item) => (
                            <section key={item.id} className="music-creation-condition">
                                <h3>{item.label}</h3>
                                {item.content ? <fieldset disabled={disabled || item.disabled}>{item.content}</fieldset> : button(item)}
                            </section>
                        ))}
                    </div>
                }
            >
                <button
                    type="button"
                    className="music-island-pill-btn"
                    data-music-control="conditions"
                    aria-label={t("music.creation_conditions")}
                    title={t("music.creation_conditions")}
                    aria-haspopup="dialog"
                    aria-expanded={open === "conditions"}
                    disabled={disabled}
                >
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    <span className="music-creation-control-label">{t("music.creation_conditions")}</span>
                </button>
            </MusicControlOverlay>
        );
    return (
        <div className="music-creation-controls">
            {items.map((item) =>
                item.inline ? (
                    <span key={item.id} className="music-creation-inline" title={item.label}>
                        {item.inline}
                    </span>
                ) : item.content ? (
                    <MusicControlOverlay
                        key={item.id}
                        spacious={item.id === "model" || item.id === "style" || item.id === "more"}
                        title={item.label}
                        open={open === item.id}
                        onOpenChange={(next) => onOpenChange(next ? item.id : null)}
                        content={item.content}
                    >
                        {button(item)}
                    </MusicControlOverlay>
                ) : (
                    <span key={item.id}>{button(item)}</span>
                ),
            )}
        </div>
    );
}
