import { i18n } from "@/i18n";
import { MODEL_NAMESPACE } from "@/i18n/catalog-namespaces";
import { runtimeCatalogs } from "@/i18n/runtime-catalogs";

/** Only known display copy is localized; model identities, user edits and task payloads stay intact. */
export function modelDisplayText(model: string, field: "name" | "description", source: string): string {
    const key = `${model.replace(/[^a-zA-Z0-9_.-]/g, "_")}.${field}`;
    if (runtimeCatalogs["zh-CN"]?.model[key] !== source) return source;
    return i18n.t(key, { ns: MODEL_NAMESPACE, keySeparator: false, defaultValue: source }) as string;
}
