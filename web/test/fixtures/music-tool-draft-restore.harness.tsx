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
const { writeMusicToolDraft, readMusicToolDraft } = await import("../../src/supdance/plugins/music-generation/services/music-tool-drafts");

// Real component lifecycle: a full unmount/remount is what a route change does.
test("tool draft survives a route change without restoring consent", async () => {
    useMusicStore.setState({ capabilities: [] });
    useUserStore.setState({ features: { ...useUserStore.getState().features, creditsEnabled: false } });
    dom.localStorage.clear();
    const container = document.createElement("div");
    document.body.append(container);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const mount = async (userId: string, operation: "remix" | "stems" = "remix") => {
        // The dialog intentionally refuses to persist for an account the session does not own.
        useUserStore.setState({ user: { id: userId, username: userId, displayName: userId } });
        const root = createRoot(container);
        await act(async () =>
            root.render(
                <ConfigProvider theme={{ token: { motion: false } }}>
                    <QueryClientProvider client={queryClient}>
                        <MusicAdvancedDialog userId={userId} open dedicated initialOp={operation} onClose={() => {}} onSubmitted={() => {}} />
                    </QueryClientProvider>
                </ConfigProvider>,
            ),
        );
        return root;
    };
    const unmount = async (root: ReturnType<typeof createRoot>) => {
        await act(async () => root.unmount());
        container.replaceChildren();
    };
    const lyricsField = () => document.querySelectorAll<HTMLTextAreaElement>(".music-advanced textarea")[1];
    const rightsBox = () => document.querySelector<HTMLInputElement>(".music-tool-rights input");

    try {
        // 1. Seed storage the way a previous visit would have left it.
        writeMusicToolDraft("route-user", "remix", { lyrics: "Words from the previous route", prompt: "", start: "0", end: "5", modelId: "" });
        // Even a tampered record with rights=true must not come back as a grant.
        const raw = JSON.parse(dom.localStorage.getItem("supdance:music:tool-drafts:route-user") || "{}");
        raw.remix.rights = true;
        dom.localStorage.setItem("supdance:music:tool-drafts:route-user", JSON.stringify(raw));

        // 2. Fresh mount, as after navigating away and back.
        let root = await mount("route-user");
        expect(lyricsField()?.value).toBe("Words from the previous route");
        expect(rightsBox()?.checked).toBe(false);

        // 3. Editing is written back for the next route change.
        await act(async () => {
            Object.getOwnPropertyDescriptor(dom.HTMLTextAreaElement.prototype, "value")?.set?.call(lyricsField(), "Edited after restore");
            lyricsField()?.dispatchEvent(new dom.Event("input", { bubbles: true }));
        });
        dom.dispatchEvent(new dom.Event("pagehide"));
        expect(readMusicToolDraft("route-user", "remix")?.lyrics).toBe("Edited after restore");
        await unmount(root);

        // 4. Another account must not see it.
        root = await mount("other-route-user");
        expect(lyricsField()?.value ?? "").toBe("");
        await unmount(root);

        // 5. Expired draft is gone, so nothing is silently reused.
        dom.localStorage.clear();
        root = await mount("route-user");
        expect(lyricsField()?.value ?? "").toBe("");
        expect(rightsBox()?.checked).toBe(false);
        await unmount(root);
    } finally {
        queryClient.clear();
        container.remove();
        dom.localStorage.clear();
    }
});

afterAll(() => dom.happyDOM.abort());
