import { App, Button, Grid, Input } from "antd";
import { Switch } from "@/pages/admin/ui/controls";
import { AlipayCircleFilled, WechatFilled } from "@ant-design/icons";
import { ZHIFUFM_LOGO_SRC } from "@/components/payment-brand-icons";
import type { ColumnsType } from "antd/es/table";
import { BookOpenText, CloudUpload, FileCode, FileText, Languages, Mail, Music, PlugZap, RefreshCw, Search, Settings2, Share2, SlidersHorizontal, Trash2, UsersRound } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { startPluginStateSync } from "@/supdance/adapters/plugin-state-sync";
import { Link, useNavigate } from "react-router";

import { PaginationBar } from "@/pages/admin/components/admin-ui";
import "@/lib/plugins/builtin";
import { EAGLE_PLUGIN_ID } from "@/lib/plugins/builtin/eagle";
import { RUNNINGHUB_PLUGIN_ID } from "@/lib/plugins/builtin/workflows";
import { isOfficialApplicationPluginId } from "@/lib/plugins/official-applications";
import { listRegisteredPlugins } from "@/lib/plugins/plugin-registry";
import { pluginCatalogText } from "@/lib/plugins/plugin-catalog-text";
import { interfaceText } from "@/i18n/interface-text";
import { fetchAdminPlugins, setPluginPlatformAvailability, uninstallPlugin, uploadPlugin, type AdminPluginState, type BackendPlugin, type PluginManagement } from "@/services/api/plugins";
import { UploadPluginModal } from "@/pages/plugins/plugin-documentation-modals";
import { ProtocolUpstreamTag } from "@/components/protocol-upstream-tag";

import { AdminPageFrame } from "../components/admin-shell";
import { AdminDataTable, AdminStatusBadge, AdminTableEmpty } from "../components/admin-ui";
import { Select } from "@/components/ui/base/select";
import { usePluginStore } from "@/stores/use-plugin-store";
import { SUPDANCE_I18N_PLUGIN_ID, useSupDanceI18nStore, useI18n } from "@/supdance/plugins/i18n";
import { SUPDANCE_SOCIAL_AUTH_PLUGIN_ID } from "@/supdance/plugins/social-auth/types";
import { SUPDANCE_MUSIC_PLUGIN_ID } from "@/supdance/plugins/music-generation/types";
import { i18n } from "@/i18n";
import { appQueryClient } from "@/lib/query-client";
import { COMPACT_PICKER_ID, COMPACT_PICKER_ADMIN_ROUTE, compactAdminKey, applyCompactPickerAvailability } from "@/supdance/plugins/compact-model-picker/settings";
import { AdminFieldTag, AdminRecordCell } from "../ui/record";
import { AdminPluginDetailDrawer, type AdminPluginDetail } from "./plugin-detail-drawer";

type AdminPluginItem = AdminPluginDetail;

