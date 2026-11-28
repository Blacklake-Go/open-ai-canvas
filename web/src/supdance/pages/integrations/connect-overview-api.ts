import { http } from "@/services/api/request";

type Amounts = Record<string, number>;
type Retention = { eligible: number; returned: number };

export type ConnectSiteRow = {
    platform: string;
    registrations: number;
    registrationsBySurface: Record<string, number>;
    purchaseCompleted: number;
    purchasers: number;
    revenueMinorByCurrency: Amounts;
    generationCount: number;
    generationSucceeded: number;
    generationFailed: number;
    firstGenerationDone: number;
    firstGenerationPassed: number;
};

export type ConnectHostRow = {
    platform: string;
    pluginImpressions: number | null;
    pluginInstalls: number | null;
    authStarted: number | null;
    authCompleted: number | null;
    registrationConversion: number | null;
    tools: { day7: Retention; day30: Retention } | null;
    acquisitionCostMinorByCurrency: Amounts | null;
};

export function loadConnectOverview(signal: AbortSignal) {
    return http.get<{ from: string; to: string; platforms: ConnectSiteRow[]; host: { asOf: number; platforms: ConnectHostRow[] } | null }>("/admin/ai-connect/overview", { signal });
}
