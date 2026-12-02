import { CREATION_NAMESPACE, MODEL_NAMESPACE } from "@/i18n/catalog-namespaces";
import { SUPPORTED_LOCALES, type AppLocale } from "@/i18n/locales";
import { runtimeCatalogs, type LocaleCatalog } from "@/i18n/runtime-catalogs";
import type { SupDanceI18nEntry } from "./types";

export type ManagedTranslationTarget = { namespace: string; key: string };
export const MANAGED_TRANSLATION_TARGETS = new Map<string, ManagedTranslationTarget>();
const singleBraces = (text: string) => text.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, "{$1}");
export const MANAGED_UI_ENTRIES: SupDanceI18nEntry[] = [];
const fields = {
    translation: "native",
    [CREATION_NAMESPACE]: "creation",
    [MODEL_NAMESPACE]: "model",
} satisfies Record<string, keyof LocaleCatalog>;

for (const [prefix, namespace, category] of [
    ["upstream", "translation", "upstreamUI"],
    ["creation", CREATION_NAMESPACE, "creationUI"],
    ["model", MODEL_NAMESPACE, "modelUI"],
] as const) {
    const field = fields[namespace];
    for (const [runtimeKey, source] of Object.entries(runtimeCatalogs["zh-CN"]?.[field] ?? {})) {
        if (!source.trim()) continue;
        const key = `${prefix}.${runtimeKey}`;
        MANAGED_TRANSLATION_TARGETS.set(key, { namespace, key: runtimeKey });
        MANAGED_UI_ENTRIES.push({
            key,
            namespace: category,
            sourceText: singleBraces(source),
            description: `${namespace}: ${runtimeKey}`,
            origin: "builtin",
            translations: Object.fromEntries(SUPPORTED_LOCALES.map(({ code }) => [code, singleBraces(runtimeCatalogs[code]?.[field][runtimeKey] ?? "")])) as SupDanceI18nEntry["translations"],
        });
    }
}

export function installManagedLocale(locale: AppLocale) {
    const catalog = runtimeCatalogs[locale];
    if (!catalog) return;
    for (const entry of MANAGED_UI_ENTRIES) {
        const target = MANAGED_TRANSLATION_TARGETS.get(entry.key)!;
        entry.translations[locale] = singleBraces(catalog[fields[target.namespace as keyof typeof fields]][target.key] ?? "");
    }
}
