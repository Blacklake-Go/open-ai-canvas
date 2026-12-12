/** Offline loopback API for music browser checks. DEV_PREVIEW_ADMIN=1 enables the isolated test user. */
const port = Number(process.argv[2] || 8787);

const FEATURES = {
    welcomeEnabled: false,
    shortDramaEnabled: true,
    taskCenterEnabled: true,
    creditsEnabled: true,
    teamsEnabled: false,
    customChannelsEnabled: false,
    frontendModelsEnabled: true,
    pluginCenterEnabled: true,
    systemPluginsVisibleToUsers: true,
    inspirationSourcesVisible: true,
    imageWorkbenchEnabled: true,
    videoWorkbenchEnabled: true,
    ecommerceEnabled: false,
    ecommerceVideoEnabled: false,
};

/**
 * Anonymous appearance: the shape `getPublicAppearance` expects. Empty slots
 * mean "use the built-in default theme", which is exactly the stock look.
 */
const APPEARANCE = {
    appearance: {
        brandName: "",
        logoSlot: "",
        faviconSlot: "",
        loginBackgroundSlot: "",
        heroBackgroundSlot: "",
        assetVersion: "",
        updatedAt: "",
        themePack: "",
        customCss: "",
        announcementBar: "",
        agentAvatarSlot: "",
    },
};

const ok = (data) => ({ code: 0, data, msg: "" });

/**
 * Dev-only admin session.
 *
 * Set DEV_PREVIEW_ADMIN=1 to sign the local preview in as a mock administrator so
 * the admin panels can be inspected. This is a local mock identity, never a way
 * to authenticate against a real deployment: the flag is off by default and the
 * production build does not include this file.
 */
const DEV_ADMIN = process.env.DEV_PREVIEW_ADMIN === "1";
const adminUser = DEV_ADMIN
    ? {
          id: "dev-preview-admin",
          username: "preview-admin",
          displayName: "Preview Admin",
          role: "admin",
          status: "active",
          createdAt: new Date("2026-01-01").toISOString(),
      }
    : null;

// Music showcase seed: the twelve real style-preview recordings that ship with the
// app. Keys use the `builtin:` scheme so the frontend resolves the actual file.
const SHOWCASE_AUDIO = ["rain", "signal", "amber", "station", "lamp", "jade", "street", "wind", "orbit", "paper", "window", "skyline"];
const SHOWCASE_TITLES = {
    rain: "雨幕配乐",
    signal: "信号脉冲",
    amber: "琥珀爵士",
    station: "站台叙事",
    lamp: "灯下慢歌",
    jade: "青玉国风",
    street: "街角律动",
    wind: "疾风摇滚",
    orbit: "轨道氛围",
    paper: "纸页民谣",
    window: "窗前节拍",
    skyline: "天际电音",
};
const SHOWCASE_TRACKS = SHOWCASE_AUDIO.map((id, index) => ({
    id: `builtin-${id}`,
    title: SHOWCASE_TITLES[id],
    artist: "SupDance 内置曲库",
    audioKey: `builtin:${id}`,
    coverKey: "",
    lyrics: "",
    durationMs: 0,
    useCase: index % 3 === 0 ? "short-drama" : index % 3 === 1 ? "ad" : "mv",
    albumId: index < 6 ? "album-score" : "album-stage",
}));
const SHOWCASE = {
    banners: [
        { id: "banner-song", title: "把灵感写成一首歌", caption: "描述风格或填写歌词，选择可用模型后确认再生成。", coverKey: "", targetModel: "", intent: "song", enabled: true },
        { id: "banner-score", title: "为你的故事创作配乐", caption: "从情绪、节奏与乐器出发，用支持纯音乐的可用模型创作无人声配乐。", coverKey: "", targetModel: "", intent: "instrumental", enabled: true },
    ],
    albums: [
        { id: "album-score", title: "配乐灵感", subtitle: "按场景与情绪整理的纯音乐", coverKey: "", trackIds: SHOWCASE_TRACKS.slice(0, 6).map((t) => t.id) },
        { id: "album-stage", title: "舞台与律动", subtitle: "节奏更强的舞台向曲目", coverKey: "", trackIds: SHOWCASE_TRACKS.slice(6).map((t) => t.id) },
    ],
    tracks: SHOWCASE_TRACKS,
};

