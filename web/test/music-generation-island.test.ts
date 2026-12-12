import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BUILTIN_I18N_ENTRIES, loadAllLocalePacks } from "../src/supdance/plugins/i18n/locales";
import { musicIslandDefinitions } from "../src/supdance/plugins/i18n/locales/music-island";
import { LyricsIsland } from "../src/supdance/plugins/music-generation/components/lyrics-editor";
import { MusicCreationControls } from "../src/supdance/plugins/music-generation/components/music-creation-controls";
import type { ModelCapabilities } from "../src/supdance/plugins/music-generation/services/music-api";
import {
    MUSIC_ISLAND_MODES,
    MUSIC_PRIMARY_MODES,
    MUSIC_TOOL_MODES,
    MUSIC_ISLAND_MODE_CONFIGS,
    allowsCustomStyleInput,
    availableCapabilitiesForIslandMode,
    buildMusicToolRequest,
    canUseSkillsForMode,
    isToolIslandMode,
    islandModeForTask,
    matchingCapabilitiesForIslandMode,
    resolveCoverSelectionForMode,
    resolveStylePreloadFromTask,
} from "../src/supdance/plugins/music-generation/services/music-island-modes";
import type { MusicSource } from "../src/supdance/plugins/music-generation/services/music-tools";

function makeCap(overrides: Partial<ModelCapabilities>): ModelCapabilities {
    return {
        id: "ch1::model",
        name: "Test Model",
        version: "1.0",
        modes: ["simple", "custom"],
        minDuration: 30,
        maxDuration: 240,
        formats: ["mp3"],
        maxPromptChars: 1500,
        maxLyricsChars: 3000,
        costPerSecondMicrocredits: 0,
        stemSeparation: false,
        available: true,
        ...overrides,
    };
}

