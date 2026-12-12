// SupDance 兼容层适配器与上游补丁注册表。
//
// 所有对上游核心源码的不可避免接触点、路由扩展、插件能力映射均在此登记，
// 以便每次上游升级时自动化测试与同步脚本能够精确定位耦合点。

import type { RouteObject } from "react-router";
import type { PluginHostContext, PluginManifest, PluginManifestV2, RegisteredPlugin } from "@/lib/plugins/plugin-types";
import { getRegisteredPlugin, registerPlugin, unregisterPlugin } from "@/lib/plugins/plugin-registry";

export const SUPDANCE_HOST_VERSION = "1.8.7.2" as const;
export const SUPDANCE_SCHEMA_BASELINE = 110 as const;

export type UpstreamPatchRecord = {
    id: string;
    upstreamBaseline: string;
    feature: string;
    coupledUpstreamFiles: readonly string[];
    files: readonly string[];
    reason: string;
    upgradeRisk: "LOW" | "MEDIUM" | "HIGH";
};

/**
 * 当前已登记的不可避免上游核心文件补丁清单。
 * 新增核心文件修改时必须同步登记，并由架构回归测试与 baseline.json 对齐校验。
 */
export const SUPDANCE_UPSTREAM_PATCH_REGISTRY: readonly UpstreamPatchRecord[] = [
    {
        id: "supdance-ai-connect",
        upstreamBaseline: "v1.8.7.2",
        feature: "AI Connect 集成目录、业务归因和后台看板",
        coupledUpstreamFiles: [
            "backend/cmd/migrate-sqlite-postgres/main.go",
            "backend/internal/app/supdance_music_site.go",
            "backend/internal/app/supdance_social_auth_plugin.go",
            "backend/internal/app/supdance_studio_media.go",
            "backend/internal/app/task_creation.go",
            "backend/internal/auth/login_logs.go",
            "backend/internal/database/migrations.go",
            "backend/internal/database/schema.go",
            "backend/internal/handler/admin_login_log_routes.go",
            "backend/internal/handler/api.go",
            "backend/internal/handler/auth.go",
            "backend/internal/handler/auth_oidc.go",
            "backend/internal/handler/auth_wechat.go",
            "backend/internal/handler/notifications.go",
            "backend/internal/handler/social_auth.go",
            "backend/internal/handler/supdance_studio.go",
            "backend/internal/model/models_login_log.go",
            "backend/internal/model/models_task.go",
            "backend/internal/repository/account.go",
            "web/src/pages/admin/components/admin-shell.tsx",
            "web/src/router.tsx",
        ],
        files: [
            "backend/internal/app/supdance_connect.go",
            "backend/internal/handler/supdance_connect.go",
            "backend/internal/repository/supdance_connect.go",
            "web/src/supdance/pages/integrations/integrations-page.tsx",
            "web/src/supdance/pages/integrations/connect-overview-page.tsx",
        ],
        reason: "使用主站注册会话、Studio 任务和支付订单，在独立页面显示各连接器的来源和结果。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-native-image-creation",
        upstreamBaseline: "v1.8.7.2",
        feature: "统一创作对话中的原生图片生成",
        coupledUpstreamFiles: [
            "web/src/lib/workspace-route-modules.ts",
            "web/src/pages/create/creation-product.css",
            "web/src/pages/create/creation-workspace-messages.tsx",
            "web/src/pages/create/creation-workspace.tsx",
            "web/src/pages/create/index.tsx",
            "web/src/pages/create/use-creation-conversation-route.ts",
            "web/src/router.tsx",
        ],
        files: ["web/test/image-workspace.test.ts", "web/test/fixtures/creation-sidebar-route.harness.tsx", "web/test/creation-media-result-placeholder.test.tsx"],
        reason: "恢复创作页内原有的图片任务提交和结果操作。旧图片工作台链接携带会话 ID 进入个人创作页。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-production-regressions-1872",
        upstreamBaseline: "v1.8.7.2@7da66551",
        feature: "创作结果归属、Agent 历史和 RunningHub 请求约束",
        coupledUpstreamFiles: [
            "backend/internal/app/model_router.go",
            "backend/internal/app/task_creation.go",
            "backend/internal/repository/cloud_agent_history_archive.go",
            "web/src/components/canvas/canvas-cloud-agent-panel.tsx",
            "web/src/lib/canvas/canvas-asset-handoff.ts",
            "web/src/pages/create/index.tsx",
        ],
        files: ["backend/internal/app/supdance_runninghub_contract.go", "plugin-packages/runninghub-standard/manifest.json", "web/src/supdance/marketing/x-purchase.ts"],
        reason: "沿用现有定价和界面，校验真实供应端点的输入，按任务恢复结果，保留撤销所需画布变更并隔离历史删除竞态。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-maintainer-metadata",
        upstreamBaseline: "v1.8.7.1@5ca284ce",
        feature: "站点维护者信息与许可证入口",
        coupledUpstreamFiles: ["Dockerfile", "web/src/components/channel-headers-editor.tsx", "web/src/pages/welcome/index.tsx", "web/src/pages/welcome/welcome.css"],
        files: ["LICENSE", "NOTICE", "SECURITY.md", "web/test/supdance-maintainer-metadata.test.ts"],
        reason: "用站点维护方联系信息替换上游联系方式，停止从 README 向浏览器分发贡献者资料，并提供原始许可证下载。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-world-engine",
        upstreamBaseline: "v1.8.7.1@5ca284ce",
        feature: "世界引擎场景、运镜、输出与八语界面",
        coupledUpstreamFiles: [
            "web/scripts/previs-p0-chrome-e2e.mjs",
            "web/src/components/canvas/canvas-create-menu.tsx",
            "web/src/components/canvas/previs/canvas-previs-workbench.tsx",
            "web/src/components/canvas/previs/previs-add-dialog.tsx",
            "web/src/components/canvas/previs/previs-camera-move-section.tsx",
            "web/src/components/canvas/previs/previs-canvas-dock.tsx",
            "web/src/components/canvas/previs/previs-inspectors.tsx",
            "web/src/components/canvas/previs/previs-path-section.tsx",
            "web/src/components/canvas/previs/previs-sequencer.tsx",
            "web/src/components/canvas/previs/previs-travel-section.tsx",
            "web/src/components/canvas/previs/previs-viewport.tsx",
            "web/src/components/canvas/previs/previs-world-panel.tsx",
            "web/src/components/canvas/previs/previs-world-toolbar.tsx",
            "web/src/i18n/messages/interface.json",
            "web/src/lib/canvas/canvas-video-merge-args.ts",
            "web/src/lib/canvas/canvas-video-merge.ts",
            "web/src/pages/canvas/project.tsx",
        ],
        files: ["docs/supdance/UPSTREAM_WORLD_ENGINE.md"],
        reason: "保留画布插件入口、词库和拼接流程，并接入上游世界与转码。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-openai-plugin-bridge",
        upstreamBaseline: "v1.8.7.1@882a1d1a",
        feature: "OpenAI 插件的账号授权、分镜追加与审核文本",
        coupledUpstreamFiles: [
            "backend/internal/app/task_creation.go",
            "backend/internal/canvas/operations.go",
            "backend/internal/canvas/operations_test.go",
            "backend/internal/canvas/user_data.go",
            "backend/internal/handler/api.go",
            "docker-compose.deploy.yml",
        ],
        files: ["backend/internal/app/supdance_openai_bridge.go", "backend/internal/app/supdance_openai_review_text.go", "backend/internal/handler/supdance_openai_bridge.go", "docs/supdance/OPENAI_PLUGIN_BRIDGE.md"],
        reason: "复用项目权限、画布版本控制和现有计费队列，避免为插件另建数据和账务路径。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-upstream-20261120-preservation",
        upstreamBaseline: "v1.8.7.1@882a1d1a",
        feature: "集成团队空间与协议版本锁定，保留 SupDance 插件挂载、迁移账本和结算字段",
        coupledUpstreamFiles: [
            "VERSION",
            "backend/internal/app/channel_models_test_call.go",
            "backend/internal/app/media_probe.go",
            "backend/internal/app/provider.go",
            "backend/internal/app/provider_protocol.go",
            "backend/internal/app/task_media_recovery.go",
            "backend/internal/app/task_worker.go",
            "backend/internal/database/migrations.go",
            "backend/internal/handler/openapi.yaml",
            "backend/internal/repository/finance_billing.go",
            "web/src/components/canvas/canvas-cloud-agent-chat-ui.tsx",
            "web/src/components/canvas/canvas-cloud-agent-panel-parts.tsx",
            "web/src/components/canvas/canvas-cloud-agent-panel.tsx",
            "web/src/components/canvas/canvas-cloud-agent.css",
            "web/src/components/canvas/use-agent-launcher-position.ts",
            "web/src/components/layout/app-top-nav.tsx",
            "web/src/components/layout/language-menu.tsx",
            "web/src/components/layout/workspace-account-card.tsx",
            "web/src/components/layout/workspace-page.tsx",
            "web/src/components/layout/workspace-sidebar-nav.tsx",
            "web/src/components/layout/workspace-top-bar.tsx",
            "web/src/components/model-picker.tsx",
            "web/src/lib/plugins/plugin-types.ts",
            "web/src/lib/user-session.ts",
            "web/src/pages/admin/components/channel-model-editor.tsx",
            "web/src/pages/assets/index.tsx",
            "web/src/pages/canvas/canvas-project-top-bar.tsx",
            "web/src/pages/canvas/project.tsx",
            "web/src/pages/canvas/use-canvas-node-operations.ts",
            "web/src/pages/create/creation-library.ts",
            "web/src/pages/create/creation-workspace-messages.tsx",
            "web/src/pages/create/creation-workspace.tsx",
            "web/src/pages/create/index.tsx",
            "web/src/components/layout/client-root-init.tsx",
            "web/src/pages/create/use-creation-conversation-route.ts",
            "web/src/services/api/plugins.ts",
            "web/src/pages/plugins/index.tsx",
            "web/src/pages/ecommerce/skill-picker.tsx",
            "web/src/pages/inspirations/index.tsx",
            "web/src/pages/inspirations/inspiration-detail-modal.tsx",
            "web/src/pages/projects/asset-scheme.tsx",
            "web/src/pages/projects/detail.tsx",
            "web/src/pages/projects/index.tsx",
            "web/src/pages/projects/prompt-skill.tsx",
            "web/src/pages/projects/studio/final-view.tsx",
            "web/src/pages/projects/studio/segment-dialog.tsx",
            "web/src/pages/projects/studio/storyboard.tsx",
            "web/src/pages/settings/profile-pane.tsx",
            "web/src/router.tsx",
            "web/src/services/api/user-data.ts",
            "web/src/pages/projects/studio/panels.tsx",
            "web/src/pages/projects/studio/job-detail.tsx",
            "web/src/pages/projects/studio/segment-parts.tsx",
            "web/src/pages/teams/wallet.tsx",
        ],
        files: ["docs/supdance/UPSTREAM_20261120.md"],
        reason: "保留音乐、画布工具、页面管理、八语言、Codex、账务和素材入口，避免以旧迁移编号覆盖已发布记录。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-upstream-20261118-preservation",
        upstreamBaseline: "v1.8.6",
        feature: "上游 1.8.6 合并、八语与既有插件合同保留",
        coupledUpstreamFiles: [
            ".github/workflows/quality.yml",
            "backend/agent-runtime/pi/package.json",
            "backend/agent-runtime/pi/package-lock.json",
            "web/src/lib/canvas/tool-registry/tool-registry.ts",
            "web/src/components/canvas/canvas-video-segment-dialog.tsx",
            "web/src/pages/admin/official-assets-page.tsx",
            "web/src/i18n/personal-appearance-messages.ts",
        ],
        files: ["docs/supdance/UPSTREAM_20261118.md"],
        reason: "保留正式站点品牌、工具栏八语和 SupDance 视频工具；迁移增量到 108，原账本与插件身份不变。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-email-center",
        upstreamBaseline: "v1.8.5",
        feature: "统一邮件中心、八语言邮件与用户偏好、页面管理聚合入口",
        coupledUpstreamFiles: [
            "backend/cmd/migrate-sqlite-postgres/main.go",
            "backend/cmd/migrate-sqlite-postgres/main_test.go",
            "backend/internal/auth/email.go",
            "backend/internal/auth/auth.go",
            "backend/internal/model/models_identity.go",
            "backend/internal/handler/auth.go",
            "backend/internal/handler/notifications.go",
            "backend/internal/handler/social_auth.go",
            "web/src/services/api/auth.ts",
            "web/src/services/api/verification.ts",
            "web/src/stores/use-user-store.ts",
            "web/src/i18n/index.ts",
            "web/src/i18n/messages/areas/compact-picker.ts",
            "web/src/components/layout/language-menu.tsx",
            "web/src/components/layout/app-providers.tsx",
            "web/src/pages/settings/profile-pane.tsx",
            "backend/internal/auth/email_admin.go",
            "backend/internal/auth/account.go",
            "backend/internal/auth/password_reset.go",
            "backend/internal/auth/verification.go",
            "backend/internal/app/auth_bridge.go",
            "backend/internal/app/consumption_report.go",
            "backend/internal/app/service.go",
            "backend/internal/database/migrations.go",
            "backend/internal/database/schema.go",
            "backend/internal/repository/email_logs.go",
            "backend/internal/model/models_email.go",
            "backend/internal/handler/api.go",
            "web/src/router.tsx",
            "web/src/pages/admin/components/admin-shell.tsx",
            "web/src/pages/admin/plugins/plugins-page.tsx",
            "web/src/pages/admin/email-logs/email-logs-page.tsx",
            "web/src/pages/admin/theme/admin-chrome.css",
            "web/src/services/api/email.ts",
            "nginx.conf",
        ],
        files: [
            "backend/cmd/migrate-sqlite-postgres/main.go",
            "backend/internal/supdance/emailcenter/catalog.go",
            "backend/internal/app/supdance_email_marketing_plugin.go",
            "backend/internal/app/supdance_social_auth_plugin.go",
            "docs/supdance/EMAIL_CENTER_LANGUAGES.md",
        ],
        reason: "全部既有发送入口复用认证域 SMTP；渲染、策略、不可变版本和增量表独立扩展，账户认证合同保持不变。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-upstream-20261114-preservation",
        upstreamBaseline: "v1.8.5+main@3979305c",
        feature: "微信、Agent、分镜更新与 SupDance 定制共存",
        coupledUpstreamFiles: [
            "backend/internal/auth/auth.go",
            "backend/internal/database/migrations.go",
            "backend/internal/database/wechat_migration_test.go",
            "backend/internal/repository/oauth.go",
            "backend/internal/repository/cloud_agent_lifecycle_race_test.go",
            "web/src/components/canvas/canvas-script-editor.tsx",
            "web/src/components/canvas/canvas-script-editor-model.ts",
            "web/src/components/canvas/canvas-script-editor-production.tsx",
            "web/src/pages/projects/studio/project-asset-audit.tsx",
            "web/src/pages/projects/studio/segment-project-images.tsx",
            "web/test/editor-filmstrip-media.test.ts",
            "web/test/channel-model-templates.interaction.test.ts",
            "web/test/fixtures/channel-model-templates.harness.tsx",
        ],
        files: ["backend/internal/supdance/socialauth/service.go", "docs/supdance/UPSTREAM_20261114.md"],
        reason: "保留已发布 Schema 1–102 并将上游 102–104 顺延为 103–105；隔离同名 OAuth 绑定方法，保留 Codex、主题、八语言和本站生成与账务合同。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-i18n-unified-eight-locales",
        upstreamBaseline: "v1.8.5",
        feature: "上游国际化统一八语言及翻译管理发布",
        coupledUpstreamFiles: [
            ".github/workflows/quality.yml",
            "backend/internal/app/supdance_i18n_plugin.go",
            "backend/internal/app/supdance_i18n_plugin_test.go",
            "backend/internal/app/supdance_i18n_publication_test.go",
            "web/build/static-ui-i18n.ts",
            "web/index.html",
            "web/public/welcome/credits.html",
            "web/src/welcome-application.tsx",
            "web/src/pages/admin/components/access-settings-panel.tsx",
            "web/src/components/auth/auth-dialog.tsx",
            "web/src/lib/image-quality.ts",
            "web/src/components/canvas/canvas-portrait-texture-popover.tsx",
            "web/src/components/canvas/previs/previs-add-dialog.tsx",
            "web/src/components/canvas/previs/previs-inspectors.tsx",
            "web/src/lib/audio-generation.ts",
            "web/src/lib/drama/drama-styles.ts",
            "web/src/pages/projects/style-detail-modal.tsx",
            "web/src/pages/workbench/workbench-scene-library.tsx",
            "web/src/components/canvas/canvas-style-picker-modal.tsx",
            "web/src/components/canvas/canvas-node-camera-dialog.tsx",
            "web/src/pages/workbench/workbench-presets.ts",
            "web/src/pages/workbench/workbench-composer.tsx",
            "web/src/pages/create/creation-types.ts",
            "web/src/themes/longying-ink/marks.tsx",
            "web/src/themes/yunhe-xianguan/marks.tsx",
            "web/src/services/api/error-codes.ts",
            "web/bun.lock",
            "web/package.json",
            "web/scripts/generate-public-pricing.py",
            "web/scripts/i18n-draft.mjs",
            "web/scripts/i18n-scan.mjs",
            "web/scripts/i18n-static-ui.ts",
            "web/scripts/i18n-sync-backend.mjs",
            "web/scripts/i18n-sync-pricing.mjs",
            "web/scripts/i18n/source-scanner.mjs",
            "web/scripts/previs-p0-chrome-e2e.mjs",
            "web/src/components/auth/auth-login-form.tsx",
            "web/src/components/canvas/canvas-cloud-agent-chat-ui.tsx",
            "web/src/components/canvas/canvas-drawing-excalidraw-editor.tsx",
            "web/src/components/canvas/canvas-drawing-tldraw-editor.tsx",
            "web/src/components/canvas/previs/previs-viewport.tsx",
            "web/src/components/layout/app-providers.tsx",
            "web/src/components/layout/language-menu.tsx",
            "web/src/components/layout/site-compliance-footer.tsx",
            "web/src/components/model-picker.tsx",
            "web/src/i18n/additional-catalogs.ts",
            "web/src/i18n/catalog-utils.ts",
            "web/src/i18n/catalogs.ts",
            "web/src/i18n/index.ts",
            "web/src/i18n/interface-text.ts",
            "web/src/i18n/interpolation.ts",
            "web/src/i18n/locales.ts",
            "web/src/i18n/message-key.ts",
            "web/src/i18n/messages/areas/account/index.ts",
            "web/src/i18n/messages/areas/canvasA/index.ts",
            "web/src/i18n/messages/areas/canvasB/index.ts",
            "web/src/i18n/messages/areas/canvasC/index.ts",
            "web/src/i18n/messages/areas/canvasPage/index.ts",
            "web/src/i18n/messages/areas/compact-picker.ts",
            "web/src/i18n/messages/areas/create/index.ts",
            "web/src/i18n/messages/areas/drama/index.ts",
            "web/src/i18n/messages/areas/ecommerce/index.ts",
            "web/src/i18n/messages/areas/library/index.ts",
            "web/src/i18n/messages/areas/upstream/index.ts",
            "web/src/i18n/messages/es-ES.json",
            "web/src/i18n/messages/interface.json",
            "web/src/i18n/messages/zh-TW.json",
            "web/src/lib/inspirations/category-i18n.ts",
            "web/src/lib/inspirations/category-locales.json",
            "web/src/pages/admin/components/channel-model-cost-summary.tsx",
            "web/src/pages/admin/logical-models/logical-models-page.tsx",
            "web/src/pages/admin/settings/runtime-policy-settings-page.tsx",
            "web/src/pages/admin/traffic/traffic-page.tsx",
            "web/src/pages/admin/users/users-columns.tsx",
            "web/src/pages/admin/users/users-panel.tsx",
            "web/src/pages/auth/auth-scene.tsx",
            "web/src/pages/create/creation-workspace.tsx",
            "web/src/pages/skills/skill-install-modal.tsx",
            "web/src/router.tsx",
            "web/src/stores/use-locale-store.ts",
            "web/src/styles/globals.css",
            "web/vite.config.ts",
        ],
        files: [
            "web/build/static-ui-i18n.ts",
            "web/build/runtime-catalogs.ts",
            "web/build/read-runtime-catalogs.ts",
            "web/src/i18n/locale-preference.ts",
            "web/src/i18n/runtime-catalogs.ts",
            "web/src/i18n/catalog-namespaces.ts",
            "web/src/supdance/plugins/i18n/managed-catalog.ts",
            "docs/supdance/I18N_UNIFICATION.md",
        ],
        reason: "统一宿主语言状态和资源，保留管理审核及旧译文，修复发布竞争与导入原子性；构建期只转换明确静态界面文字。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-dark-startup",
        upstreamBaseline: "v1.8.7.2",
        feature: "官网启动、默认深色与登录页品牌",
        coupledUpstreamFiles: [
            "web/build/startup-chunks.ts",
            "web/index.html",
            "web/src/main.tsx",
            "web/src/components/ai/ai-message-markdown.tsx",
            "web/src/components/auth/auth-session-hydrator.tsx",
            "web/src/components/canvas/canvas-text-editor-modal.tsx",
            "web/src/lib/canvas/canvas-sync-rebase.ts",
            "web/src/lib/canvas/canvas-text-merge.ts",
            "web/src/lib/module-preload.ts",
            "web/src/lib/preloadable-lazy.ts",
            "web/src/router.tsx",
            "web/src/stores/use-theme-store.ts",
            "web/src/stores/use-appearance-store.ts",
            "web/src/pages/auth/auth-scene.tsx",
            "web/src/pages/create/creation-workspace.tsx",
            "web/src/services/api/auth.ts",
            "web/src/services/user-data-sync.ts",
        ],
        files: [
            "web/public/pricing.html",
            "web/public/pricing-i18n.js",
            "web/src/components/ai/ai-message-markdown-renderer.tsx",
            "web/src/lib/canvas/canvas-rich-text-merge.ts",
            "web/src/pages/create/creation-lyrics-editor-modal.tsx",
            "web/src/services/api/auth-session-prefetch.ts",
        ],
        reason: "创作入口并行预加载首屏资源和会话，画布富文本按需加载。首次绘制采用已保存的设备主题，缺省使用深色。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-gallery-compliance",
        upstreamBaseline: "v1.8.5",
        feature: "灵感大厅公开控制与逐条限制",
        coupledUpstreamFiles: [
            "web/src/components/ui/base/list-search-input.tsx",
            "backend/internal/handler/api.go",
            "backend/internal/handler/inspiration_feed.go",
            "backend/internal/app/inspiration_feed_bridge.go",
            "web/src/router.tsx",
            "web/src/pages/create/index.tsx",
            "web/src/pages/create/creation-inspirations.ts",
            "web/src/pages/create/creation-workspace-empty.tsx",
            "web/src/pages/inspirations/index.tsx",
            "web/src/pages/inspirations/inspiration-detail-modal.tsx",
            "web/src/pages/inspirations/inspirations.css",
            "web/src/lib/inspirations/catalog.ts",
            "web/src/services/inspiration-catalog.ts",
            "web/src/pages/admin/components/feature-availability-panel.tsx",
            "web/vite.config.ts",
            "nginx.conf",
        ],
        files: [
            "backend/internal/supdance/gallery/gallery.go",
            "backend/internal/supdance/gallery/catalog.go",
            "backend/internal/supdance/gallery/curation.go",
            "backend/internal/supdance/gallery/originals.json",
            "backend/internal/app/supdance_inspiration_curation.go",
            "backend/internal/handler/supdance_inspiration_curation.go",
            "backend/internal/handler/supdance_gallery.go",
            "web/src/supdance/plugins/compact-model-picker/gallery-admin.tsx",
            "web/build/private-inspirations.ts",
        ],
        reason: "目录、精选、翻译、缩略图和上新共用公开控制。策展版本按稳定案例 ID 叠加在原目录上，发布与回滚不改变审核状态。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-upstream-185-preservation",
        upstreamBaseline: "v1.8.5+main@bae6a36c",
        feature: "上游历史同步、MCP 与本站插件兼容",
        coupledUpstreamFiles: [
            "backend/internal/database/migrations.go",
            "web/src/components/canvas/canvas-cloud-agent-connectors.tsx",
            "web/src/components/canvas/canvas-cloud-agent-panel.tsx",
            "web/src/components/model-picker.tsx",
            "web/src/pages/create/index.tsx",
            "web/src/services/provider-neutral-generation-effects.ts",
        ],
        files: ["web/src/components/canvas/use-codex-connector.ts", "web/src/supdance/plugins/i18n/locales/creation-sources.ts", "docs/supdance/UPSTREAM_V1_8_5_SOURCE_MERGE.md"],
        reason: "保留已发布 Schema 1–99 并将新增迁移顺延至 100–102；Codex 与真实 MCP 连接器并存，简洁选择器仍受后台设置控制。保留音乐、身份桥、时间线精修、多语言及跨标签生成副作用强互斥。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-one-identity-community",
        upstreamBaseline: "v1.8.4.1@9b1523b9",
        feature: "ONE 身份连接与只读主站钱包、社区资产",
        coupledUpstreamFiles: ["backend/internal/auth/account.go", "backend/internal/handler/api.go", "web/src/router.tsx", "web/src/components/auth/require-auth.tsx", "web/src/pages/create/index.tsx", "docker-compose.deploy.yml", ".env.example"],
        files: [
            "backend/internal/app/supdance_federation.go",
            "backend/internal/app/supdance_federation_assets.go",
            "backend/internal/handler/supdance_federation.go",
            "backend/internal/supdance/federation/ticket.go",
            "web/src/supdance/federation/connect-one.tsx",
            "web/src/supdance/federation/community-handoff.tsx",
        ],
        reason: "双方独立签名密钥、短时单用途凭据、显式账户灰度；绑定复用现有身份复验。钱包和媒体只读，旧积分不换发。登录保留片段请求，社区提示词仅由用户主动追加，不改变模型或发起付费生成。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-delivery-integrity",
        upstreamBaseline: "v1.8.4.1@ac044960",
        feature: "音乐共享宿主钱包并移除退役视觉插件",
        coupledUpstreamFiles: [
            "web/src/application.tsx",
            "web/src/components/layout/app-providers.tsx",
            "web/src/layouts/user-layout.tsx",
            "web/src/pages/admin/components/admin-shell.tsx",
            "web/src/pages/admin/plugins/plugins-page.tsx",
            "web/src/router.tsx",
            "web/src/hooks/use-wallet-balance.ts",
            "backend/internal/app/plugin_management.go",
            "backend/internal/handler/api.go",
            "backend/internal/handler/supdance_i18n.go",
            "backend/internal/handler/openapi.yaml",
        ],
        files: [
            "web/src/supdance/plugins/music-generation/components/music-form.tsx",
            "web/src/supdance/plugins/music-generation/components/music-advanced-dialog.tsx",
            "web/src/supdance/plugins/music-generation/stores/use-music-store.ts",
            "web/test/music-wallet-sync.test.ts",
            "web/test/fixtures/music-wallet-sync.harness.tsx",
        ],
        reason: "基础、高级音乐与顶栏共用用户隔离的钱包查询；移除视觉运行时、管理端和注册，恢复宿主主题与加载器。保留模型选择器及历史配置、审计、资产和账本。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-x-purchase-measurement",
        upstreamBaseline: "v1.8.0@2fe3ca13",
        feature: "用户同意后的 X 付款成功衡量",
        coupledUpstreamFiles: ["web/src/application.tsx", "web/src/components/payment/use-payment-order-flow.tsx"],
        files: ["web/src/supdance/marketing/x-purchase.ts", "web/src/supdance/marketing/consent.tsx"],
        reason: "从已确认入账订单发送真实金额和币种，沙盒及历史订单不发送，广告失败不影响支付。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-social-auth-account-integrity",
        upstreamBaseline: "v1.8.3@ee6c0ee2",
        feature: "三方账号绑定、入站与会话安全",
        coupledUpstreamFiles: [
            "backend/internal/app/protocol_registry.go",
            "backend/internal/auth/account.go",
            "backend/internal/auth/auth.go",
            "backend/internal/auth/password_reset.go",
            "backend/internal/auth/registration.go",
            "backend/internal/auth/verification.go",
            "backend/internal/repository/account.go",
            "backend/internal/repository/oauth.go",
            "backend/internal/repository/repository_channels_settings.go",
            "backend/internal/repository/repository_users.go",
            "web/src/components/layout/user-profile-modal.tsx",
            "web/src/pages/settings/index.tsx",
            "web/src/pages/settings/profile-pane.tsx",
        ],
        files: ["backend/internal/app/supdance_social_auth_plugin.go", "backend/internal/handler/social_auth.go", "backend/internal/supdance/socialauth/service.go", "web/src/supdance/plugins/social-auth/components/social-account-bindings.tsx"],
        reason: "保持系统应用可用性、宿主注册与邮箱验证策略、身份会话事务约束及两个个人资料入口一致。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-stripe-payment",
        upstreamBaseline: "v1.8.7.2@7da66551",
        feature: "Stripe 托管收银台与固定 Webhook 入口",
        coupledUpstreamFiles: [
            "backend/go.mod",
            "backend/go.sum",
            "backend/payment-sdk/types.go",
            "backend/internal/app/payment.go",
            "backend/internal/app/payment_reconciliation.go",
            "backend/internal/handler/openapi.yaml",
            "web/src/components/payment-brand-icons.tsx",
            "web/src/pages/admin/payments/payments-page.tsx",
        ],
        files: ["backend/internal/supdance/stripepayment/provider.go", "supdance/plugins/supdance-payment-stripe/manifest.json"],
        reason: "传递 Checkout Session 标识及已验签配置版本，复用商品、收件箱和权益账本。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-waffo-enterprise-payment",
        upstreamBaseline: "v1.8.0@2fe3ca13",
        feature: "Waffo 企业版沙盒宿主支付合同",
        coupledUpstreamFiles: ["backend/payment-sdk/types.go", "backend/internal/app/payment.go", "backend/internal/app/payment_providers.go", "backend/internal/handler/payment.go", "backend/internal/repository/payment.go"],
        files: ["backend/internal/supdance/waffopayment/provider.go", "supdance/plugins/supdance-payment-waffo-enterprise/manifest.json"],
        reason: "真实买家字段、指定测试用户、签名应答及下单交易号绑定复用宿主账本",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-compact-model-picker",
        upstreamBaseline: "v1.8.0@2fe3ca13",
        feature: "模型选择器及其独立管理面板",
        coupledUpstreamFiles: [
            "web/src/components/model-picker.tsx",
            "web/src/styles/workspace-product.css",
            "web/src/router.tsx",
            "web/src/i18n/areas.ts",
            "web/src/lib/plugins/builtin/index.ts",
            "web/src/pages/admin/components/admin-shell.tsx",
            "web/src/pages/admin/plugins/plugins-page.tsx",
            "backend/internal/handler/api.go",
            "backend/internal/handler/openapi.yaml",
        ],
        files: [
            "web/src/supdance/plugins/compact-model-picker/settings.ts",
            "web/src/supdance/plugins/compact-model-picker/admin.tsx",
            "backend/internal/handler/supdance_compact_picker.go",
            "backend/internal/app/supdance_compact_picker.go",
            "backend/internal/supdance/compactpicker/settings.go",
            "supdance/plugins/supdance-compact-model-picker/manifest.json",
            "web/test/fixtures/compact-model-picker.harness.tsx",
            "web/test/fixtures/compact-picker-music-case.tsx",
            "web/src/supdance/plugins/music-generation/components/music-form.tsx",
        ],
        reason: "上游同步后验证工作台仍加载品牌与模型双栏，控制面板可保存配置，停用后恢复宿主选择器。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-profile-router-host",
        upstreamBaseline: "v1.8.0@2fe3ca13",
        feature: "全局账户浮窗的路由上下文与跨页面持久挂载",
        coupledUpstreamFiles: ["web/src/components/layout/app-providers.tsx", "web/src/router.tsx"],
        files: [
            "web/src/components/layout/app-providers.tsx",
            "web/src/router.tsx",
            "web/src/components/layout/user-profile-modal.tsx",
            "web/src/supdance/adapters/router-hosts.tsx",
            "web/test/profile-router-host.test.ts",
            "web/test/fixtures/profile-router-host.harness.tsx",
        ],
        reason: "上游资料面板使用路由导航与查询参数；账户浮窗移到统一路由根节点，避免全局 Provider 外挂载导致打开账户时整页崩溃。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-native-upstream-ui",
        upstreamBaseline: "v1.8.0@2fe3ca13",
        feature: "上游扩展界面原生六语补齐",
        coupledUpstreamFiles: [
            "web/src/i18n/areas.ts",
            "web/src/components/canvas/canvas-agent-hud.tsx",
            "web/src/components/canvas/canvas-cloud-agent-media-batch-bar.tsx",
            "web/src/pages/admin/components/channel-model-token-rules.tsx",
            "web/src/pages/create/creation-workspace-empty.tsx",
            "web/src/pages/create/creation-workspace.tsx",
        ],
        files: [
            "web/src/i18n/areas.ts",
            "web/src/i18n/messages/areas/upstream/index.ts",
            "web/src/components/canvas/canvas-agent-hud.tsx",
            "web/src/components/canvas/canvas-cloud-agent-media-batch-bar.tsx",
            "web/src/pages/admin/components/channel-model-token-rules.tsx",
            "web/src/pages/create/creation-workspace-empty.tsx",
            "web/test/upstream-native-i18n.test.tsx",
        ],
        reason: "使用宿主同一 i18next 实例与六语区域目录，显式翻译界面、状态与无障碍名称；任务枚举、计价字段、规则取值、用户内容与提示词保持原值。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-upstream-1.8-pricing-and-title",
        upstreamBaseline: "v1.8.0@2fe3ca13",
        feature: "上游新界面国际化与计价接缝",
        coupledUpstreamFiles: ["web/src/lib/model-pricing.ts", "web/src/lib/workspace-page-title.ts", "web/src/pages/projects/studio/asset-transfer.tsx", "web/src/pages/projects/studio/episode-delete-modal.tsx"],
        files: ["web/src/lib/model-pricing.ts", "web/src/lib/workspace-page-title.ts", "web/src/pages/projects/studio/asset-transfer.tsx", "web/src/pages/projects/studio/episode-delete-modal.tsx"],
        reason: "保留既有上下文售价区间，合并上游分时规则并显式国际化；顶栏与标签页共用标题入口保留音乐。数据库83历史与计费快照沿已有接缝保留。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-postgres-test-isolation",
        upstreamBaseline: "main@b2c8b2e8",
        feature: "并行PostgreSQL测试库隔离",
        coupledUpstreamFiles: [],
        files: ["backend/internal/app/project_name_conflict_test.go"],
        reason: "临时schema使用强随机标识，避免并行子测试在同一时钟粒度内创建同名schema；生产路径不变。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-existing-legal-template-brand",
        upstreamBaseline: "main@b2c8b2e8",
        feature: "保留既有法律模板品牌标识",
        coupledUpstreamFiles: [],
        files: ["web/src/supdance/plugins/html-page-manager/templates/index.ts", "web/public/supdance-mark.png"],
        reason: "保留原工作区条款与AUP默认模板的品牌图片。独立HTML沿用已有品牌黑底与标识边界，不覆盖用户已保存的页面内容。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-social-icon-resource-regression",
        upstreamBaseline: "main@b2c8b2e8",
        feature: "保留登录品牌图标资源权限回归",
        coupledUpstreamFiles: [],
        files: ["backend/internal/app/social_brand_icons_test.go", "backend/internal/handler/social_brand_icons_test.go"],
        reason: "保留原工作区待提交的公开图标字节、管理员访问边界与取消配置后不可读取的回归证据。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-generation-prompt-screening",
        upstreamBaseline: "main@b2c8b2e8",
        feature: "图片视频生成前提示词筛查",
        coupledUpstreamFiles: [".env.example", "backend/internal/app/service.go", "backend/internal/app/provider.go", "backend/internal/app/model_router_attempts.go", "backend/internal/handler/custom_proxy.go"],
        files: ["backend/internal/supdance/contentsafety/waffo.go", "backend/internal/supdance/contentsafety/waffo_test.go", "backend/internal/app/prompt_screening.go", "backend/internal/app/prompt_screening_test.go", "docs/supdance/PROMPT_SCREENING.md"],
        reason: "隔离商户签名和第三方协议；仅允许明确通过的图片视频提示词，拒绝筛查失败后的供应商切换和原始 relay 创建绕过。默认关闭，启用须完成配置与外发授权。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-model-brand-mode-preservation",
        upstreamBaseline: "main@b2c8b2e8",
        feature: "保留模型品牌与当前视频输入过滤",
        coupledUpstreamFiles: ["web/src/components/model-logo.tsx", "web/src/components/model-picker.tsx", "web/src/lib/model-picker-groups.ts"],
        files: [
            "web/src/components/model-logo.tsx",
            "web/src/components/model-picker.tsx",
            "web/src/lib/model-picker-groups.ts",
            "web/src/supdance/brand/model-logo-extensions.ts",
            "web/src/supdance/brand/mureka.png",
            "web/test/model-picker-groups.test.ts",
        ],
        reason: "保留既有 Mureka 品牌图标，按当前视频输入过滤选项，保留模型启用状态及图生视频能力。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-site-closure-interfaces",
        upstreamBaseline: "main@b2c8b2e8",
        feature: "网站六语、访客入口与文本上下文计费",
        coupledUpstreamFiles: [
            "backend/internal/app/analytics_enrich.go",
            "backend/internal/app/channel_model_pricing.go",
            "backend/internal/app/channel_models.go",
            "backend/internal/app/channel_models_pricing.go",
            "backend/internal/app/channel_transfer.go",
            "backend/internal/app/credit_cost.go",
            "backend/internal/app/finance.go",
            "backend/internal/app/model_catalog.go",
            "backend/internal/app/price_validation.go",
            "backend/internal/database/migrations.go",
            "backend/internal/model/credit_cost.go",
            "backend/internal/model/models_channel.go",
            "backend/internal/model/models_finance.go",
            "backend/internal/model/token_price_bands.go",
            "backend/internal/repository/finance_billing.go",
            "backend/internal/repository/logical_models.go",
            "web/src/components/layout/app-top-nav.tsx",
            "web/src/components/layout/workspace-guest-actions.tsx",
            "web/src/i18n/messages/areas/account/de-DE.ts",
            "web/src/i18n/messages/areas/account/en-US.ts",
            "web/src/i18n/messages/areas/account/fr-FR.ts",
            "web/src/i18n/messages/areas/account/ja-JP.ts",
            "web/src/i18n/messages/areas/account/ko-KR.ts",
            "web/src/i18n/messages/areas/account/zh-CN.ts",
            "web/src/i18n/messages/de-DE.ts",
            "web/src/i18n/messages/en-US.ts",
            "web/src/i18n/messages/fr-FR.ts",
            "web/src/i18n/messages/ja-JP.ts",
            "web/src/i18n/messages/ko-KR.ts",
            "web/src/i18n/messages/zh-CN.ts",
            "web/src/lib/user-session.ts",
            "web/src/pages/admin/components/channel-model-price-tier-fields.tsx",
            "web/src/pages/admin/components/channel-model-price-tier-form.ts",
            "web/src/pages/ecommerce/agent-feed.tsx",
            "web/src/pages/ecommerce/canvas-arrange-bar.tsx",
            "web/src/pages/ecommerce/compact-history.tsx",
            "web/src/pages/ecommerce/creation-options.tsx",
            "web/src/pages/ecommerce/creative-options-panel.tsx",
            "web/src/pages/ecommerce/direction-cards.tsx",
            "web/src/pages/ecommerce/fact-review.tsx",
            "web/src/pages/ecommerce/flow-steps.tsx",
            "web/src/pages/ecommerce/generation-confirmation.tsx",
            "web/src/pages/ecommerce/index.tsx",
            "web/src/pages/ecommerce/market-picker.tsx",
            "web/src/pages/ecommerce/marketing-material-picker.tsx",
            "web/src/pages/ecommerce/model-picker.tsx",
            "web/src/pages/ecommerce/output-gallery.tsx",
            "web/src/pages/ecommerce/planning-activity.tsx",
            "web/src/pages/ecommerce/project-history.tsx",
            "web/src/pages/ecommerce/reference-mode-panel.tsx",
            "web/src/pages/ecommerce/reference-uploader.tsx",
            "web/src/pages/ecommerce/result-canvas.tsx",
            "web/src/pages/ecommerce/result-gallery.tsx",
            "web/src/pages/ecommerce/result-image.tsx",
            "web/src/pages/ecommerce/skill-picker.tsx",
            "web/src/pages/ecommerce/style-picker.tsx",
            "web/src/pages/ecommerce/submitted-request.tsx",
            "web/src/pages/ecommerce/task-queue.tsx",
            "web/src/pages/projects/asset-scheme.tsx",
            "web/src/pages/projects/chapter-pick-list.tsx",
            "web/src/pages/projects/create.tsx",
            "web/src/pages/projects/detail.tsx",
            "web/src/pages/projects/drama-model-picker.tsx",
            "web/src/pages/projects/drama-shared.tsx",
            "web/src/pages/projects/index.tsx",
            "web/src/pages/projects/prompt-skill.tsx",
            "web/src/pages/projects/step-settings.tsx",
            "web/src/pages/projects/storyboard-rules.tsx",
            "web/src/pages/projects/studio/cast-library-picker.tsx",
            "web/src/pages/projects/studio/cast-looks.tsx",
            "web/src/pages/projects/studio/cast-voice.tsx",
            "web/src/pages/projects/studio/chapter-picker.tsx",
            "web/src/pages/projects/studio/episode-rail.tsx",
            "web/src/pages/projects/studio/episode-source.tsx",
            "web/src/pages/projects/studio/final-view.tsx",
            "web/src/pages/projects/studio/genesis.tsx",
            "web/src/pages/projects/studio/job-detail.tsx",
            "web/src/pages/projects/studio/panels.tsx",
            "web/src/pages/projects/studio/queue-bar.tsx",
            "web/src/pages/projects/studio/script-view.tsx",
            "web/src/pages/projects/studio/segment-dialog.tsx",
            "web/src/pages/projects/studio/segment-parts.tsx",
            "web/src/pages/projects/studio/storyboard.tsx",
            "web/src/pages/projects/studio/take-list.tsx",
            "web/src/pages/projects/studio/use-studio.ts",
            "web/src/pages/projects/style-picker.tsx",
            "web/src/pages/welcome/index.tsx",
            "web/src/pages/welcome/welcome.css",
            "web/src/services/api/logical-models.ts",
            "web/src/services/api/wallet.ts",
        ],
        files: [
            "backend/internal/app/analytics_enrich.go",
            "backend/internal/app/channel_model_pricing.go",
            "backend/internal/app/channel_models.go",
            "backend/internal/app/channel_models_pricing.go",
            "backend/internal/app/channel_transfer.go",
            "backend/internal/app/credit_cost.go",
            "backend/internal/app/finance.go",
            "backend/internal/app/model_catalog.go",
            "backend/internal/app/price_validation.go",
            "backend/internal/database/migrations.go",
            "backend/internal/model/credit_cost.go",
            "backend/internal/model/models_channel.go",
            "backend/internal/model/models_finance.go",
            "backend/internal/model/token_price_bands.go",
            "backend/internal/repository/finance_billing.go",
            "backend/internal/repository/logical_models.go",
            "web/src/components/layout/app-top-nav.tsx",
            "web/src/components/layout/workspace-guest-actions.tsx",
            "web/src/i18n/messages/areas/account/de-DE.ts",
            "web/src/i18n/messages/areas/account/en-US.ts",
            "web/src/i18n/messages/areas/account/fr-FR.ts",
            "web/src/i18n/messages/areas/account/ja-JP.ts",
            "web/src/i18n/messages/areas/account/ko-KR.ts",
            "web/src/i18n/messages/areas/account/zh-CN.ts",
            "web/src/i18n/messages/de-DE.ts",
            "web/src/i18n/messages/en-US.ts",
            "web/src/i18n/messages/fr-FR.ts",
            "web/src/i18n/messages/ja-JP.ts",
            "web/src/i18n/messages/ko-KR.ts",
            "web/src/i18n/messages/zh-CN.ts",
            "web/src/lib/user-session.ts",
            "web/src/pages/admin/components/channel-model-price-tier-fields.tsx",
            "web/src/pages/admin/components/channel-model-price-tier-form.ts",
            "web/src/pages/ecommerce/agent-feed.tsx",
            "web/src/pages/ecommerce/canvas-arrange-bar.tsx",
            "web/src/pages/ecommerce/compact-history.tsx",
            "web/src/pages/ecommerce/creation-options.tsx",
            "web/src/pages/ecommerce/creative-options-panel.tsx",
            "web/src/pages/ecommerce/direction-cards.tsx",
            "web/src/pages/ecommerce/fact-review.tsx",
            "web/src/pages/ecommerce/flow-steps.tsx",
            "web/src/pages/ecommerce/generation-confirmation.tsx",
            "web/src/pages/ecommerce/index.tsx",
            "web/src/pages/ecommerce/market-picker.tsx",
            "web/src/pages/ecommerce/marketing-material-picker.tsx",
            "web/src/pages/ecommerce/model-picker.tsx",
            "web/src/pages/ecommerce/output-gallery.tsx",
            "web/src/pages/ecommerce/planning-activity.tsx",
            "web/src/pages/ecommerce/project-history.tsx",
            "web/src/pages/ecommerce/reference-mode-panel.tsx",
            "web/src/pages/ecommerce/reference-uploader.tsx",
            "web/src/pages/ecommerce/result-canvas.tsx",
            "web/src/pages/ecommerce/result-gallery.tsx",
            "web/src/pages/ecommerce/result-image.tsx",
            "web/src/pages/ecommerce/skill-picker.tsx",
            "web/src/pages/ecommerce/style-picker.tsx",
            "web/src/pages/ecommerce/submitted-request.tsx",
            "web/src/pages/ecommerce/task-queue.tsx",
            "web/src/pages/projects/asset-scheme.tsx",
            "web/src/pages/projects/chapter-pick-list.tsx",
            "web/src/pages/projects/create.tsx",
            "web/src/pages/projects/detail.tsx",
            "web/src/pages/projects/drama-model-picker.tsx",
            "web/src/pages/projects/drama-shared.tsx",
            "web/src/pages/projects/index.tsx",
            "web/src/pages/projects/prompt-skill.tsx",
            "web/src/pages/projects/step-settings.tsx",
            "web/src/pages/projects/storyboard-rules.tsx",
            "web/src/pages/projects/studio/cast-library-picker.tsx",
            "web/src/pages/projects/studio/cast-looks.tsx",
            "web/src/pages/projects/studio/cast-voice.tsx",
            "web/src/pages/projects/studio/chapter-picker.tsx",
            "web/src/pages/projects/studio/episode-rail.tsx",
            "web/src/pages/projects/studio/episode-source.tsx",
            "web/src/pages/projects/studio/final-view.tsx",
            "web/src/pages/projects/studio/genesis.tsx",
            "web/src/pages/projects/studio/job-detail.tsx",
            "web/src/pages/projects/studio/panels.tsx",
            "web/src/pages/projects/studio/queue-bar.tsx",
            "web/src/pages/projects/studio/script-view.tsx",
            "web/src/pages/projects/studio/segment-dialog.tsx",
            "web/src/pages/projects/studio/segment-parts.tsx",
            "web/src/pages/projects/studio/storyboard.tsx",
            "web/src/pages/projects/studio/take-list.tsx",
            "web/src/pages/projects/studio/use-studio.ts",
            "web/src/pages/projects/style-picker.tsx",
            "web/src/pages/welcome/index.tsx",
            "web/src/pages/welcome/welcome.css",
            "web/src/services/api/logical-models.ts",
            "web/src/services/api/wallet.ts",
        ],
        reason: "原生 i18next 专属页面接入、共享访客及法务入口、订单冻结上下文与缓存时长分档；不改用户原文和赠金返佣。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-agent-snapshot-throttle",
        upstreamBaseline: "main@8de0a239",
        feature: "Agent 画布快照实际请求的最短刷新间隔",
        coupledUpstreamFiles: ["web/src/services/agent-canvas-sync.ts"],
        files: ["web/src/services/agent-canvas-sync.ts", "web/test/agent-canvas-sync.test.ts"],
        reason: "刷新函数同步准备之后再记录节流时间，避免准备耗时侵占实际请求之间的最短间隔；保留批量增量与单个在途请求约束。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-agent-cancellation-cleanup",
        upstreamBaseline: "main@8de0a239",
        feature: "Agent 取消后的并发清理重试",
        coupledUpstreamFiles: ["backend/internal/app/cloud_agent_runtime_media.go"],
        files: ["backend/internal/app/cloud_agent_runtime_media.go", "backend/internal/app/cloud_agent_diagnostics_test.go"],
        reason: "取消意图持久化后，清理与调度器的 revision 冲突须重读重试，保留已提交媒体任务和幂等取消事件。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-asset-form-viewport",
        upstreamBaseline: "v1.8.0",
        feature: "素材编辑弹窗保留可见操作区",
        coupledUpstreamFiles: ["web/src/pages/assets/index.tsx"],
        files: ["web/src/pages/assets/index.tsx"],
        reason: "限定弹窗高度并让表单正文独立滚动，使矮窗口和手机上仍能直接保存或取消。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-music-original-asset-titles",
        upstreamBaseline: "v1.7.3.5",
        feature: "共享资产卡片和详情保留用户标题原文",
        coupledUpstreamFiles: ["web/src/pages/assets/asset-library-cards.tsx", "web/src/pages/assets/asset-library-panels.tsx"],
        files: ["web/src/pages/assets/asset-library-cards.tsx", "web/src/pages/assets/asset-library-panels.tsx"],
        reason: "阻止界面或浏览器的 DOM 翻译改写音乐及其他用户作品标题，不改变资产查询与操作。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-music-island-workflow",
        upstreamBaseline: "v1.9.0",
        feature: "音乐生成岛的账号隔离、封面加载与视频创作回填",
        coupledUpstreamFiles: ["web/src/components/cached-resource-image.tsx", "web/src/lib/user-session.ts", "web/src/pages/create/index.tsx"],
        files: [
            "web/src/components/cached-resource-image.tsx",
            "web/src/lib/user-session.ts",
            "web/src/pages/create/index.tsx",
            "web/src/supdance/plugins/music-generation/components/music-generation-island.tsx",
            "web/test/music-playback-continuity.test.ts",
        ],
        reason: "切换账号时停止旧任务和播放，封面未就绪时保留加载状态，MV 创作只回填文本。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-music-player-docking",
        upstreamBaseline: "v1.7.3.5",
        feature: "宿主浮动助手避让音乐播放器",
        coupledUpstreamFiles: [
            "web/src/components/canvas/canvas-cloud-agent-panel.tsx",
            "web/src/components/canvas/use-agent-launcher-position.ts",
            "web/src/components/layout/app-top-nav.tsx",
            "web/src/layouts/user-layout.tsx",
            "web/src/lib/canvas/agent-launcher-position.ts",
            "web/src/router.tsx",
        ],
        files: [
            "web/src/components/canvas/use-agent-launcher-position.ts",
            "web/src/layouts/user-layout.tsx",
            "web/src/lib/canvas/agent-launcher-position.ts",
            "web/src/router.tsx",
            "web/src/supdance/plugins/music-generation/components/waveform-player.tsx",
            "web/src/supdance/plugins/music-generation/pages/music-workbench-page.tsx",
            "web/test/agent-launcher-position.test.mjs",
        ],
        reason: "音乐工作台和独立播放页使用就地 Agent 入口，避免悬浮助手遮挡作品操作和播放控制。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-music-host-tasks",
        upstreamBaseline: "v1.7.3.5",
        feature: "音乐主站渠道、持久任务、归档和账务闭环",
        coupledUpstreamFiles: [
            "backend/internal/app/channel_models_test_call.go",
            "backend/internal/app/provider.go",
            "backend/internal/app/provider_audio.go",
            "backend/internal/app/provider_http_client.go",
            "backend/internal/app/provider_protocol.go",
            "backend/internal/app/provider_protocol_async.go",
            "backend/internal/app/provider_protocol_request.go",
            "backend/internal/app/task_creation.go",
            "backend/internal/app/task_media_assets.go",
            "backend/internal/app/task_worker.go",
            "web/src/components/layout/workspace-top-bar.tsx",
            "web/src/lib/workspace-route-modules.ts",
            "web/src/pages/admin/components/channel-model-editor.tsx",
            "web/src/pages/create/creation-workspace-messages.tsx",
            "web/src/pages/create/creation-workspace.tsx",
            "web/src/router.tsx",
            "web/src/stores/use-locale-store.ts",
        ],
        files: [
            "backend/internal/app/supdance_music_site.go",
            "backend/internal/app/supdance_music_reads.go",
            "backend/internal/app/supdance_music_recovery.go",
            "web/src/supdance/plugins/music-generation/services/music-site-api.ts",
            "web/src/supdance/plugins/music-generation/pages/music-track-page.tsx",
            "plugin-packages/runninghub-standard/manifest.json",
        ],
        reason: "音乐业务保持 SupDance 模块隔离；宿主适配共享歌词助手、音频分离轮询、回执记录、稳定资产与既有模型测试入口。",
        upgradeRisk: "HIGH",
    },
    {
        id: "supdance-agent-history-pagination",
        upstreamBaseline: "v1.7.3.5",
        feature: "Agent 历史分页的多语言与设计令牌适配",
        coupledUpstreamFiles: ["web/src/components/canvas/canvas-cloud-agent-panel-parts.tsx", "web/src/components/canvas/canvas-cloud-agent.css"],
        files: ["web/src/components/canvas/canvas-cloud-agent-panel-parts.tsx", "web/src/components/canvas/canvas-cloud-agent.css"],
        reason: "复用 SupDance common.load_more 词条与现有令牌，保留上游按 80 段展开历史的性能修复。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-upstream-stage2",
        upstreamBaseline: "v1.7.3.5",
        feature: "正式版隔离集成候选的电商侧栏准入与插件导航保留",
        coupledUpstreamFiles: ["web/src/components/layout/workspace-sidebar-nav.tsx"],
        files: ["web/src/components/layout/workspace-sidebar-nav.tsx", "web/test/music-hotplug-lifecycle.test.ts"],
        reason: "只参考 e1f8b8c9 的侧栏开关条件，使用现有 SupDance 词条，并保留音乐插件入口与登录守卫。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-guest-workspace-tools",
        upstreamBaseline: "v1.8.7.1",
        feature: "游客工作区工具导航与首次创作",
        coupledUpstreamFiles: [
            "backend/internal/handler/feature_availability.go",
            "web/src/layouts/user-layout.tsx",
            "web/src/pages/create/creation-product.css",
            "web/src/pages/create/index.tsx",
            "web/src/services/api/auth.ts",
            "web/src/stores/use-user-store.ts",
        ],
        files: ["web/src/supdance/guest-creation-draft.ts", "web/test/guest-creation-draft.test.ts"],
        reason: "游客侧栏读取后台开关，工具入口沿用现有登录与回跳流程，创作页恢复游客草稿。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-codex-agent-connector",
        upstreamBaseline: "v1.7.3",
        feature: "本机 SupDance Canvas Agent (Codex) 连接器发现、配对、SSE 与对话转发",
        coupledUpstreamFiles: [
            "web/src/components/canvas/canvas-cloud-agent-connectors.css",
            "web/src/components/canvas/canvas-cloud-agent-connectors.tsx",
            "web/src/components/canvas/canvas-cloud-agent-panel.tsx",
            "web/src/components/canvas/canvas-cloud-agent-settings.tsx",
        ],
        files: [
            "web/src/components/canvas/canvas-cloud-agent-connectors.css",
            "web/src/components/canvas/canvas-cloud-agent-connectors.tsx",
            "web/src/components/canvas/canvas-cloud-agent-panel.tsx",
            "web/src/components/canvas/canvas-cloud-agent-settings.tsx",
            "web/src/components/canvas/use-codex-connector.ts",
            "web/src/services/api/codex-connector.ts",
        ],
        reason: "在 Agent 设置的工具与连接页挂载本机 Codex 协作入口与状态机，同时保留上游云端 Agent 队列、附件和插话行为。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-workspace-governance",
        upstreamBaseline: "v1.7.3",
        feature: "SupDance 二开文档放行规则与 AI 编程工作区索引入口",
        coupledUpstreamFiles: [".gitignore", "AGENTS.md"],
        files: [".gitignore", "AGENTS.md"],
        reason: "上游 .gitignore 默认忽略 docs/*，需最小化放行 !docs/supdance/ 并在 AGENTS.md 末尾追加文档入口指针。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-wallet-checkout-presentation",
        upstreamBaseline: "v1.8.7.1@882a1d1a",
        feature: "积分套餐赠送明细、积分图标和支付品牌简称",
        reason: "复用上游充值入口、结算合同和主题令牌，品牌映射及积分显示规则留在 SupDance 扩展层。",
        coupledUpstreamFiles: ["web/src/components/layout/workspace-wallet-modal.tsx", "web/src/components/layout/workspace-wallet-topup.tsx", "web/src/components/layout/workspace-wallet-topup.css", "web/src/i18n/index.ts"],
        files: ["web/src/supdance/wallet-presentation.ts", "web/src/supdance/plugins/i18n/locales/wallet-checkout.ts", "web/test/payment-options.test.ts"],
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-i18n-plugin",
        upstreamBaseline: "v1.7.3",
        feature: "上游原生六语言与 SupDance 扩展词条：独立命名空间、共享语言菜单及后台词条编辑",
        coupledUpstreamFiles: [
            ".github/workflows/quality.yml",
            "web/src/pages/create/index.tsx",
            ".github/workflows/supdance-upstream-sync.yml",
            "scripts/verify-before-push.mjs",
            "web/package.json",
            "VERSION",
            "backend/internal/app/plugin_management.go",
            "backend/internal/handler/api.go",
            "web/src/lib/plugins/builtin/index.ts",
            "web/src/components/layout/app-changelog-dialog.tsx",
            "web/src/components/layout/app-changelog-modal.tsx",
            "web/src/components/layout/app-providers.tsx",
            "web/src/components/layout/site-compliance-footer.tsx",
            "web/src/components/layout/system-announcement-center.tsx",
            "web/src/components/layout/user-oss-settings-form.tsx",
            "web/src/components/layout/workspace-account-card.tsx",
            "web/src/components/layout/workspace-account-menu.tsx",
            "web/src/components/layout/workspace-sidebar-footer.tsx",
            "web/src/components/layout/workspace-sidebar-nav.tsx",
            "web/src/components/layout/workspace-top-bar.tsx",
            "web/src/components/layout/workspace-wallet-modal.tsx",
            "web/src/components/layout/workspace-wallet-topup.tsx",
            "web/src/pages/auth/auth-scene.tsx",
            "web/src/pages/auth/login.tsx",
            "web/src/pages/canvas/canvas-project-top-bar.tsx",
            "web/src/pages/admin/components/admin-shell.tsx",
            "web/src/pages/admin/plugins/plugins-page.tsx",
            "web/src/pages/settings/index.tsx",
            "web/src/pages/settings/model-default-grid.tsx",
            "web/src/pages/settings/profile-pane.tsx",
            "web/src/router.tsx",
        ],
        files: [
            "supdance/plugins/supdance-i18n/manifest.json",
            "backend/internal/supdance/i18n/types.go",
            "backend/internal/supdance/i18n/defaults.go",
            "backend/internal/supdance/i18n/manager.go",
            "backend/internal/supdance/i18n/workflow.go",
            "backend/internal/app/supdance_i18n_workflow.go",
            "web/scripts/i18n-scan.mjs",
            "web/scripts/i18n-draft.mjs",
            "backend/internal/app/supdance_i18n_plugin.go",
            "backend/internal/service/aliases_supdance.go",
            "backend/internal/handler/supdance_i18n.go",
            "web/src/supdance/plugins/i18n/index.ts",
            "web/src/supdance/plugins/i18n/types.ts",
            "web/src/supdance/plugins/i18n/api.ts",
            "web/src/supdance/plugins/i18n/store.ts",
            "web/src/supdance/adapters/upstream-i18n.ts",
            "web/src/supdance/plugins/i18n/locales/index.ts",
            "web/src/supdance/plugins/i18n/engine/translator.ts",
            "web/src/supdance/plugins/i18n/engine/dom-observer.ts",
            "web/src/supdance/plugins/i18n/engine/antd-locale.ts",
            "web/src/supdance/plugins/i18n/components/topbar-language-switcher.tsx",
            "web/src/supdance/plugins/i18n/components/i18n-runtime-host.tsx",
            "web/src/supdance/plugins/i18n/admin/i18n-settings-page.tsx",
            "web/src/supdance/plugins/i18n/admin/i18n-entries-page.tsx",
        ],
        reason: "上游原生语言菜单、设备偏好与 AntD locale 接管界面；保留扩展词条 namespace 与审核发布接口，停止 DOM 翻译和上游词条覆盖。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-native-auth-social-entry",
        upstreamBaseline: "v1.7.3.7",
        feature: "上游共用登录面板保留 SupDance 社交登录与协议确认",
        coupledUpstreamFiles: ["web/src/components/auth/auth-login-form.tsx"],
        files: ["web/src/components/auth/auth-login-form.tsx"],
        reason: "社交登录挂载点随上游登录/注册共用面板迁移，注册继续要求协议同意，不复制旧登录流程。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-music-plugin-gates",
        upstreamBaseline: "v1.7.3",
        feature: "音乐生成插件 (supdance-music-generation) 路由守卫、侧栏入口与创作岛模式药丸统一按清单 id 与服务端状态判定",
        coupledUpstreamFiles: ["web/src/components/auth/require-plugin.tsx", "web/src/lib/model-picker-groups.ts", "web/src/lib/model-pricing.ts", "web/src/pages/create/creation-workspace.tsx", "web/src/stores/use-plugin-store.ts"],
        files: [
            "web/src/components/auth/require-plugin.tsx",
            "web/src/lib/model-picker-groups.ts",
            "web/src/lib/model-pricing.ts",
            "web/src/pages/create/creation-workspace.tsx",
            "web/src/stores/use-plugin-store.ts",
            "web/src/supdance/plugins/music-generation/types.ts",
        ],
        reason: "上游路由守卫与入口显隐原先优先读取本地安装记录（ensurePlugin 新建记录默认 enabled=false）或别名 id（服务端无对应状态记录），会把服务端已生效的插件误判为停用；现统一收敛为 use-plugin-store 的 selectPluginEffectivelyEnabled（服务端 states -> 运行时 statuses -> 本地安装记录），插件 id 一律使用清单 id。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-legal-docs",
        upstreamBaseline: "v1.7.3",
        feature: "公开可访问的服务条款 (/terms) 与隐私政策 (/privacy) 页面，并在通用页脚挂接入口",
        coupledUpstreamFiles: ["web/src/router.tsx", "web/src/components/layout/site-compliance-footer.tsx"],
        files: ["web/src/router.tsx", "web/src/components/layout/site-compliance-footer.tsx"],
        reason: "收单机构（Waffo Pancake）账户审核要求条款与隐私政策在未登录状态可访问且从站内可达；上游仅有登录页内联的 /terms /privacy 死链，故在顶层路由注册公开页并在通用合规页脚补入口。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-public-about",
        upstreamBaseline: "v1.8.7.2",
        feature: "官网关于页唯一入口、历史路由重定向和内嵌交互",
        coupledUpstreamFiles: ["nginx.conf", "web/src/router.tsx", "web/vite.config.ts"],
        files: ["nginx.conf", "web/build/about-entry.ts", "web/src/router.tsx", "web/src/supdance/pages/html-viewer/about-document.ts", "web/vite.config.ts"],
        reason: "在通用 HTML 页面之前处理关于页历史入口，并在静态文件和 SPA 路由之间统一规范地址。关于页的按钮与导航规则由 SupDance 页面适配器维护。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-public-pricing",
        upstreamBaseline: "main@8de0a239",
        feature: "公开定价表入口和法律页共享导航",
        coupledUpstreamFiles: ["web/src/styles/globals.css", "web/src/pages/create/creation-product.css", "web/src/pages/create/index.tsx", "web/src/components/layout/workspace-sidebar-nav.tsx"],
        files: [
            "web/public/pricing.html",
            "web/public/pricing-i18n.js",
            "web/scripts/generate-public-pricing.py",
            "web/scripts/localize-managed-public.ts",
            "web/scripts/public-page-bridge.ts",
            "web/src/supdance/pages/legal/legal-header-nav.tsx",
            "web/src/supdance/pages/public-copy/routes.ts",
        ],
        reason: "统一保留并行任务已发布的静态价目表和入口，法律页样式限定 legal 作用域，静态页面链接使用完整导航。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-canvas-video-merge",
        upstreamBaseline: "v1.8.4.1@c8d274f4",
        feature: "画布多段剪辑与视频合并入口",
        coupledUpstreamFiles: [
            "web/src/pages/canvas/project.tsx",
            "web/src/pages/canvas/canvas-project-selection-toolbar.tsx",
            "web/src/pages/canvas/canvas-project-feedback.tsx",
            "web/src/pages/canvas/use-canvas-media-tools.ts",
            "web/src/lib/canvas/tool-registry/definitions/selection-toolbar-tools.tsx",
            "web/src/lib/canvas/tool-registry/tool-definition.ts",
            "web/src/lib/canvas/canvas-video-merge.ts",
            "web/src/lib/canvas/canvas-video-concat.ts",
            "web/src/components/canvas/canvas-script-node.tsx",
            "web/src/i18n/messages/areas/canvasPage/de-DE.ts",
            "web/src/i18n/messages/areas/canvasPage/en-US.ts",
            "web/src/i18n/messages/areas/canvasPage/fr-FR.ts",
            "web/src/i18n/messages/areas/canvasPage/ja-JP.ts",
            "web/src/i18n/messages/areas/canvasPage/ko-KR.ts",
            "web/src/i18n/messages/areas/canvasPage/zh-CN.ts",
        ],
        files: [
            "web/src/pages/canvas/project.tsx",
            "web/src/pages/canvas/canvas-project-selection-toolbar.tsx",
            "web/src/pages/canvas/canvas-project-feedback.tsx",
            "web/src/pages/canvas/use-canvas-media-tools.ts",
            "web/src/lib/canvas/tool-registry/definitions/selection-toolbar-tools.tsx",
            "web/src/lib/canvas/tool-registry/tool-definition.ts",
            "web/src/lib/canvas/canvas-video-merge.ts",
            "web/src/lib/canvas/canvas-video-concat.ts",
            "web/src/components/canvas/canvas-script-node.tsx",
            "web/test/canvas-video-concat.test.ts",
            "web/src/i18n/messages/areas/canvasPage/de-DE.ts",
            "web/src/i18n/messages/areas/canvasPage/en-US.ts",
            "web/src/i18n/messages/areas/canvasPage/fr-FR.ts",
            "web/src/i18n/messages/areas/canvasPage/ja-JP.ts",
            "web/src/i18n/messages/areas/canvasPage/ko-KR.ts",
            "web/src/i18n/messages/areas/canvasPage/zh-CN.ts",
        ],
        reason: "保留原有多段媒体剪辑和选中视频合并，复用上游串行 FFmpeg 队列；同时保留上游图片对比能力。",
        upgradeRisk: "MEDIUM",
    },
    {
        id: "supdance-drama-style-i18n",
        upstreamBaseline: "v1.8.4.1@c8d274f4",
        feature: "短剧造型与参考图片字段的原生六语界面",
        coupledUpstreamFiles: ["web/src/pages/projects/studio/cast-image-fields.tsx"],
        files: [
            "web/src/pages/projects/studio/cast-image-fields.tsx",
            "web/src/supdance/plugins/i18n/creation-text.ts",
            "web/src/supdance/plugins/i18n/locales/creation-sources.ts",
            "web/src/supdance/plugins/i18n/locales/creation/en-US.ts",
            "web/src/supdance/plugins/i18n/locales/creation/fr-FR.ts",
            "web/src/supdance/plugins/i18n/locales/creation/de-DE.ts",
            "web/src/supdance/plugins/i18n/locales/creation/ja-JP.ts",
            "web/src/supdance/plugins/i18n/locales/creation/ko-KR.ts",
        ],
        reason: "把造型、角色图片和分辨率回退界面接入原生 supdance-creation 六语词条，不翻译用户输入或生成参数。",
        upgradeRisk: "LOW",
    },
    {
        id: "supdance-canvas-timeline-editor",
        upstreamBaseline: "v1.8.4.1@c8d274f4",
        feature: "保留画布时间线、字幕和内置剪辑插件",
        coupledUpstreamFiles: [
            "web/src/pages/canvas/project.tsx",
            "web/src/components/canvas/canvas-node.tsx",
            "web/src/components/canvas/canvas-node-content.tsx",
            "web/src/constant/canvas.ts",
            "web/src/types/canvas.ts",
            "web/src/lib/canvas/node-registry/definitions/builtin-nodes.tsx",
            "web/src/lib/plugins/builtin/index.ts",
            "web/src/lib/plugins/plugin-types.ts",
            "web/src/lib/plugins/plugin-registry.ts",
            "web/src/i18n/messages/areas/canvasC/de-DE.ts",
            "web/src/i18n/messages/areas/canvasC/en-US.ts",
            "web/src/i18n/messages/areas/canvasC/fr-FR.ts",
            "web/src/i18n/messages/areas/canvasC/ja-JP.ts",
            "web/src/i18n/messages/areas/canvasC/ko-KR.ts",
            "web/src/i18n/messages/areas/canvasC/zh-CN.ts",
            "web/test/canvas-extension-nodes.test.ts",
            "web/test/provider-neutral-generation-effects.test.ts",
            "backend/internal/app/channel_model_pricing_test.go",
            "backend/internal/database/ark_private_assets_test.go",
            "backend/internal/database/drama_cast_styles_import_test.go",
            "backend/internal/database/migration_channel_websites_test.go",
            "backend/internal/database/migration_channel_websites_postgres_test.go",
        ],
        files: [
            "web/src/components/canvas/canvas-timeline-dialog.tsx",
            "web/src/components/canvas/canvas-subtitle-dialog.tsx",
            "web/src/lib/timeline/timeline-export.ts",
            "web/src/pages/canvas/use-canvas-timeline-asset-insert.ts",
            "web/src/lib/plugins/builtin/editor/index.ts",
            "web/src/types/timeline.ts",
        ],
        reason: "上游 v1.8.4.1 删除时间线编辑器、字幕工具和剪辑插件插槽。按本站要求保留这些能力，并与上游文本节点的 markdown 格式、图片对比共存。",
        upgradeRisk: "MEDIUM",
    },
] as const;