export default function AdminPluginsPage() {
    const { t } = useI18n();
    const navigate = useNavigate();
    const { message, modal } = App.useApp();
    const screens = Grid.useBreakpoint();
    const [plugins, setPlugins] = useState<BackendPlugin[]>([]);
    const [states, setStates] = useState<Record<string, AdminPluginState>>({});
    const [loading, setLoading] = useState(true);
    const [savingId, setSavingId] = useState("");
    const [uploadOpen, setUploadOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [kind, setKind] = useState<"all" | "application" | "protocol" | "payment" | "uploaded">("all");
    const [availability, setAvailability] = useState<"all" | "available" | "unavailable">("all");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [detailId, setDetailId] = useState("");

    const catalogRequest = useRef(0);
    const reload = async (signal?: AbortSignal) => {
        const request = ++catalogRequest.current;
        const current = () => request === catalogRequest.current && !signal?.aborted;
        if (!signal) setLoading(true);
        try {
            const result = await fetchAdminPlugins(signal);
            if (!current()) return;
            setPlugins(Array.isArray(result.plugins) ? result.plugins : []);
            setStates(result.states || {});
        } catch (error) {
            if (current()) message.error(error instanceof Error ? error.message : "读取插件管理数据失败");
        } finally {
            if (current()) setLoading(false);
        }
    };
    useEffect(() => {
        const stop = startPluginStateSync(reload, 60_000);
        return () => {
            ++catalogRequest.current;
            stop();
        };
    }, []);

    const items = useMemo(() => mergePlugins(plugins), [plugins]);
    // 按 ID 取当前数据：刷新或切换开关后详情跟着更新，卸载后自动关闭。
    const detailItem = useMemo(() => items.find((item) => item.manifest.id === detailId) || null, [detailId, items]);
    const filtered = useMemo(() => {
        const keyword = search.trim().toLocaleLowerCase();
        return items.filter((item) => {
            if (kind === "uploaded" && item.management.origin !== "uploaded") return false;
            if (kind !== "all" && kind !== "uploaded" && item.management.kind !== kind) return false;
            const available = states[item.manifest.id]?.platformAvailable ?? item.status === "enabled";
            if (availability === "available" && !available) return false;
            if (availability === "unavailable" && available) return false;
            if (!keyword) return true;
            return [item.manifest.name, item.manifest.id, item.manifest.description, item.manifest.author].filter(Boolean).join(" ").toLocaleLowerCase().includes(keyword);
        });
    }, [availability, items, kind, search, states]);

    useEffect(() => {
        setPage((current) => Math.min(current, Math.max(1, Math.ceil(filtered.length / pageSize))));
    }, [filtered.length, pageSize]);

    const changeAvailability = async (item: AdminPluginItem, available: boolean) => {
        setSavingId(item.manifest.id);
        try {
            const state = await setPluginPlatformAvailability(item.manifest.id, available);
            setStates((current) => ({ ...current, [item.manifest.id]: state }));
            if (item.manifest.id === COMPACT_PICKER_ID) {
                await applyCompactPickerAvailability(state.platformAvailable);
                void appQueryClient.invalidateQueries({ queryKey: compactAdminKey });
            }
            usePluginStore.setState((storeState) => ({
                pluginStates: {
                    ...storeState.pluginStates,
                    [item.manifest.id]: state,
                },
            }));
            if (item.manifest.id === SUPDANCE_I18N_PLUGIN_ID) {
                useSupDanceI18nStore.getState().setPluginEnabled(available);
            }
            message.success(`${item.manifest.name}${available ? "已开放" : "已停用"}`);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "更新插件可用状态失败");
        } finally {
            setSavingId("");
        }
    };

    const upload = async (file: File) => {
        try {
            await uploadPlugin(file);
            setUploadOpen(false);
            message.success("自定义插件已安装");
            await reload();
        } catch (error) {
            message.error(error instanceof Error ? error.message : "安装插件失败");
        }
    };

    const remove = (item: AdminPluginItem) => {
        modal.confirm({
            title: `卸载 ${item.manifest.name}？`,
            content: "插件包、平台状态和所有用户的启用记录都会删除。此操作不可撤销。",
            okText: "确认卸载",
            okButtonProps: { danger: true },
            cancelText: "取消",
            onOk: async () => {
                try {
                    await uninstallPlugin(item.manifest.id);
                    message.success("自定义插件已卸载");
                    await reload();
                } catch (error) {
                    message.error(error instanceof Error ? error.message : "卸载插件失败");
                    throw error;
                }
            },
        });
    };

    const applicationCount = items.filter((item) => item.management.kind === "application").length;
    const protocolCount = items.filter((item) => item.management.kind === "protocol").length;
    const paymentCount = items.filter((item) => item.management.kind === "payment").length;
    const unavailableCount = items.filter((item) => !(states[item.manifest.id]?.platformAvailable ?? item.status === "enabled")).length;
    const hasFilters = Boolean(search.trim() || kind !== "all" || availability !== "all");
    const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

    const columns: ColumnsType<AdminPluginItem> = [
        {
            title: "插件",
            key: "plugin",
            width: 280,
            render: (_, item) => (
                <div className="flex min-w-0 items-center gap-2">
                    <PluginBrandIcon pluginId={item.manifest.id} />
                    <AdminRecordCell
                        primary={
                            <span className="flex min-w-0 items-baseline gap-2">
                                <button type="button" className="admin-table-primary-link min-w-0 truncate" title={`查看 ${item.manifest.name} 详情`} onClick={() => setDetailId(item.manifest.id)}>
                                    {item.manifest.name}
                                </button>
                                <AdminFieldTag>v{item.manifest.version}</AdminFieldTag>
                            </span>
                        }
                        secondary={
                            <span className="font-mono" title={item.manifest.id}>
                                {item.manifest.id}
                            </span>
                        }
                    />
                </div>
            ),
        },
        {
            title: "类型",
            key: "type",
            width: 124,
            render: (_, item) => (
                <div className="flex flex-wrap items-center gap-1">
                    <AdminFieldTag>{managementLabel(item.management)}</AdminFieldTag>
                    {Boolean(item.manifest.contributes?.providers?.length) && <ProtocolUpstreamTag kind={item.manifest.upstreamKind} />}
                    {!item.manifest.trusted && <AdminStatusBadge label="来源未验证" tone="warning" />}
                </div>
            ),
        },
        {
            title: "平台状态",
            key: "status",
            width: 133,
            render: (_, item) => {
                const available = states[item.manifest.id]?.platformAvailable ?? item.status === "enabled";
                return (
                    <div className="flex items-center gap-2">
                        <AdminStatusBadge label={available ? "已开放" : "已停用"} tone={available ? "success" : "neutral"} />
                        <Switch
                            className="plugin-state-switch"
                            loading={savingId === item.manifest.id}
                            checked={available}
                            aria-label={`${item.manifest.name}，当前${available ? "平台开放，点击停用" : "平台停用，点击开放"}`}
                            onChange={(checked) => void changeAvailability(item, checked)}
                        />
                    </div>
                );
            },
        },
        {
            title: "作用范围",
            key: "scope",
            width: 140,
            render: (_, item) =>
                item.management.activationScope === "user" ? <AdminRecordCell primary="用户自主启用" secondary={`${states[item.manifest.id]?.enabledUserCount || 0} 位已启用`} /> : <AdminRecordCell primary="全局生效" secondary="管理员统一控制" />,
        },
        {
            title: "说明",
            key: "description",
            width: 210,
            ellipsis: true,
            render: (_, item) => (
                <span className={item.error ? "text-[var(--admin-status-error)]" : "text-[var(--admin-text-secondary)]"} title={item.error || item.manifest.description}>
                    {item.error || item.manifest.description || "—"}
                </span>
            ),
        },
        {
            title: "操作",
            key: "actions",
            width: 220,
            align: "right",
            fixed: screens.md ? "right" : undefined,
            render: (_, item) => (
                <div className="flex items-center justify-end gap-1">
                    {item.manifest.id === "supdance-html-page-manager" ? (
                        <Link to="/admin/plugins/page-management?page=html">
                            <FileCode className="size-3.5" aria-hidden />
                            编辑页面
                        </Link>
                    ) : null}
                    {item.manifest.id === "supdance-email-marketing" ? (
                        <Link to="/admin/plugins/page-management?page=email">
                            <Mail className="size-3.5" aria-hidden />
                            {t("email.center.title")}
                        </Link>
                    ) : null}
                    <Button size="small" aria-label={`查看 ${item.manifest.name} 详情`} onClick={() => setDetailId(item.manifest.id)}>
                        查看
                    </Button>
                    {item.management.origin === "uploaded" && <Button danger type="text" size="small" aria-label={`卸载 ${item.manifest.name}`} icon={<Trash2 className="size-3.5" aria-hidden="true" />} onClick={() => remove(item)} />}
                </div>
            ),
        },
    ];

    return (
        <AdminPageFrame
            title="插件管理"
            description={loading ? "正在读取插件…" : `共 ${items.length} 个插件 · 官方应用 ${applicationCount} · 系统协议 ${protocolCount} · 支付协议 ${paymentCount} · 已停用 ${unavailableCount}`}
            actions={
                <>
                    <Button icon={<SlidersHorizontal className="size-4" />} onClick={() => navigate("/admin/request-protocols")}>
                        请求协议工作台
                    </Button>
                    <Button icon={<RefreshCw className="size-4" />} loading={loading} onClick={() => void reload()}>
                        刷新
                    </Button>
                    <Button type="primary" icon={<CloudUpload className="size-4" />} onClick={() => setUploadOpen(true)}>
                        上传插件
                    </Button>
                </>
            }
        >
            <AdminDataTable
                toolbarFiltersAlwaysVisible={false}
                toolbar={
                    <Input
                        className="app-list-search"
                        allowClear
                        prefix={<Search className="size-4 text-foreground/40" />}
                        value={search}
                        aria-label="搜索插件"
                        placeholder="搜索插件名称、ID 或作者"
                        onChange={(event) => {
                            setSearch(event.target.value);
                            setPage(1);
                        }}
                    />
                }
                toolbarFilters={
                    <>
                        <Select
                            aria-label="筛选插件类型"
                            className="w-44"
                            value={kind}
                            onChange={(value) => {
                                setKind(value);
                                setPage(1);
                            }}
                            options={[
                                { value: "all", label: "全部类型" },
                                { value: "application", label: "官方应用插件" },
                                { value: "protocol", label: "系统协议插件" },
                                { value: "payment", label: "支付协议插件" },
                                { value: "uploaded", label: "上传的自定义插件" },
                            ]}
                        />
                        <Select
                            aria-label="筛选插件状态"
                            className="w-32"
                            value={availability}
                            onChange={(value) => {
                                setAvailability(value);
                                setPage(1);
                            }}
                            options={[
                                { value: "all", label: "全部状态" },
                                { value: "available", label: "平台开放" },
                                { value: "unavailable", label: "平台停用" },
                            ]}
                        />
                    </>
                }
                toolbarActive={hasFilters}
                onReset={() => {
                    setSearch("");
                    setKind("all");
                    setAvailability("all");
                    setPage(1);
                }}
                skeletonColumns={columns.length}
                table={{ className: "app-data-table", size: "small", sticky: true, rowKey: (item) => item.manifest.id, loading, columns, dataSource: paginated, pagination: false, tableLayout: "fixed", scroll: { x: 997 } }}
                empty={<AdminTableEmpty filtered={hasFilters} title={hasFilters ? undefined : "还没有可管理的插件"} />}
                footer={
                    <PaginationBar
                        alwaysShow
                        current={page}
                        pageSize={pageSize}
                        total={filtered.length}
                        onChange={(nextPage, nextPageSize) => {
                            setPage(nextPageSize !== pageSize ? 1 : nextPage);
                            setPageSize(nextPageSize);
                        }}
                    />
                }
            />
            <UploadPluginModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUpload={upload} />
            <AdminPluginDetailDrawer
                plugin={detailItem}
                state={detailItem ? states[detailItem.manifest.id] : undefined}
                typeLabel={detailItem ? managementLabel(detailItem.management) : ""}
                icon={detailItem ? <PluginBrandIcon pluginId={detailItem.manifest.id} /> : null}
                onClose={() => setDetailId("")}
            />
        </AdminPageFrame>
    );
}

