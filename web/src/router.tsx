import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { createBrowserRouter, Navigate, Outlet, redirectDocument, useLocation, useParams, type RouteObject } from "react-router";
import { PageManagementRedirect } from "@/supdance/plugins/compact-model-picker/page-redirect";
import { lazyAdminPage } from "@/pages/admin/admin-page-loader";

import { AuthDialogHost } from "@/components/auth/auth-dialog-host";
import { RequireAuth } from "@/components/auth/require-auth";
import { RequireSkillAdmin } from "@/components/auth/require-skill-admin";
// 功能开关守卫包在页面 Suspense 之外，懒加载会让整个工作区退回全屏加载页；体积很小，直接静态引入。
import { RequireFeature } from "@/components/auth/require-feature";
import { FullScreenLoader, WorkspaceRouteLoader } from "@/components/ui/aceternity/full-screen-loader";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { workspaceRoutePages } from "@/lib/workspace-route-modules";
import { preloadableLazy } from "@/lib/preloadable-lazy";
import { CanvasRefreshShell } from "@/pages/canvas/canvas-refresh-shell";
import { AuthScene } from "@/pages/auth/auth-scene";
import RouteErrorPage from "@/pages/route-error";
import { isGuestWorkspacePath } from "@/lib/guest-workspace";
import { SupDanceRouteHosts } from "@/supdance/adapters/router-hosts";
import { ABOUT_LEGACY_PATHS, ABOUT_PATH, PUBLIC_PAGE_ALIASES } from "@/supdance/pages/public-copy/routes";
// 仅引入常量模块，不触发插件运行时注册；插件 id 必须与清单 id 一致，后端准入判定同样以该 id 为准。
import { teamIdFromPath } from "@/lib/team-query-keys";
import { workspacePagePath, workspaceTeamId } from "@/lib/workspace-routes";
import { musicTrackRoute } from "@/supdance/plugins/music-generation/services/music-track-route";