export const SUPDANCE_RESERVED_PLUGIN_PREFIX = "supdance-" as const;

export type SupDancePluginManifest = (PluginManifest | PluginManifestV2) & {
    minHostVersion?: string;
};

export type SupDancePluginCompatibilityReport = {
    compatible: boolean;
    pluginId: string;
    version: string;
    apiVersion: string;
    minHostVersion?: string;
    errors: string[];
};

const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const HOST_VERSION_REGEX = /^\d+\.\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?$/;

export function compareSemVer(a: string, b: string): number {
    const parse = (v: string) => {
        const cleaned = v.trim().replace(/^v/, "");
        const [core = "", pre = ""] = cleaned.split("-", 2);
        const nums = core.split(".").map((n) => Number.parseInt(n, 10) || 0);
        while (nums.length < 4) nums.push(0);
        return { nums, pre };
    };
    const pa = parse(a);
    const pb = parse(b);
    for (let i = 0; i < 4; i++) {
        if (pa.nums[i] !== pb.nums[i]) return pa.nums[i] > pb.nums[i] ? 1 : -1;
    }
    if (!pa.pre && pb.pre) return 1;
    if (pa.pre && !pb.pre) return -1;
    return pa.pre.localeCompare(pb.pre);
}

/**
 * 校验 SupDance 自定义插件清单是否满足宿主契约、最低兼容宿主版本与命名空间隔离规则。
 */