function PluginBrandIcon({ pluginId }: { pluginId: string }) {
    if (pluginId === SUPDANCE_I18N_PLUGIN_ID) {
        return (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Languages className="size-4" aria-hidden="true" />
            </span>
        );
    }
    if (pluginId === SUPDANCE_SOCIAL_AUTH_PLUGIN_ID) {
        return (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-pink-500/10 text-pink-500">
                <Share2 className="size-4" aria-hidden="true" />
            </span>
        );
    }
    if (pluginId === SUPDANCE_MUSIC_PLUGIN_ID) {
        return (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-indigo-500/10 text-indigo-500">
                <Music className="size-4" aria-hidden="true" />
            </span>
        );
    }
    if (pluginId === "supdance-html-page-manager") {
        return (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-emerald-400">
                <FileCode className="size-4" aria-hidden />
            </span>
        );
    }
    if (pluginId === "supdance-email-marketing") {
        return (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--admin-nav-active)] text-[var(--admin-text)]">
                <Mail className="size-4" aria-hidden />
            </span>
        );
    }
    if (pluginId === "official-payment-wechat-native") {
        return (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#07c160]/10 text-[#07c160]">
                <WechatFilled className="text-lg" aria-hidden />
            </span>
        );
    }
    if (pluginId === "official-payment-alipay-page") {
        return (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#1677ff]/10 text-[#1677ff]">
                <AlipayCircleFilled className="text-lg" aria-hidden />
            </span>
        );
    }
    if (pluginId === "official-payment-zhifufm") {
        return (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg overflow-hidden border border-border/40 bg-card shadow-xs">
                <img src={ZHIFUFM_LOGO_SRC} alt="支付FM" className="size-full object-contain select-none pointer-events-none rounded-lg" />
            </span>
        );
    }
    return (
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground/65">
            <PlugZap className="size-4" aria-hidden="true" />
        </span>
    );
}

