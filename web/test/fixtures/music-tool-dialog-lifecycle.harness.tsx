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
    IS_REACT_ACT_ENVIRONMENT: true,
}))
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ConfigProvider } = await import("antd");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { MusicAdvancedDialog } = await import("../../src/supdance/plugins/music-generation/components/music-advanced-dialog");
const { useMusicStore } = await import("../../src/supdance/plugins/music-generation/stores/use-music-store");
const { useUserStore } = await import("../../src/stores/use-user-store");

// No model is fabricated or enabled: unavailable capabilities must never submit.
test("persistent dedicated dialog retains text on close, applies one explicit handoff, and remounts per account", async () => {
    useMusicStore.setState({ capabilities: [] });
    useUserStore.setState({ features: { ...useUserStore.getState().features, creditsEnabled: false } });
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let closed = 0;
    const render = async (open: boolean, seq = 1, lyrics = "Initial lyrics", userId = "owner-a") => {
        await act(async () =>
            root.render(
                <ConfigProvider theme={{ token: { motion: false } }}>
                    <QueryClientProvider client={queryClient}>
                        <MusicAdvancedDialog
                            key={userId}
                            userId={userId}
                            open={open}
                            dedicated
                            initialOp="remix"
                            preloadSeq={seq}
                            initialLyrics={lyrics}
                            onClose={() => {
                                closed++;
                            }}
                            onSubmitted={() => {
                                throw new Error("Unavailable model submitted");
                            }}
                        />
                    </QueryClientProvider>
                </ConfigProvider>,
            ),
        );
    };
    try {
        await render(true);
        expect(document.querySelector(".music-tool-pills")).toBeNull();
        const fields = () => document.querySelectorAll<HTMLTextAreaElement>(".music-advanced textarea");
        expect(fields()).toHaveLength(2);
        expect(fields()[1]?.value).toBe("Initial lyrics");
        await act(async () => {
            Object.getOwnPropertyDescriptor(dom.HTMLTextAreaElement.prototype, "value")?.set?.call(fields()[1], "Edited draft 🌙");
            fields()[1]?.dispatchEvent(new dom.Event("input", { bubbles: true }));
        });
        expect(document.querySelector(".music-tool-footer")).toBeNull();
        await act(async () => document.querySelector<HTMLButtonElement>(".ant-modal-close")?.click());
        expect(closed).toBe(1);
        await render(false);
        await render(true);
        expect(fields()[1]?.value).toBe("Edited draft 🌙");
        await render(true, 2, "New track handoff");
        expect(fields()[1]?.value).toBe("New track handoff");
        await render(false, 2, "Should not overwrite same sequence");
        await render(true, 2, "Should not overwrite same sequence");
        expect(fields()[1]?.value).toBe("New track handoff");
        await render(true, 1, "Other account", "owner-b");
        expect(fields()[1]?.value).toBe("Other account");
        expect(document.querySelector('[role="dialog"]')?.closest(".plugin-music-generation")).not.toBeNull();
    } finally {
        await act(async () => root.unmount());
        queryClient.clear();
        container.remove();
    }
});

afterAll(() => dom.happyDOM.abort());