export function validateSupDancePluginManifest(manifest: SupDancePluginManifest, existingIds: ReadonlySet<string> = new Set(), hostVersion: string = SUPDANCE_HOST_VERSION): SupDancePluginCompatibilityReport {
    const errors: string[] = [];
    if (!manifest.id.startsWith(SUPDANCE_RESERVED_PLUGIN_PREFIX)) {
        errors.push(`SupDance 自定义插件 ID 必须以 "${SUPDANCE_RESERVED_PLUGIN_PREFIX}" 开头（当前：${manifest.id}）`);
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.id)) {
        errors.push("插件 ID 必须符合小写 kebab-case 规范");
    }
    if (existingIds.has(manifest.id)) {
        errors.push(`插件 ID "${manifest.id}" 与现有插件冲突`);
    }
    const rawApiVersion = String((manifest as { apiVersion?: unknown }).apiVersion ?? "");
    if (rawApiVersion !== "yingce.plugin/v1" && rawApiVersion !== "yingce.plugin/v2") {
        errors.push(`不支持的宿主 apiVersion：${rawApiVersion}`);
    }
    if (!SEMVER_REGEX.test(manifest.version)) {
        errors.push(`插件版本号 "${manifest.version}" 必须遵循 SemVer`);
    }
    if (manifest.minHostVersion !== undefined) {
        const cleanedMin = manifest.minHostVersion.trim().replace(/^v/, "");
        if (!HOST_VERSION_REGEX.test(cleanedMin)) {
            errors.push(`最低宿主版本声明 "${manifest.minHostVersion}" 必须遵循 SemVer 或 SupDance 四段版本格式`);
        } else if (compareSemVer(hostVersion, cleanedMin) < 0) {
            errors.push(`当前宿主版本 (${hostVersion}) 低于插件要求的最低兼容版本 (${manifest.minHostVersion})`);
        }
    }
    if (new Set(manifest.permissions).size !== manifest.permissions.length) {
        errors.push("插件权限声明包含重复项");
    }
    return {
        compatible: errors.length === 0,
        pluginId: manifest.id,
        version: manifest.version,
        apiVersion: manifest.apiVersion,
        minHostVersion: manifest.minHostVersion,
        errors,
    };
}