const AdminPage = preloadableLazy(() => import("@/pages/admin"));
const StudioOpening = lazy(() => import("@/pages/projects/studio/studio-opening").then((module) => ({ default: module.StudioOpening })));
const ConnectOnePage = lazy(() => import("@/supdance/federation/connect-one"));
const EcommerceManagementPage = lazyAdminPage(() => import("@/pages/admin/ecommerce-management-page"));
const EcommerceAgentConfigPage = lazyAdminPage(() => import("@/pages/admin/ecommerce-agent-config-page"));
const AnalyticsPage = lazyAdminPage(() => import("@/pages/admin/admin-route-pages").then((module) => ({ default: module.AnalyticsPage })));
const TrafficPage = lazyAdminPage(() => import("@/pages/admin/traffic/traffic-page"));
const AnnouncementsPage = lazyAdminPage(() => import("@/pages/admin/admin-route-pages").then((module) => ({ default: module.AnnouncementsPage })));
const BannerAnnouncementsPage = lazyAdminPage(() => import("@/pages/admin/admin-route-pages").then((module) => ({ default: module.BannerAnnouncementsPage })));
const StorageResourcesPage = lazyAdminPage(() => import("@/pages/admin/admin-route-pages").then((module) => ({ default: module.StorageResourcesPage })));
const CreditOperationsPage = lazyAdminPage(() => import("@/pages/admin/admin-route-pages").then((module) => ({ default: module.CreditOperationsPage })));
const AccessSettingsPage = lazyAdminPage(() => import("@/pages/admin/admin-route-pages").then((module) => ({ default: module.AccessSettingsPage })));
const EmailSettingsPage = lazyAdminPage(() => import("@/pages/admin/admin-route-pages").then((module) => ({ default: module.EmailSettingsPage })));
const FeatureAvailabilityPage = lazyAdminPage(() => import("@/pages/admin/admin-route-pages").then((module) => ({ default: module.FeatureAvailabilityPage })));
const AgentLessonsPage = lazyAdminPage(() => import("@/pages/admin/admin-route-pages").then((module) => ({ default: module.AgentLessonsPage })));
const ChannelsPage = lazyAdminPage(() => import("@/pages/admin/channels/channels-page"));
const RequestProtocolsPage = lazyAdminPage(() => import("@/pages/admin/request-protocols/protocols-page"));
const LogicalModelsPage = lazyAdminPage(() => import("@/pages/admin/logical-models/logical-models-page"));
const AdminPluginsPage = lazyAdminPage(() => import("@/pages/admin/plugins/plugins-page"));
const AdminOfficialAssetsPage = lazyAdminPage(() => import("@/pages/admin/official-assets-page"));
const AdminOfficialAssetRecommendationsPage = lazyAdminPage(() => import("@/pages/admin/official-asset-recommendations-page"));
const AdminMCPPage = lazyAdminPage(() => import("@/pages/admin/mcp/mcp-page"));
const SkillCurationPage = lazyAdminPage(() => import("@/pages/admin/skill-curation-page"));
const AdminSkillsPage = lazyAdminPage(() => import("@/pages/admin/skills/skills-page"));
const AdminSkillWorkbenchPage = lazyAdminPage(() => import("@/pages/admin/skills/admin-skill-workbench-page"));
const AdminPaymentsPage = lazyAdminPage(() => import("@/pages/admin/payments/payments-page"));
const LogsPage = lazyAdminPage(() => import("@/pages/admin/logs/logs-page"));
const LoginLogsPage = lazyAdminPage(() => import("@/pages/admin/login-logs/login-logs-page"));
const EmailLogsPage = lazyAdminPage(() => import("@/pages/admin/email-logs/email-logs-page"));
const RedemptionCodesPage = lazyAdminPage(() => import("@/pages/admin/redemption-codes/redemption-codes-page"));
const RuntimePolicySettingsPage = lazyAdminPage(() => import("@/pages/admin/settings/runtime-policy-settings-page"));
const AppearanceSettingsPage = lazyAdminPage(() => import("@/pages/admin/settings/appearance-settings-page"));
const DrawingEngineSettingsPage = lazyAdminPage(() => import("@/pages/admin/settings/drawing-engine-settings-page"));
const StorageSettingsPage = lazyAdminPage(() => import("@/pages/admin/settings/storage-settings-page"));
const ArkPrivateAssetsSettingsPage = lazyAdminPage(() => import("@/pages/admin/settings/ark-private-assets-settings-page"));
const ResponseInterceptionSettingsPage = lazyAdminPage(() => import("@/pages/admin/settings/response-interception-settings-page"));
const ThirdPartySettingsPage = lazyAdminPage(() => import("@/pages/admin/settings/libtv-settings-page"));
const WorkbenchToolsPage = lazyAdminPage(() => import("@/pages/admin/workbench-tools/workbench-tools-page"));
const PoseLibraryAdminPage = lazyAdminPage(() => import("@/pages/admin/pose-library/pose-library-page"));
const SystemUpdatePage = lazyAdminPage(() => import("@/pages/admin/settings/system-update-page"));
const SystemPerformancePage = lazyAdminPage(() => import("@/pages/admin/settings/system-performance-page"));
const StoryboardPromptsPage = lazyAdminPage(() => import("@/pages/admin/storyboard-prompts/storyboard-prompts-page"));
const AdminFeedbacksPage = lazyAdminPage(() => import("@/pages/admin/feedbacks/feedbacks-page"));
const UsersPage = lazyAdminPage(() => import("@/pages/admin/users/users-page"));
const UserGroupsPage = lazyAdminPage(() => import("@/pages/admin/user-groups/user-groups-page"));
const SupDanceI18nSettingsPage = lazyAdminPage(() => import("@/supdance/plugins/i18n/admin/i18n-settings-page"));
const SupDanceI18nEntriesPage = lazyAdminPage(async () => {
    const [page, { prepareSupDanceLocales }] = await Promise.all([import("@/supdance/plugins/i18n/admin/i18n-entries-page"), import("@/supdance/plugins/i18n/store")]);
    await prepareSupDanceLocales(SUPPORTED_LOCALES.map(({ code }) => code));
    return page;
});
const SocialAuthSettingsPage = lazyAdminPage(() => import("@/supdance/plugins/social-auth/admin/social-auth-settings-page"));
const SocialAuthOperationsPage = lazyAdminPage(() => import("@/supdance/plugins/social-auth/admin/social-auth-operations-page"));
const MusicWorkbenchPage = workspaceRoutePages.musicWorkbench;
const MusicTrackPage = workspaceRoutePages.musicTrack;
const MusicAdminSettingsPage = lazyAdminPage(() => import("@/supdance/plugins/music-generation/admin/music-admin-settings-page"));
const PageManagement = lazyAdminPage(() => import("@/supdance/plugins/compact-model-picker/page-management"));
const DarkLoginPage = lazy(() => import("@/supdance/pages/dark-login-page"));
const TermsPage = lazy(() => import("@/supdance/pages/legal/terms-page"));
const PrivacyPage = lazy(() => import("@/supdance/pages/legal/privacy-page"));
const AupPage = lazy(() => import("@/supdance/pages/legal/aup-page"));
const LegalHubPage = lazy(() => import("@/supdance/pages/legal/legal-hub-page"));
const PublicHtmlViewerPage = lazy(() => import("@/supdance/pages/html-viewer/public-html-page"));
const McpPage = lazy(() => import("@/supdance/pages/mcp/mcp-page"));
const IntegrationsPage = lazy(() => import("@/supdance/pages/integrations/integrations-page"));
const ConnectOverviewPage = lazyAdminPage(() => import("@/supdance/pages/integrations/connect-overview-page"));
const AssetsPage = workspaceRoutePages.assets;
const LoginPage = preloadableLazy(() => import("@/pages/auth/login"));
const RegisterPage = preloadableLazy(() => import("@/pages/auth/register"));
const ForgotPasswordPage = preloadableLazy(() => import("@/pages/auth/forgot-password"));
const CanvasPage = workspaceRoutePages.canvas;
const CanvasProjectPage = workspaceRoutePages.canvasProject;
const SharedCanvasPage = preloadableLazy(() => import("@/pages/canvas/shared"));
const ArkPortraitResultPage = preloadableLazy(() => import("@/pages/ark-portrait-result"));
const CreatePage = workspaceRoutePages.create;
const EcommercePage = workspaceRoutePages.ecommerce;
const ImageWorkbenchPage = workspaceRoutePages.imageWorkbench;
const VideoWorkbenchPage = workspaceRoutePages.videoWorkbench;
const NotFound = preloadableLazy(() => import("@/pages/not-found"));
const SkillsPage = workspaceRoutePages.skills;
const SkillWorkbenchPage = workspaceRoutePages.skillWorkbench;
const PluginsPage = workspaceRoutePages.plugins;
const EagleLibraryPage = workspaceRoutePages.eagleLibrary;
const TasksPage = workspaceRoutePages.tasks;
const ProjectsPage = workspaceRoutePages.projects;
const ProjectDetailPage = workspaceRoutePages.projectDetail;
const ProjectCreatePage = workspaceRoutePages.projectCreate;
const SettingsPage = workspaceRoutePages.settings;
const ReferralPage = workspaceRoutePages.referral;
const AdminReferralPage = lazyAdminPage(() => import("@/pages/admin/referral/referral-admin-page"));
const UserLayout = preloadableLazy(() => import("@/layouts/user-layout"));

