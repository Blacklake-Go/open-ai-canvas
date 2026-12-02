import catalogs from "./locales/model-display.json";
import type { AppLocale } from "@/i18n/locales";
export { MODEL_NAMESPACE } from "../../../i18n/catalog-namespaces";
export const MODEL_CATALOGS: Record<AppLocale, Record<string, string>> = catalogs;