/**
 * 安全注册 SupDance 插件：先做命名空间与兼容性校验，再委托给宿主 registerPlugin。
 */
export function registerSupDancePlugin(plugin: RegisteredPlugin, hostVersion: string = SUPDANCE_HOST_VERSION): void {
    const existing = getRegisteredPlugin(plugin.manifest.id);
    const conflictSet = new Set<string>();
    if (existing && existing.manifest.version !== plugin.manifest.version) {
        conflictSet.add(plugin.manifest.id);
    }
    const report = validateSupDancePluginManifest(plugin.manifest as SupDancePluginManifest, conflictSet, hostVersion);
    if (!report.compatible) {
        throw new Error(`SupDance 插件兼容性校验失败（${plugin.manifest.id}）：${report.errors.join("；")}`);
    }
    registerPlugin(plugin);
}

/**
 * 安全升级已注册的 SupDance 插件：校验新版本 > 旧版本，清理旧注册项后挂载新版本。
 */
export async function upgradeSupDancePlugin(nextPlugin: RegisteredPlugin, options: { context?: PluginHostContext; hostVersion?: string } = {}): Promise<{ previousVersion: string | null; currentVersion: string }> {
    const report = validateSupDancePluginManifest(nextPlugin.manifest as SupDancePluginManifest, new Set(), options.hostVersion ?? SUPDANCE_HOST_VERSION);
    if (!report.compatible) {
        throw new Error(`SupDance 插件升级校验失败（${nextPlugin.manifest.id}）：${report.errors.join("；")}`);
    }
    const existing = getRegisteredPlugin(nextPlugin.manifest.id);
    let previousVersion: string | null = null;
    if (existing) {
        previousVersion = existing.manifest.version;
        if (compareSemVer(nextPlugin.manifest.version, previousVersion) <= 0) {
            throw new Error(`SupDance 插件升级版本号 (${nextPlugin.manifest.version}) 必须高于当前已安装版本 (${previousVersion})`);
        }
        if (existing.deactivate && options.context) {
            const stopped = await deactivateSupDancePluginSafely(existing.manifest.id, options.context);
            if (!stopped.ok) throw new Error(stopped.error);
        }
        unregisterPlugin(existing.manifest.id);
    }
    registerPlugin(nextPlugin);
    return { previousVersion, currentVersion: nextPlugin.manifest.version };
}

