import { describe, expect, test } from "bun:test";
import { filterStyleTemplates, styleTemplates } from "../src/supdance/plugins/music-generation/components/composer-patterns";
import { musicIslandDefinitions } from "../src/supdance/plugins/i18n/locales/music-island";

const labels: Record<string, string> = {
    "music.pattern_rain": "Moonlit Rain",
    "music.pattern_rain_style": "Gentle Piano Strings",
    "music.genre_score": "Film Score",
    "music.use_screen": "Cinema",
    "music.pattern_signal": "Signal",
    "music.pattern_signal_style": "Electronic Pulse",
};
const t = (key: string) => labels[key] ?? key;

describe("shared music skill catalog search", () => {
    test("keeps the real catalog order without filters", () => {
        expect(filterStyleTemplates({ t })).toEqual([...styleTemplates]);
    });
    test("matches localized name, description, genre, use and tempo with all query terms", () => {
        for (const query of ["MOONLIT piano", "film cinema 76", "gentle strings"]) {
            expect(filterStyleTemplates({ t, locale: "en-US", query }).map((item) => item.id)).toEqual(["rain"]);
        }
        expect(filterStyleTemplates({ t, query: "Moonlit electronic" })).toEqual([]);
    });
    test("combines genre and use without inventing templates", () => {
        const result = filterStyleTemplates({ t, genre: "electro", use: "stage" });
        expect(result.map((item) => item.id)).toEqual(["skyline"]);
        expect(filterStyleTemplates({ t, genre: "electro", use: "screen" })).toEqual([]);
        expect(filterStyleTemplates({ t, query: "   \n  " })).toHaveLength(styleTemplates.length);
    });
    test("supports CJK multi-term filtering and produces an honest empty result", () => {
        const localize = (key: string) => (key === "music.pattern_rain" ? "雨夜钢琴" : key === "music.pattern_rain_style" ? "温柔 叙事" : key);
        expect(filterStyleTemplates({ t: localize, locale: "zh-CN", query: "钢琴 叙事" }).map((item) => item.id)).toEqual(["rain"]);
        expect(filterStyleTemplates({ t, query: "a template that does not exist" })).toEqual([]);
    });
    test("new creation settings copy is present in all eight languages", () => {
        const keys = ["creation_conditions", "creation_more", "creation_language_custom", "creation_model_incompatible", "creation_native_duration", "creation_lyrics_unavailable"];
        for (const key of keys) {
            const definition = musicIslandDefinitions.find(([id]) => id === key);
            expect(definition?.slice(1)).toHaveLength(8);
            expect(definition?.slice(1).every((value) => value.trim().length > 0)).toBe(true);
        }
    });
});