export function preloadInitialRoute(pathname: string) {
    const startup = { useNativePreloads: true };
    // A directly opened canvas has a large chunk graph. Let native preloads share the browser's module cache.
    if (/^\/share\/canvas\/[^/]+\/?$/.test(pathname)) {
        void SharedCanvasPage.preload(startup).catch(() => undefined);
    } else if (/^\/canvas\/[^/]+\/?$/.test(workspacePagePath(pathname))) {
        void UserLayout.preload(startup).catch(() => undefined);
        void CanvasProjectPage.preload(startup).catch(() => undefined);
    } else if (isGuestWorkspacePath(pathname)) {
        void UserLayout.preload(startup).catch(() => undefined);
        void CreatePage.preload(startup).catch(() => undefined);
    }
}

const RequirePlugin = lazy(() => import("@/components/auth/require-plugin").then((module) => ({ default: module.RequirePlugin })));
const TeamsPage = preloadableLazy(() => import("@/pages/teams"));
const TeamWorkspacePage = preloadableLazy<object>(() => import("@/pages/teams").then((module) => ({ default: module.TeamWorkspacePage })));
const TeamMembersPage = preloadableLazy<object>(() => import("@/pages/teams/members").then((module) => ({ default: module.TeamMembersPane })));
const TeamWalletPage = preloadableLazy<object>(() => import("@/pages/teams/wallet").then((module) => ({ default: module.TeamWalletPane })));