const pluginId = "supdance-music-generation";
const routes = {
    "GET /api/plugins/supdance/status": () => ok({ [pluginId]: true }),
    "GET /api/plugins/status": () => ok({ statuses: { [pluginId]: "enabled" }, states: { [pluginId]: { pluginId, platformAvailable: true, userEnabled: true, effectiveEnabled: true } } }),
    "GET /api/public/inspirations/feed": () => ok({ enabled: false, entries: [], categories: {} }),
    "GET /api/auth/session": () =>
        ok({
            user: adminUser,
            features: FEATURES,
            referralAvailable: false,
            userGroup: null,
        }),
    "GET /api/features": () => ok({ features: FEATURES }),
    "GET /api/public/workspace-tools": () => ok({ features: FEATURES }),
    "GET /api/public/appearance": () => ok(APPEARANCE),
    // No channels are configured locally, so the catalog is empty rather than
    // missing: the page must render without any model being selectable.
    "GET /api/model-catalog": () => ok({ source: "system", models: [], channels: [], displayGroupOrder: [] }),
    "GET /api/v1/supdance/music/capabilities": () => ok([]),
    "GET /api/v1/supdance/music/tasks": () => ok({ items: [], legacyItems: [], total: 0 }),
    "GET /api/v1/supdance/music/cover-config": () => ok({ enabled: false, defaultModel: "", models: [], allowUpload: false, maxUploadBytes: 0, maxDimension: 0 }),
    "GET /api/v1/supdance/music/showcase": () => ok(SHOWCASE),
    "GET /api/v1/supdance/music/library/favorites": () => ok({ trackIds: [] }),
    "POST /api/v1/supdance/music/library/favorites": () => ok({ ok: true }),
    "DELETE /api/v1/supdance/music/library/favorites": () => ok({ ok: true }),
    "GET /api/admin/plugins/music-generation/showcase": () => ok(SHOWCASE),
    "PUT /api/admin/plugins/music-generation/showcase": () => ok(SHOWCASE),
    "GET /api/plugins/supdance-i18n/bundle": () =>
        ok({
            pluginId: "supdance-i18n",
            pluginEnabled: false,
            settings: null,
            customEntries: {},
        }),
    "GET /api/auth/settings": () =>
        ok({
            loginMode: "page",
            registrationEnabled: true,
            emailRegistrationEnabled: false,
            phoneRegistrationEnabled: false,
            wechatLoginEnabled: false,
            turnstileEnabled: false,
        }),
    "GET /api/banner-announcements": () => ok({ items: [] }),
    "GET /api/referral/public": () => ok({ enabled: false }),
    "GET /api/traffic/events": () => ok({ accepted: 0 }),
    "POST /api/traffic/events": () => ok({ accepted: 0 }),
    "GET /api/supdance/compact-model-picker/settings": () => ok({ settings: null }),
    "GET /api/plugins/supdance-html-page-manager/site-footer": () => ok({ page: null }),
    "GET /api/plugins/supdance-html-page-manager/sidebar-dock": () => ok({ page: null }),
};

const server = Bun.serve({
    hostname: "127.0.0.1",
    port,
    async fetch(request) {
        const url = new URL(request.url);
        const key = `${request.method} ${url.pathname}`;

        const handler = routes[key];
        if (handler) {
            return Response.json(handler(), { headers: { "Access-Control-Allow-Origin": "*" } });
        }
        // Everything else (including the not-yet-built discovery endpoints) 404s so
        // the frontend takes its documented fallback path.
        return Response.json({ code: 404, data: null, msg: "not found" }, { status: 404 });
    },
});

console.log(`dev preview api listening on http://127.0.0.1:${server.port}`);
