import { describe, expect, test } from "bun:test";

import { createMusicCreationLocation, readMusicCreationIntent } from "../src/supdance/plugins/music-generation/services/music-creation-route";

describe("music creation route intent", () => {
    test.each(["song", "instrumental"] as const)("round trips %s through URL and state without any generation inputs", (intent) => {
        const location = createMusicCreationLocation(intent);
        expect(location).toEqual({
            pathname: "/toolbox/music",
            search: `?intent=${intent}`,
            state: { musicCreationIntent: intent },
        });
        expect(readMusicCreationIntent(location.search)).toBe(intent);
        expect(readMusicCreationIntent("", location.state)).toBe(intent);
        expect(readMusicCreationIntent(location.search, location.state)).toBe(intent);
    });

    test("explicit query wins over stale state", () => {
        expect(readMusicCreationIntent("?intent=instrumental", { musicCreationIntent: "song" })).toBe("instrumental");
        expect(readMusicCreationIntent("?intent=song&discovery=video", { musicCreationIntent: "instrumental" })).toBe("song");
    });

    test.each(["?intent=", "?intent=video", "?intent=SONG", "?intent=song&intent=instrumental", "?intent=song&intent=song"])("rejects malformed or ambiguous query %s without stale-state fallback", (search) =>
        expect(readMusicCreationIntent(search, { musicCreationIntent: "song" })).toBeNull(),
    );

    test.each([undefined, null, false, "song", [], {}, { musicCreationIntent: "video" }, { musicCreationIntent: { mode: "song" } }].map((state) => ({ state })))("rejects invalid state %#", ({ state }) =>
        expect(readMusicCreationIntent("?other=1", state)).toBeNull(),
    );

    test("ignores source-model/prompt and never treats legacy discovery video backfill as music intent", () => {
        const state = { discoveryBackfill: { mode: "video", seed: { prompt: "camera pan", model: "video-only" } } };
        expect(readMusicCreationIntent("?mode=music&model=video-only&prompt=camera", state)).toBeNull();
        expect(readMusicCreationIntent("?intent=song&model=video-only&prompt=camera", state)).toBe("song");
    });
});