function deferred(element: ReactNode, fallback: ReactNode = <WorkspaceRouteLoader />) {
    return <Suspense fallback={fallback}>{element}</Suspense>;
}

function fullScreenDeferred(element: ReactNode) {
    return <FullScreenDeferred>{element}</FullScreenDeferred>;
}

function FullScreenDeferred({ children }: { children: ReactNode }) {
    return <Suspense fallback={<FullScreenLoader label="正在打开创作空间" detail="准备当前页面" />}>{children}</Suspense>;
}

function AuthenticatedWorkspaceLayout() {
    const { pathname } = useLocation();
    const isCanvasProjectRoute = workspacePagePath(pathname).startsWith("/canvas/");
    const fallback = isCanvasProjectRoute ? <CanvasRefreshShell /> : <FullScreenLoader label="正在打开创作空间" detail="准备当前页面" />;
    return (
        <RequireAuth allowAnonymous={isGuestWorkspacePath(pathname)}>
            <Suspense fallback={fallback}>
                <UserLayout>
                    <Outlet />
                </UserLayout>
            </Suspense>
        </RequireAuth>
    );
}

function LegacyImageWorkspaceRedirect() {
    const { sessionId } = useParams();
    const params = new URLSearchParams({ mode: "image", conversation: sessionId || "new" });
    return <Navigate to={`/create?${params}`} replace />;
}

function RootLayout() {
    return (
        <SupDanceRouteHosts>
            <Outlet />
            <AuthDialogHost />
        </SupDanceRouteHosts>
    );
}

/**
 * DEV 专用实验室路由。
 *
 * lazy(() => import(...)) 写在函数体内，而不是模块顶层常量：
 * 生产构建时 import.meta.env.DEV 被替换为 false，本函数随之不可达，
 * 摇树会连同其中的动态 import 一起删除，实验室代码不进入生产依赖图。
 * 若把 lazy 提到模块顶层，动态 import 会被静态分析成真实 chunk 并打进 dist。
 */
