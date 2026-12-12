import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/toolbox/music" });
for (const [key, value] of Object.entries({
    window: dom,
    document: dom.document,
    navigator: dom.navigator,
    localStorage: dom.localStorage,
    HTMLElement: dom.HTMLElement,
    HTMLBodyElement: dom.HTMLBodyElement,
    HTMLHtmlElement: dom.HTMLHtmlElement,
    Element: dom.Element,
    Node: dom.Node,
    SVGElement: dom.SVGElement,
    ShadowRoot: dom.ShadowRoot,
    MutationObserver: dom.MutationObserver,
    getComputedStyle: dom.getComputedStyle.bind(dom),
    ResizeObserver: dom.ResizeObserver,
    requestAnimationFrame: dom.requestAnimationFrame.bind(dom),
    cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom),
    IS_REACT_ACT_ENVIRONMENT: true,
}))
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });

const { act, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ConfigProvider } = await import("antd");
const { LyricsEditor } = await import("../../src/supdance/plugins/music-generation/components/lyrics-editor");
const { useI18n } = await import("../../src/supdance/plugins/i18n");
const { ApiError } = await import("../../src/services/api/request");
type LyricAIRequest = import("../../src/supdance/plugins/music-generation/services/lyrics-ai").LyricAIRequest;
type LyricAIJob = import("../../src/supdance/plugins/music-generation/services/lyrics-ai").LyricAIJob;

const original = "[Verse 1]\n原词不变\n\n[Chorus]\n灯一直亮着";
const generated = "[Verse 2]\n风把雪送到门前";

async function withEditor(
    check: (editor: { container: HTMLElement; label: (key: string) => string; requests: LyricAIRequest[]; result: ReturnType<typeof Promise.withResolvers<string>>; cancel: ReturnType<typeof Promise.withResolvers<void>> }) => Promise<void>,
) {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const requests: LyricAIRequest[] = [];
    const result = Promise.withResolvers<string>();
    const cancel = Promise.withResolvers<void>();
    let label = (key: string) => key;
    function Editor() {
        const [value, setValue] = useState(original);
        label = useI18n().t;
        const onAIAction = (request: LyricAIRequest): LyricAIJob => {
            requests.push(request);
            return { result: result.promise, cancel: () => cancel.promise };
        };
        return <LyricsEditor value={value} onChange={setValue} maxChars={1000} onAIAction={onAIAction} />;
    }
    try {
        await act(async () =>
            root.render(
                <ConfigProvider theme={{ token: { motion: false } }}>
                    <Editor />
                </ConfigProvider>,
            ),
        );
        await check({ container, label, requests, result, cancel });
    } finally {
        await act(async () => root.unmount());
        container.remove();
    }
}

function button(scope: ParentNode, label: string) {
    const found = Array.from(scope.querySelectorAll("button")).find((item) => item.textContent?.replace(/\s/g, "") === label.replace(/\s/g, ""));
    if (!found) throw new Error(`Missing button: ${label}`);
    return found;
}

function workspace() {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error("Lyrics workspace is missing");
    return dialog;
}

test("confirming IME candidates never starts an AI lyrics request", async () => {
    await withEditor(async ({ container, requests }) => {
        const input = container.querySelector(".music-lyrics-ai-row input")!;
        await act(async () => {
            const composing = new dom.KeyboardEvent("keydown", { key: "Enter", bubbles: true });
            Object.defineProperty(composing, "isComposing", { value: true });
            input.dispatchEvent(composing);
        });
        expect(requests).toHaveLength(0);
        await act(async () => {
            input.dispatchEvent(new dom.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        });
        expect(requests).toHaveLength(1);
    });
});

test("closing the expanded editor keeps the original request alive and appends its result once", async () => {
    await withEditor(async ({ container, label, requests, result }) => {
        await act(async () => button(container, label("music.lyric_workspace_open")).click());
        await act(async () => button(workspace(), label("music.lyric_ai_continue")).click());
        expect(requests.map((request) => request.action)).toEqual(["continue"]);
        await act(async () => button(workspace(), label("music.lyric_workspace_done")).click());
        expect(requests[0]?.signal.aborted).toBe(false);
        await act(async () => result.resolve(generated));
        expect(container.querySelector("textarea")?.value).toBe(`${original}\n${generated}\n`);
        expect(container.textContent).toContain(label("music.lyric_ai_inserted"));
    });
});

test("a rejected cancellation leaves the task running, warns about credits and accepts the completion", async () => {
    await withEditor(async ({ container, label, requests, cancel, result }) => {
        await act(async () => button(container, label("music.lyric_ai_continue")).click());
        await act(async () => button(container, label("common.cancel")).click());
        await act(async () => cancel.reject(new ApiError("third party request already submitted", { status: 400, reason: "invalid_argument" })));
        expect(container.querySelector('[role="alert"]')?.textContent).toBe(label("music.lyric_ai_cancel_rejected"));
        expect(button(container, label("music.lyric_ai_continue")).disabled).toBe(true);
        expect(requests[0]?.signal.aborted).toBe(false);
        expect(container.querySelector("textarea")?.value).toBe(original);

        await act(async () => result.resolve(generated));
        expect(container.querySelector("textarea")?.value).toBe(`${original}\n${generated}\n`);
        expect(container.textContent).toContain(label("music.lyric_ai_inserted"));
        expect(button(container, label("music.lyric_ai_continue")).disabled).toBe(false);
        expect(requests).toHaveLength(1);
    });
});

afterAll(() => dom.happyDOM.abort());