export type SupDancePluginLifecycleResult = {
    ok: boolean;
    pluginId: string;
    error?: string;
};

/**
 * 插件失败隔离激活：若插件 activate() 抛错，捕获异常并自动卸载该故障插件，确保不阻断宿主画布与工作台运行。
 */
export async function activateSupDancePluginSafely(pluginId: string, context: PluginHostContext): Promise<SupDancePluginLifecycleResult> {
    const registered = getRegisteredPlugin(pluginId);
    if (!registered) {
        return { ok: false, pluginId, error: `插件 ${pluginId} 未注册` };
    }
    try {
        await registered.activate?.(context);
        return { ok: true, pluginId };
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        unregisterPlugin(pluginId);
        return { ok: false, pluginId, error: message };
    }
}

/**
 * 插件失败隔离停用：捕获 deactivate() 异常，确保停用与卸载流程不被插件内部错误中断。
 */
export async function deactivateSupDancePluginSafely(pluginId: string, context: PluginHostContext): Promise<SupDancePluginLifecycleResult> {
    const registered = getRegisteredPlugin(pluginId);
    if (!registered) {
        return { ok: false, pluginId, error: `插件 ${pluginId} 未注册` };
    }
    try {
        await registered.deactivate?.(context);
        return { ok: true, pluginId };
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false, pluginId, error: message };
    }
}