function devRoutes() {
    const FolderPreviewLab = lazy(() => import("@/pages/dev/folder-preview-lab"));
    const PrevisReproLab = lazy(() => import("@/pages/dev/previs-repro-lab"));
    const TestVoiceRecording = lazy(() => import("@/pages/test-voice-recording"));
    const DesignSystemShowcase = lazy(() => import("@/pages/dev/design-system-showcase"));
    const MusicPreviewLab = lazy(() => import("@/pages/dev/music-preview-lab"));
    const AppStorePage = lazy(() => import("@/pages/app-store"));
    const TapTvPage = lazy(() => import("@/pages/taptv"));
    return [
        { path: "/home/app-store", element: fullScreenDeferred(<AppStorePage />), errorElement: <RouteErrorPage /> },
        { path: "/app-store", element: fullScreenDeferred(<AppStorePage />), errorElement: <RouteErrorPage /> },
        { path: "/home/taptv", element: fullScreenDeferred(<TapTvPage />), errorElement: <RouteErrorPage /> },
        { path: "/taptv", element: fullScreenDeferred(<TapTvPage />), errorElement: <RouteErrorPage /> },
        { path: "/dev/folders", element: fullScreenDeferred(<FolderPreviewLab />), errorElement: <RouteErrorPage /> },
        { path: "/dev/previs-repro", element: fullScreenDeferred(<PrevisReproLab />), errorElement: <RouteErrorPage /> },
        { path: "/dev/design-system", element: fullScreenDeferred(<DesignSystemShowcase />), errorElement: <RouteErrorPage /> },
        { path: "/dev/music-preview", element: fullScreenDeferred(<MusicPreviewLab />), errorElement: <RouteErrorPage /> },
        { path: "/test-voice-recording", element: <RequireAuth>{fullScreenDeferred(<TestVoiceRecording />)}</RequireAuth>, errorElement: <RouteErrorPage /> },
    ];
}

function PublicPageAlias({ target }: { target: string }) {
    const { search, hash } = useLocation();
    useEffect(() => window.location.replace(target + search + hash), [target, search, hash]);
    return null;
}

