import { useQuery } from "@tanstack/react-query";
import { Alert, Button } from "antd";
import type { ColumnsType } from "antd/es/table";
import { AdminPageFrame } from "@/pages/admin/components/admin-shell";
import { AdminDataTable } from "@/pages/admin/components/admin-ui";
import { useI18n } from "@/supdance/plugins/i18n";
import { type ConnectHostRow, type ConnectSiteRow, loadConnectOverview } from "./connect-overview-api";
import { connectOverviewText, type ConnectOverviewLabel } from "./connect-overview-copy";

const platformNames: Record<string, string> = {
    doubao: "Doubao",
    workbuddy: "WorkBuddy",
    grok: "Grok",
    deepseek: "DeepSeek",
    qoder: "Qoder",
    antigravity: "Antigravity",
    trae: "TRAE IDE",
    traework: "TraeWork",
    chatgpt: "ChatGPT",
};

const surfaces: Record<string, string> = {
    integrations: "Integrations",
    oauth: "OAuth",
    connector: "Connector",
    buddy_app: "Buddy App",
    buddy_menu: "Buddy Menu",
    expert: "Expert",
    skill: "Skill",
};

export default function ConnectOverviewPage() {
    const { locale, t } = useI18n();
    const overview = useQuery({ queryKey: ["admin", "ai-connect", "overview"], queryFn: ({ signal }) => loadConnectOverview(signal), retry: false });
    const label = (key: ConnectOverviewLabel) => t("admin.aiConnect." + key, undefined, connectOverviewText(locale, key));
    const missing = (
        <span title={label("missing")} aria-label={label("missing")}>
            —
        </span>
    );
    const numberFormat = new Intl.NumberFormat(locale);
    const percentFormat = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
    const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
    const platform = { title: label("platform"), dataIndex: "platform", width: 150, render: (id: string) => platformNames[id] ?? id };
    const count = (value?: number | null) => (value == null ? missing : numberFormat.format(value));
    const ratio = (top?: number | null, bottom?: number | null) => (top == null || !bottom || top > bottom ? missing : percentFormat.format(top / bottom));
    const money = (amounts: Record<string, number> | null) => {
        const entries = Object.entries(amounts ?? {});
        if (!entries.length) return missing;
        return entries
            .map(([currency, value]) => {
                const format = new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "code" });
                return format.format(value / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
            })
            .join(" · ");
    };
    const siteColumns: ColumnsType<ConnectSiteRow> = [
        platform,
        {
            title: label("registrations"),
            key: "registrations",
            align: "right",
            width: 170,
            render: (_, row) =>
                row.platform === "workbuddy" && row.registrations > 0 ? (
                    <details>
                        <summary>{count(row.registrations)}</summary>
                        {Object.entries(row.registrationsBySurface).map(([surface, total]) => (
                            <div key={surface}>
                                {t("admin.aiConnect.surface." + surface, undefined, surfaces[surface] ?? surface)} · {count(total)}
                            </div>
                        ))}
                    </details>
                ) : (
                    count(row.registrations)
                ),
        },
        { title: label("generations"), dataIndex: "generationCount", align: "right", width: 125, render: count },
        { title: label("firstSuccess"), key: "firstSuccess", align: "right", width: 180, render: (_, row) => ratio(row.firstGenerationPassed, row.firstGenerationDone) },
        { title: label("purchasers"), dataIndex: "purchasers", align: "right", width: 125, render: count },
        { title: label("revenue"), dataIndex: "revenueMinorByCurrency", align: "right", width: 175, render: money },
    ];
    const hostColumns: ColumnsType<ConnectHostRow> = [
        platform,
        { title: label("impressions"), dataIndex: "pluginImpressions", align: "right", width: 110, render: count },
        { title: label("installs"), dataIndex: "pluginInstalls", align: "right", width: 110, render: count },
        { title: label("auth"), key: "authorizationRate", align: "right", width: 145, render: (_, row) => ratio(row.authCompleted, row.authStarted) },
        { title: label("registrationRate"), dataIndex: "registrationConversion", align: "right", width: 155, render: (rate: number | null) => (rate == null ? missing : percentFormat.format(rate)) },
        { title: label("day7"), key: "day7", align: "right", width: 110, render: (_, row) => ratio(row.tools?.day7?.returned, row.tools?.day7?.eligible) },
        { title: label("day30"), key: "day30", align: "right", width: 110, render: (_, row) => ratio(row.tools?.day30?.returned, row.tools?.day30?.eligible) },
        { title: label("cost"), dataIndex: "acquisitionCostMinorByCurrency", align: "right", width: 180, render: money },
    ];
    const host = overview.data?.host;

    return (
        <AdminPageFrame title="AI Connect" scroll>
            {overview.isError && (
                <Alert
                    type="error"
                    message={label("error")}
                    action={
                        <Button onClick={() => void overview.refetch()} loading={overview.isFetching}>
                            {label("retry")}
                        </Button>
                    }
                />
            )}
            {(overview.isPending || overview.data) && (
                <div className="space-y-6">
                    <section aria-labelledby="ai-connect-website-heading" className="space-y-3">
                        <h2 id="ai-connect-website-heading" className="font-semibold">
                            {label("website")}
                        </h2>
                        <AdminDataTable table={{ rowKey: "platform", columns: siteColumns, dataSource: overview.data?.platforms, pagination: false, loading: overview.isPending, scroll: { x: 925 }, className: "tabular-nums" }} />
                    </section>
                    {overview.data && (
                        <section aria-labelledby="ai-connect-host-heading" className="space-y-3">
                            <h2 id="ai-connect-host-heading" className="font-semibold">
                                {label("host")}
                            </h2>
                            {host ? (
                                <>
                                    <p className="text-(--admin-text-muted)">
                                        <time dateTime={new Date(host.asOf * 1000).toISOString()}>{dateFormat.format(host.asOf * 1000)} UTC</time>
                                    </p>
                                    <AdminDataTable table={{ rowKey: "platform", columns: hostColumns, dataSource: host.platforms, pagination: false, scroll: { x: 1070 }, className: "tabular-nums" }} />
                                </>
                            ) : (
                                <Alert type="info" message={label("hostMissing")} />
                            )}
                        </section>
                    )}
                </div>
            )}
        </AdminPageFrame>
    );
}