export function unregisterSupDancePlugin(pluginId: string): void {
    unregisterPlugin(pluginId);
}

function normalizeRoutePath(rawPath: string): string {
    const withLeadingSlash = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
    const collapsed = withLeadingSlash.replace(/\/+/g, "/");
    return collapsed.length > 1 && collapsed.endsWith("/") ? collapsed.slice(0, -1) : collapsed;
}

function collectNormalizedRoutePaths(routes: readonly RouteObject[], prefix = ""): string[] {
    const collected: string[] = [];
    for (const route of routes) {
        let currentPath = prefix;
        if (route.path) {
            const joined = route.path.startsWith("/") ? route.path : `${prefix}/${route.path}`;
            currentPath = normalizeRoutePath(joined);
            collected.push(currentPath);
        }
        if (route.children?.length) {
            collected.push(...collectNormalizedRoutePaths(route.children, currentPath));
        }
    }
    return collected;
}

/**
 * 校验并合并 SupDance 扩展路由，防止自定义路由（含嵌套子路由与尾部斜杠变体）意外覆盖上游既有路由。
 */
export function mergeSupDanceRoutes(upstreamRoutes: readonly RouteObject[], supdanceRoutes: readonly RouteObject[]): RouteObject[] {
    const existingPaths = new Set(collectNormalizedRoutePaths(upstreamRoutes));
    const customPaths = collectNormalizedRoutePaths(supdanceRoutes);
    const seenCustom = new Set<string>();

    for (const customPath of customPaths) {
        if (existingPaths.has(customPath)) {
            throw new Error(`SupDance 扩展路由 "${customPath}" 与上游路由冲突，禁止覆盖上游核心路径`);
        }
        if (seenCustom.has(customPath)) {
            throw new Error(`SupDance 扩展路由 "${customPath}" 在自定义路由表内重复声明`);
        }
        seenCustom.add(customPath);
    }
    return [...upstreamRoutes, ...supdanceRoutes];
}
