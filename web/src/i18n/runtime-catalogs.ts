import { NATIVE_CATALOGS } from "./catalogs";
import { SUPPORTED_LOCALES, type AppLocale } from "./locales";
import { CREATION_CATALOGS } from "@/supdance/plugins/i18n/creation-catalogs";
import { MODEL_CATALOGS } from "@/supdance/plugins/i18n/model-catalogs";

export type LocaleCatalog = { native: Record<string, string>; creation: Record<string, string>; model: Record<string, string> };

// Development and Bun tests keep synchronous catalogs. The production build replaces
// this data module with a loader for individually versioned locale assets.
export const runtimeCatalogs: Partial<Record<AppLocale, LocaleCatalog>> = Object.fromEntries(SUPPORTED_LOCALES.map(({ code }) => [code, { native: NATIVE_CATALOGS[code], creation: CREATION_CATALOGS[code], model: MODEL_CATALOGS[code] }]));

export function loadRuntimeCatalog(_locale: AppLocale): Promise<void> | undefined {
    return undefined;
}