function mergePlugins(remote: BackendPlugin[]): AdminPluginItem[] {
    const byId = new Map<string, AdminPluginItem>();
    const catalog = listRegisteredPlugins();
    for (const plugin of catalog) {
        const isSupDanceI18n = plugin.manifest.id === SUPDANCE_I18N_PLUGIN_ID;
        const isSupDanceSocialAuth = plugin.manifest.id === SUPDANCE_SOCIAL_AUTH_PLUGIN_ID;
        const isSupDanceMusic = plugin.manifest.id === SUPDANCE_MUSIC_PLUGIN_ID;
        const systemApplication = isSupDanceI18n || isSupDanceSocialAuth || isSupDanceMusic || plugin.manifest.id === COMPACT_PICKER_ID;
        const application = isOfficialApplicationPluginId(plugin.manifest.id) || systemApplication;
        byId.set(plugin.manifest.id, {
            manifest: plugin.manifest,
            source: plugin.source || "bundled",
            status: isSupDanceI18n ? (useSupDanceI18nStore.getState().pluginEnabled ? "enabled" : "disabled") : "enabled",
            management: {
                origin: "official",
                kind: application ? "application" : "protocol",
                activationScope: systemApplication ? "system" : application ? "user" : "system",
                configurationScope: systemApplication ? "system" : application ? (plugin.manifest.id === EAGLE_PLUGIN_ID || plugin.manifest.id === RUNNINGHUB_PLUGIN_ID ? "user" : "none") : "system",
            },
        });
    }
    for (const plugin of remote) byId.set(plugin.manifest.id, plugin);
    return [...byId.values()].sort((left, right) => managementOrder(left.management) - managementOrder(right.management) || left.manifest.name.localeCompare(right.manifest.name, "zh-CN"));
}

function managementOrder(value: PluginManagement) {
    if (value.kind === "application") return 0;
    if (value.kind === "payment") return 1;
    if (value.origin === "official") return 2;
    return 3;
}

function managementLabel(value: PluginManagement) {
    if (value.origin === "uploaded") return "自定义插件";
    if (value.kind === "application") return "官方应用";
    return value.kind === "payment" ? "系统支付协议" : "系统协议";
}