const routes: RouteObject[] = [
    ...Object.entries(PUBLIC_PAGE_ALIASES).map(([path, target]) => ({ path, element: <PublicPageAlias target={target} /> })),
    {
        element: <AuthScene />,
        errorElement: <RouteErrorPage />,
        children: [
            { path: "/login", element: fullScreenDeferred(<LoginPage />) },
            { path: "/register", element: fullScreenDeferred(<RegisterPage />) },
            { path: "/forgot-password", element: fullScreenDeferred(<ForgotPasswordPage />) },
        ],
    },
    { path: "/zh/login", element: fullScreenDeferred(<DarkLoginPage />), errorElement: <RouteErrorPage /> },
    { path: "/terms", element: fullScreenDeferred(<TermsPage />), errorElement: <RouteErrorPage /> },
    { path: "/privacy", element: fullScreenDeferred(<PrivacyPage />), errorElement: <RouteErrorPage /> },
    { path: "/aup", element: fullScreenDeferred(<AupPage />), errorElement: <RouteErrorPage /> },
    { path: "/acceptable-use", element: <Navigate to="/aup" replace /> },
    { path: "/legal", element: fullScreenDeferred(<LegalHubPage />), errorElement: <RouteErrorPage /> },
    { path: "/mcp", element: fullScreenDeferred(<McpPage />), errorElement: <RouteErrorPage /> },
    { path: "/integrations", element: fullScreenDeferred(<IntegrationsPage />), errorElement: <RouteErrorPage /> },
    { path: "/inspirations", element: <Navigate to="/create" replace /> },
    { path: ABOUT_PATH, element: fullScreenDeferred(<PublicHtmlViewerPage defaultSlug="about" />), errorElement: <RouteErrorPage /> },
    { path: "/p/:slug", element: fullScreenDeferred(<PublicHtmlViewerPage />), errorElement: <RouteErrorPage /> },
    { path: "/html/:slug", element: fullScreenDeferred(<PublicHtmlViewerPage />), errorElement: <RouteErrorPage /> },
    { path: "/share/canvas/:token", element: fullScreenDeferred(<SharedCanvasPage />), errorElement: <RouteErrorPage /> },
    // H5 真人认证回跳页：多在未登录的手机上打开，不进入工作区登录守卫。
    { path: "/ark-portrait/result", element: fullScreenDeferred(<ArkPortraitResultPage />), errorElement: <RouteErrorPage /> },
    ...(import.meta.env.DEV ? devRoutes() : []),
    {
        element: <AuthenticatedWorkspaceLayout />,
        errorElement: <RouteErrorPage />,
        children: [
            { path: "/", element: deferred(<CreatePage />) },
            { path: "/create", element: deferred(<CreatePage />) },
            { path: "/workspace/image/:sessionId?", element: <LegacyImageWorkspaceRedirect /> },
            { path: "/connect-one", element: <RequireAuth>{deferred(<ConnectOnePage />)}</RequireAuth> },
            { path: "/ecommerce", element: <RequireAuth>{deferred(<EcommercePage />)}</RequireAuth> },
            {
                path: "/toolbox/image",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="imageWorkbenchEnabled">{deferred(<ImageWorkbenchPage />)}</RequireFeature>
                    </RequireAuth>
                ),
            },
            {
                path: "/toolbox/video",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="videoWorkbenchEnabled">{deferred(<VideoWorkbenchPage />)}</RequireFeature>
                    </RequireAuth>
                ),
            },
            {
                path: "/toolbox/music",
                element: <RequireAuth>{deferred(<MusicWorkbenchPage />)}</RequireAuth>,
                handle: { hideFloatingAgent: true, defaultSidebarCollapsed: true },
            },
            {
                path: musicTrackRoute,
                element: <RequireAuth>{deferred(<MusicTrackPage />)}</RequireAuth>,
                handle: { focusedPlayback: true, defaultSidebarCollapsed: true },
            },
            {
                path: "/tasks",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="taskCenterEnabled">{deferred(<TasksPage />)}</RequireFeature>
                    </RequireAuth>
                ),
            },
            { path: "/assets", element: <RequireAuth>{deferred(<AssetsPage />)}</RequireAuth> },
            {
                path: "/teams",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="teamsEnabled">{deferred(<TeamsPage />)}</RequireFeature>
                    </RequireAuth>
                ),
            },
            {
                path: "/teams/:teamId",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="teamsEnabled">{deferred(<TeamWorkspacePage />)}</RequireFeature>
                    </RequireAuth>
                ),
                children: [
                    { index: true, element: <Navigate to="canvas" replace /> },
                    { path: "canvas", element: deferred(<CanvasPage />) },
                    { path: "canvas/:id", element: deferred(<CanvasProjectPage />, <CanvasRefreshShell />) },
                    { path: "assets", element: deferred(<AssetsPage />) },
                    { path: "create", element: <RequireFeature feature="creditsEnabled">{deferred(<CreatePage />)}</RequireFeature> },
                    { path: "members", element: deferred(<TeamMembersPage />) },
                    { path: "wallet", element: <RequireFeature feature="creditsEnabled">{deferred(<TeamWalletPage />)}</RequireFeature> },
                    { path: "*", element: deferred(<NotFound />) },
                ],
            },
            { path: "/skills", element: <RequireAuth>{deferred(<SkillsPage />)}</RequireAuth> },
            { path: "/skills/:skillId/edit", element: <RequireSkillAdmin>{deferred(<SkillWorkbenchPage />)}</RequireSkillAdmin> },
            {
                path: "/plugins",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="pluginCenterEnabled">{deferred(<PluginsPage />)}</RequireFeature>
                    </RequireAuth>
                ),
            },
            {
                path: "/plugins/eagle",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="pluginCenterEnabled">{deferred(<EagleLibraryPage />)}</RequireFeature>
                    </RequireAuth>
                ),
            },
            {
                path: "/wallet",
                element: <RequireAuth>{null}</RequireAuth>,
            },
            { path: "/settings", element: <RequireAuth>{deferred(<SettingsPage />)}</RequireAuth> },
            { path: "/referral", element: <RequireAuth>{deferred(<ReferralPage />)}</RequireAuth> },
            {
                path: "/projects",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="shortDramaEnabled">{deferred(<ProjectsPage />)}</RequireFeature>
                    </RequireAuth>
                ),
            },
            {
                path: "/projects/new",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="shortDramaEnabled">{deferred(<ProjectCreatePage />)}</RequireFeature>
                    </RequireAuth>
                ),
            },
            {
                path: "/projects/:projectId",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="shortDramaEnabled">{deferred(<ProjectDetailPage />, deferred(<StudioOpening />))}</RequireFeature>
                    </RequireAuth>
                ),
            },
            {
                path: "/projects/:projectId/e/:episodeId",
                element: (
                    <RequireAuth>
                        <RequireFeature feature="shortDramaEnabled">{deferred(<ProjectDetailPage />, deferred(<StudioOpening />))}</RequireFeature>
                    </RequireAuth>
                ),
            },
            { path: "/projects/:projectId/*", element: <Navigate to=".." relative="path" replace /> },
            { path: "/canvas", element: <RequireAuth>{deferred(<CanvasPage />)}</RequireAuth> },
            {
                path: "/canvas/:id",
                element: (
                    <RequireAuth>
                        <CanvasProjectPage />
                    </RequireAuth>
                ),
            },
            {
                path: "/admin",
                element: <RequireAuth>{deferred(<AdminPage />)}</RequireAuth>,
                children: [
                    { index: true, element: <AnalyticsPage /> },
                    { path: "traffic", element: <TrafficPage /> },
                    { path: "ai-connect", element: <ConnectOverviewPage /> },
                    { path: "users", element: <UsersPage /> },
                    { path: "user-groups", element: <UserGroupsPage /> },
                    { path: "login-logs", element: <LoginLogsPage /> },
                    { path: "email-logs", element: <EmailLogsPage /> },
                    { path: "feedbacks", element: <AdminFeedbacksPage /> },
                    { path: "channels", element: <ChannelsPage /> },
                    { path: "request-protocols", element: <RequestProtocolsPage /> },
                    // 关闭前台模型只影响用户端模型来源；后台仍可进入，便于开启前先配置。
                    { path: "models", element: <LogicalModelsPage /> },
                    { path: "ecommerce", element: <Navigate to="/admin/ecommerce/agent" replace /> },
                    { path: "ecommerce/agent", element: <EcommerceAgentConfigPage /> },
                    { path: "ecommerce/library", element: <EcommerceManagementPage /> },
                    { path: "ecommerce/library/skills", element: <EcommerceManagementPage /> },
                    { path: "ecommerce/library/categories", element: <EcommerceManagementPage /> },
                    // 旧地址：知识库、Skills、品类并入「知识与技能」，小夜设置并入「电商 Agent 配置」
                    { path: "ecommerce/skills", element: <Navigate to="/admin/ecommerce/library/skills" replace /> },
                    { path: "ecommerce/categories", element: <Navigate to="/admin/ecommerce/library/categories" replace /> },
                    { path: "ecommerce-knowledge", element: <Navigate to="/admin/ecommerce/library" replace /> },
                    { path: "ecommerce-skills", element: <Navigate to="/admin/ecommerce/library/skills" replace /> },
                    { path: "ecommerce-categories", element: <Navigate to="/admin/ecommerce/library/categories" replace /> },
                    { path: "plugins", element: <AdminPluginsPage /> },
                    { path: "plugins/music-generation", element: <MusicAdminSettingsPage /> },
                    { path: "plugins/page-management", element: <PageManagement /> },
                    { path: "plugins/compact-model-picker", element: <PageManagementRedirect section="models" /> },
                    { path: "i18n", element: <Navigate to="/admin/i18n/settings" replace /> },
                    { path: "i18n/settings", element: <SupDanceI18nSettingsPage /> },
                    { path: "i18n/entries", element: <SupDanceI18nEntriesPage /> },
                    { path: "plugins/html-pages", element: <PageManagementRedirect section="html" /> },
                    { path: "plugins/email-marketing", element: <PageManagementRedirect section="email" /> },
                    { path: "email-center", element: <PageManagementRedirect section="email" /> },
                    { path: "email-marketing", element: <Navigate to="/admin/plugins/email-marketing" replace /> },
                    { path: "html-pages", element: <Navigate to="/admin/plugins/html-pages" replace /> },
                    { path: "official-assets", element: <AdminOfficialAssetsPage /> },
                    { path: "official-asset-recommendations", element: <AdminOfficialAssetRecommendationsPage /> },
                    { path: "mcp", element: <AdminMCPPage /> },
                    { path: "workbench-tools", element: <WorkbenchToolsPage /> },
                    { path: "pose-library", element: <PoseLibraryAdminPage /> },
                    { path: "skills", element: <AdminSkillsPage /> },
                    { path: "skills/:skillId/edit", element: <AdminSkillWorkbenchPage /> },
                    { path: "skill-curation", element: <SkillCurationPage /> },
                    { path: "payments", element: <AdminPaymentsPage /> },
                    { path: "prompt-templates", element: <StoryboardPromptsPage /> },
                    { path: "storyboard-prompts", element: <Navigate to="/admin/prompt-templates" replace /> },
                    { path: "announcements", element: <AnnouncementsPage /> },
                    { path: "banner-announcements", element: <BannerAnnouncementsPage /> },
                    { path: "agent-lessons", element: <AgentLessonsPage /> },
                    { path: "resources", element: <StorageResourcesPage /> },
                    { path: "credit-operations", element: <CreditOperationsPage /> },
                    { path: "redemption-codes", element: <RedemptionCodesPage /> },
                    { path: "referral", element: <AdminReferralPage /> },
                    { path: "logs", element: <LogsPage /> },
                    { path: "settings", element: <Navigate to="runtime-policy" replace /> },
                    { path: "settings/appearance", element: <AppearanceSettingsPage /> },
                    { path: "settings/drawing-engine", element: <DrawingEngineSettingsPage /> },
                    { path: "settings/concurrency", element: <Navigate to="/admin/settings/runtime-policy" replace /> },
                    { path: "settings/runtime-policy", element: <RuntimePolicySettingsPage /> },
                    { path: "settings/features", element: <FeatureAvailabilityPage /> },
                    { path: "settings/access", element: <AccessSettingsPage /> },
                    { path: "settings/social-auth", element: <SocialAuthSettingsPage /> },
                    { path: "settings/social-auth/operations", element: <SocialAuthOperationsPage /> },
                    { path: "social-auth", element: <Navigate to="/admin/settings/social-auth" replace /> },
                    { path: "settings/email", element: <EmailSettingsPage /> },
                    { path: "settings/storage", element: <StorageSettingsPage /> },
                    { path: "settings/ark-private-assets", element: <ArkPrivateAssetsSettingsPage /> },
                    { path: "settings/response-interception", element: <ResponseInterceptionSettingsPage /> },
                    { path: "settings/third-party", element: <ThirdPartySettingsPage /> },
                    { path: "settings/system-update", element: <SystemUpdatePage /> },
                    { path: "settings/system-performance", element: <SystemPerformancePage /> },
                    { path: "settings/libtv", element: <Navigate to="/admin/settings/third-party" replace /> },
                ],
            },
        ],
    },
    { path: "*", element: fullScreenDeferred(<NotFound />) },
];

export const router = createBrowserRouter([
    {
        element: <RootLayout />,
        children: routes,
        loader: ({ request }) => (teamIdFromPath(new URL(request.url).pathname) !== workspaceTeamId ? redirectDocument(request.url) : null),
        shouldRevalidate: ({ nextUrl }) => teamIdFromPath(nextUrl.pathname) !== workspaceTeamId,
    },
]);