describe("music generation island modes & backend constraints", () => {
    test("partitions three composer modes from five dedicated audio tool entrances", () => {
        expect([...MUSIC_PRIMARY_MODES]).toEqual(["simple", "custom", "instrumental"]);
        expect([...MUSIC_TOOL_MODES]).toEqual(["remix", "persona", "stems", "reference", "region"]);
        expect([...MUSIC_PRIMARY_MODES, ...MUSIC_TOOL_MODES]).toEqual([...MUSIC_ISLAND_MODES]);
        const island = readFileSync(resolve(import.meta.dir, "../src/supdance/plugins/music-generation/components/music-generation-island.tsx"), "utf8");
        expect(island).toContain("MUSIC_PRIMARY_MODES.map");
        expect(island).toContain("MUSIC_TOOL_MODES.map");
        expect(island).toContain("<MusicAdvancedDialog");
        expect(island).not.toContain("submitMusicTask");
        expect(island).not.toContain("advancedSubmission");
        expect(island).not.toContain("toolQuoteQuery");
        const guard = island.indexOf("loadingCaps || (userId && draftLoadedSeq === 0)");
        expect(guard).toBeGreaterThan(0);
        expect(guard).toBeLessThan(island.indexOf("lastPreloadSeqRef.current = preload.seq"));
    });
    test("exposes strictly the 8 real backend-supported modes with no fabricated beat mode", () => {
        expect([...MUSIC_ISLAND_MODES]).toEqual(["simple", "custom", "instrumental", "remix", "persona", "stems", "reference", "region"]);
        expect((MUSIC_ISLAND_MODES as readonly string[]).includes("beat")).toBe(false);
        expect((MUSIC_ISLAND_MODES as readonly string[]).includes("make_a_beat")).toBe(false);
    });

    test("filters capabilities truthfully per mode and returns empty when unconfigured", () => {
        const caps: ModelCapabilities[] = [
            makeCap({ id: "ch::suno", modes: ["simple"], instrumentalSupported: true, available: true }),
            makeCap({ id: "ch::mureka", modes: ["custom"], lyricsSupported: true, styleSupported: true, available: true }),
            makeCap({ id: "ch::volc", modes: ["simple", "custom"], lyricsSupported: true, instrumentalSupported: false, available: true }),
            makeCap({ id: "ch::offline", modes: ["simple"], instrumentalSupported: true, available: false }),
            makeCap({ id: "ch::remix", modes: ["custom"], operations: ["remix"], available: true }),
            makeCap({ id: "ch::stems-off", modes: ["custom"], operations: ["stems"], available: false }),
        ];

        expect(availableCapabilitiesForIslandMode(caps, "simple").map((c) => c.id)).toEqual(["ch::suno", "ch::volc"]);
        expect(availableCapabilitiesForIslandMode(caps, "custom").map((c) => c.id)).toEqual(["ch::mureka", "ch::volc"]);
        expect(availableCapabilitiesForIslandMode(caps, "instrumental").map((c) => c.id)).toEqual(["ch::suno"]);
        expect(matchingCapabilitiesForIslandMode(caps, "instrumental").map((c) => c.id)).toEqual(["ch::suno", "ch::offline"]);

        expect(availableCapabilitiesForIslandMode(caps, "remix").map((c) => c.id)).toEqual(["ch::remix"]);
        expect(availableCapabilitiesForIslandMode(caps, "stems")).toEqual([]);
        expect(availableCapabilitiesForIslandMode(caps, "persona")).toEqual([]);
        expect(availableCapabilitiesForIslandMode(caps, "reference")).toEqual([]);
        expect(availableCapabilitiesForIslandMode(caps, "region")).toEqual([]);
        expect(availableCapabilitiesForIslandMode([], "simple")).toEqual([]);
    });

    test("forbids AI cover art selection whenever operation != '' (tool modes)", () => {
        const cover = { model: "cover-ch::flux", quotedMicrocredits: 500_000 };
        for (const mode of MUSIC_ISLAND_MODES) {
            const resolved = resolveCoverSelectionForMode(mode, cover);
            if (isToolIslandMode(mode)) {
                expect(MUSIC_ISLAND_MODE_CONFIGS[mode].allowsCover).toBe(false);
                expect(resolved).toBeUndefined();
            } else {
                expect(MUSIC_ISLAND_MODE_CONFIGS[mode].allowsCover).toBe(true);
                expect(resolved).toEqual(cover);
            }
        }
    });

    test("builds backend-valid mureka-music-tools payloads for all 5 tool operations", () => {
        const source: MusicSource = { id: "res-123", title: "Demo Track", durationMs: 60_000, mimeType: "audio/mpeg", size: 2_000_000 };

        const remix = buildMusicToolRequest({
            modelId: "m::remix",
            operation: "remix",
            source,
            operationLabel: "Remix",
            quotedMicrocredits: 1_000_000,
            prompt: "  synthwave club  ",
            lyrics: "  [Chorus]\nShine bright  ",
            startMs: 0,
            endMs: 10_000,
        });
        expect(remix).toEqual({
            model: "m::remix",
            operation: "remix",
            mode: "custom",
            title: "Demo Track · Remix",
            sourceResourceId: "res-123",
            quotedMicrocredits: 1_000_000,
            prompt: "synthwave club",
            lyrics: "[Chorus]\nShine bright",
        });
        expect("cover" in remix).toBe(false);
        expect("songLanguage" in remix).toBe(false);
        expect("instrumental" in remix).toBe(false);
        expect("duration" in remix).toBe(false);
        expect("editStartMs" in remix).toBe(false);

        const stems = buildMusicToolRequest({
            modelId: "m::stems",
            operation: "stems",
            source,
            operationLabel: "Stems",
            quotedMicrocredits: 500_000,
            prompt: "ignored",
            lyrics: "ignored",
            startMs: 0,
            endMs: 0,
        });
        expect(stems.prompt).toBe("");
        expect("lyrics" in stems).toBe(false);
        expect(stems.mode).toBe("custom");

        const reference = buildMusicToolRequest({
            modelId: "m::ref",
            operation: "reference",
            source,
            operationLabel: "Reference",
            quotedMicrocredits: 800_000,
            prompt: "ignored",
            lyrics: "New lines",
            startMs: 0,
            endMs: 0,
        });
        expect(reference.prompt).toBe("");
        expect(reference.lyrics).toBe("New lines");

        const region = buildMusicToolRequest({
            modelId: "m::region",
            operation: "region",
            source,
            operationLabel: "Region",
            quotedMicrocredits: 900_000,
            prompt: "ignored",
            lyrics: "Rewrite lines",
            startMs: 5000,
            endMs: 12000,
        });
        expect(region.prompt).toBe("");
        expect(region.lyrics).toBe("Rewrite lines");
        expect(region.editStartMs).toBe(5000);
        expect(region.editEndMs).toBe(12000);
    });

    test("maps existing tasks back to the right standard island mode", () => {
        expect(islandModeForTask({ mode: "simple", instrumental: false })).toBe("simple");
        expect(islandModeForTask({ mode: "custom", instrumental: false })).toBe("custom");
        expect(islandModeForTask({ mode: "simple", instrumental: true })).toBe("instrumental");
        expect(islandModeForTask({ mode: "custom", instrumental: true })).toBe("instrumental");
    });

    test("guards custom-mode style input & skills against invisible writes when model disables styleSupported", () => {
        // Unconfigured (no selected model): keep custom style input visible & skills usable
        expect(allowsCustomStyleInput(undefined)).toBe(true);
        expect(canUseSkillsForMode("custom", undefined)).toBe(true);

        // Configured model with styleSupported=false (e.g., Volcengine v5.0): disable custom skills/style
        const noStyle = makeCap({ id: "ch::volc", modes: ["simple", "custom"], styleSupported: false });
        expect(allowsCustomStyleInput(noStyle)).toBe(false);
        expect(canUseSkillsForMode("custom", noStyle)).toBe(false);
        expect(canUseSkillsForMode("simple", noStyle)).toBe(true);

        // Configured model with styleSupported=true (e.g., Mureka / MiniMax): enable custom skills/style
        const withStyle = makeCap({ id: "ch::mureka", modes: ["custom"], styleSupported: true });
        expect(allowsCustomStyleInput(withStyle)).toBe(true);
        expect(canUseSkillsForMode("custom", withStyle)).toBe(true);

        // Tool modes: only remix & persona allow skills
        expect(canUseSkillsForMode("remix")).toBe(true);
        expect(canUseSkillsForMode("persona")).toBe(true);
        expect(canUseSkillsForMode("stems")).toBe(false);
        expect(canUseSkillsForMode("reference")).toBe(false);
        expect(canUseSkillsForMode("region")).toBe(false);
    });

    test("preloads existing task styles cleanly including custom+instrumental and tool-originated tasks", () => {
        const caps: ModelCapabilities[] = [
            makeCap({ id: "ch1::suno", modelKey: "suno", modes: ["simple"], instrumentalSupported: true, available: true }),
            makeCap({ id: "ch1::minimax", modelKey: "minimax", modes: ["simple", "custom"], instrumentalSupported: true, styleSupported: true, available: true }),
            makeCap({ id: "ch2::mureka-remix", modelKey: "mureka/remix", modes: ["custom"], operations: ["remix"], available: true }),
        ];

        // Custom + instrumental task whose style lives in tags and prompt is empty
        const customInst = resolveStylePreloadFromTask({ model: "minimax", mode: "custom", instrumental: true, prompt: "", lyrics: "", title: "Rain Piano", tags: "Solo piano, 76 BPM", songLanguage: "" }, caps);
        expect(customInst.targetMode).toBe("instrumental");
        expect(customInst.draftMode).toBe("simple");
        expect(customInst.instrumental).toBe(true);
        expect(customInst.modelId).toBe("ch1::minimax");
        expect(customInst.prompt).toBe("Solo piano, 76 BPM");

        // Tool-originated task must never bind a tool capability into standard draft.model
        const fromTool = resolveStylePreloadFromTask({ model: "mureka/remix", mode: "custom", instrumental: false, prompt: "Synthwave remix", lyrics: "[Chorus]\nFly", title: "Remix Demo", tags: "", songLanguage: "" }, caps);
        expect(fromTool.targetMode).toBe("custom");
        expect(fromTool.modelId).toBeUndefined();
        expect(fromTool.styleField).toBe("tags");
        expect(fromTool.styleValue).toBe("Synthwave remix");
    });

    test("all music island i18n keys provide complete 8-language translations", () => {
        expect(musicIslandDefinitions.length).toBeGreaterThanOrEqual(25);
        for (const row of musicIslandDefinitions) {
            const [key, ...translations] = row;
            expect(key.length).toBeGreaterThan(0);
            expect(translations).toHaveLength(8);
            for (const text of translations) {
                expect(text.trim().length).toBeGreaterThan(0);
            }
        }
    });

    test("island and workbench source contain zero mock audio or fake preview fallback references", () => {
        const islandSource = readFileSync(resolve(import.meta.dir, "../src/supdance/plugins/music-generation/components/music-generation-island.tsx"), "utf8");
        expect(islandSource.includes("preview-audio")).toBe(false);
        expect(islandSource.includes("demo-content")).toBe(false);
        expect(existsSync(resolve(import.meta.dir, "../src/supdance/music-discovery/utils/preview-audio.ts"))).toBe(false);
    });

    test("never renders data-active on disabled creation pills and gates CSS :not(:disabled)", () => {
        const originalMatchMedia = globalThis.matchMedia;
        if (typeof globalThis.window === "undefined") {
            (globalThis as unknown as { matchMedia?: unknown }).matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} });
        }
        try {
            const html = renderToStaticMarkup(
                React.createElement(MusicCreationControls, {
                    open: null,
                    onOpenChange: () => {},
                    disabled: false,
                    items: [
                        { id: "style", label: "Style", disabled: true, active: true, onClick: () => {} },
                        { id: "lyrics", label: "Lyrics", disabled: true, active: true, onClick: () => {} },
                        { id: "language", label: "Language", disabled: false, active: true, onClick: () => {} },
                    ],
                }),
            );
            expect(html).toContain('data-music-control="style"');
            expect(html).not.toMatch(/data-music-control="style"[^>]*data-active/);
            expect(html).not.toMatch(/data-music-control="lyrics"[^>]*data-active/);
            expect(html).toMatch(/data-active="true"[^>]*data-music-control="language"/);

            const allDisabledHtml = renderToStaticMarkup(
                React.createElement(MusicCreationControls, {
                    open: null,
                    onOpenChange: () => {},
                    disabled: true,
                    items: [{ id: "language", label: "Language", disabled: false, active: true, onClick: () => {} }],
                }),
            );
            expect(allDisabledHtml).not.toContain('data-active="true"');
        } finally {
            if (originalMatchMedia === undefined) {
                delete (globalThis as unknown as { matchMedia?: unknown }).matchMedia;
            } else {
                (globalThis as unknown as { matchMedia?: unknown }).matchMedia = originalMatchMedia;
            }
        }

        const islandSource = readFileSync(resolve(import.meta.dir, "../src/supdance/plugins/music-generation/components/music-generation-island.tsx"), "utf8");
        expect(islandSource).toContain("active: styleSupported && Boolean(draft[styleField].trim())");
        expect(islandSource).toContain("active: lyricsSupported && Boolean(draft.lyrics.trim())");
        expect(islandSource).toContain("active: Boolean(selectedStandard?.styleSupported) && Boolean(draft.songLanguage.trim())");
        expect(islandSource).toContain("active: modeConfig.allowsCover && Boolean(availableCover || includeCover) && includeCover");

        const cssSource = readFileSync(resolve(import.meta.dir, "../src/supdance/plugins/music-generation/styles/music-island.css"), "utf8");
        expect(cssSource).toContain('.music-island-pill-btn:not(:disabled)[aria-expanded="true"]');
        expect(cssSource).toContain('.music-island-pill-btn:not(:disabled)[data-active="true"]');
    });

    test("gives the + trigger and WandSparkles builder distinct semantic 8-locale aria-labels", async () => {
        await loadAllLocalePacks();
        const islandSource = readFileSync(resolve(import.meta.dir, "../src/supdance/plugins/music-generation/components/music-generation-island.tsx"), "utf8");
        expect(islandSource).toContain('className="music-island-plus-btn"');
        expect(islandSource).toContain('aria-label={t("music.island_insert_menu")}');
        expect(islandSource).toContain('className="music-island-sparkle-btn"');
        expect(islandSource).toContain('aria-label={t("music.prompt_builder")}');

        const insertEntry = BUILTIN_I18N_ENTRIES.find((entry) => entry.key === "music.island_insert_menu");
        const builderEntry = BUILTIN_I18N_ENTRIES.find((entry) => entry.key === "music.prompt_builder");
        expect(insertEntry).toBeDefined();
        expect(builderEntry).toBeDefined();
        for (const locale of ["zh-CN", "en-US", "zh-TW", "ja-JP", "ko-KR", "es-ES", "fr-FR", "de-DE"] as const) {
            const insertText = insertEntry!.translations[locale]?.trim() ?? "";
            const builderText = builderEntry!.translations[locale]?.trim() ?? "";
            expect(insertText.length).toBeGreaterThan(0);
            expect(builderText.length).toBeGreaterThan(0);
            expect(insertText).not.toBe(builderText);
        }
    });

    test("places lyrics counter inline in card-head only when inlineCounter is enabled and avoids hardcoded 56px prompt height", () => {
        const inlineHtml = renderToStaticMarkup(
            React.createElement(LyricsIsland, {
                value: "line 1",
                onChange: () => {},
                maxChars: 3000,
                inlineCounter: true,
                showHeading: false,
            }),
        );
        expect(inlineHtml).toContain('<span class="music-lyrics-count">6 / 3000</span>');
        expect(inlineHtml).not.toContain('<p class="music-lyrics-count">');

        const defaultHtml = renderToStaticMarkup(
            React.createElement(LyricsIsland, {
                value: "line 1",
                onChange: () => {},
                maxChars: 3000,
                showHeading: false,
            }),
        );
        expect(defaultHtml).toContain('<p class="music-lyrics-count">6 / 3000</p>');
        expect(defaultHtml).not.toContain('<span class="music-lyrics-count">');

        const cssSource = readFileSync(resolve(import.meta.dir, "../src/supdance/plugins/music-generation/styles/music-island.css"), "utf8");
        expect(cssSource).toContain("--music-island-height: 180px;");
        expect(cssSource).toContain("--music-island-height: 216px;");
        expect(cssSource).toContain("height: auto;\n    min-height: 68px;\n    max-height: none;");
        expect(cssSource).not.toContain("height: 56px;\n    min-height: 56px;\n    max-height: 56px;");
    });

    test("mode switching uses the home creation island shared-layout indicator", () => {
        const islandSource = readFileSync(resolve(import.meta.dir, "../src/supdance/plugins/music-generation/components/music-generation-island.tsx"), "utf8");
        expect(islandSource).toContain("aceternityMotion.spring.dock");
        expect(islandSource).toContain('layoutId="music-mode-indicator"');
        const cssSource = readFileSync(resolve(import.meta.dir, "../src/supdance/plugins/music-generation/styles/music-island.css"), "utf8");
        expect(cssSource).toContain("height: 44px;");
        expect(cssSource).toContain(".plugin-music-generation .music-mode-indicator {");
    });
});
