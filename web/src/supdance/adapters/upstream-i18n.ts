import { i18n } from "@/i18n";
import { toI18nextTemplate } from "@/i18n/interpolation";
import { setPublishedInterfaceMessages } from "@/i18n/interface-packs";
import { expandCatalog } from "@/i18n/catalog-utils";
import { runtimeCatalogs } from "@/i18n/runtime-catalogs";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type AppLocale } from "@/i18n/locales";
import { useLocaleStore } from "@/stores/use-locale-store";
import { CREATION_NAMESPACE, MODEL_NAMESPACE } from "@/i18n/catalog-namespaces";
import { MANAGED_TRANSLATION_TARGETS } from "@/supdance/plugins/i18n/managed-catalog";
import type { SupDanceI18nEntry } from "@/supdance/plugins/i18n/types";

export const SUPDANCE_TRANSLATION_NAMESPACE = "supdance";

let registeredEntries: SupDanceI18nEntry[] | undefined;
const registeredPluginLocales = new Set<AppLocale>();
// These records are constructed for i18next and have no other owner.
const ownedBundle = { skipCopy: true };

function entryText(entry: SupDanceI18nEntry, locale: AppLocale) {
    return toI18nextTemplate(entry.translations[locale]?.trim() || entry.translations[DEFAULT_LOCALE]?.trim() || entry.sourceText);
}

export function registerSupDancePluginLocale(locale: AppLocale) {
    if (!registeredEntries || registeredPluginLocales.has(locale)) return;
    const resources = Object.fromEntries(registeredEntries.map((entry) => [entry.key, entryText(entry, locale)]));
    registeredPluginLocales.add(locale);
    i18n.removeResourceBundle(locale, SUPDANCE_TRANSLATION_NAMESPACE);
    i18n.addResourceBundle(locale, SUPDANCE_TRANSLATION_NAMESPACE, resources, false, false, ownedBundle);
}

/** Published overrides target explicit UI keys; source matching never touches user content. */
export function registerSupDanceTranslations(entries: SupDanceI18nEntry[]) {
    if (registeredEntries === entries) return;
    const restoreBuiltin = registeredEntries?.some((entry) => entry.origin !== "builtin" && MANAGED_TRANSLATION_TARGETS.has(entry.key));
    registeredEntries = entries;
    registeredPluginLocales.clear();
    const overrides = entries.filter((entry) => entry.origin !== "builtin");
    for (const { code } of SUPPORTED_LOCALES) {
        // The base bundles are already initialized. Restore them only after published overrides have changed their values.
        const catalog = runtimeCatalogs[code];
        if (catalog && restoreBuiltin) {
            i18n.removeResourceBundle(code, "translation");
            i18n.addResourceBundle(code, "translation", expandCatalog(catalog.native), false, false, ownedBundle);
            i18n.removeResourceBundle(code, CREATION_NAMESPACE);
            i18n.addResourceBundle(code, CREATION_NAMESPACE, Object.fromEntries(Object.entries(catalog.creation).map(([key, text]) => [key, toI18nextTemplate(text)])), false, false, ownedBundle);
            i18n.removeResourceBundle(code, MODEL_NAMESPACE);
            i18n.addResourceBundle(code, MODEL_NAMESPACE, { ...catalog.model }, false, false, ownedBundle);
        }
        const interfaceOverrides: Record<string, string> = {};
        for (const entry of overrides) {
            const target = MANAGED_TRANSLATION_TARGETS.get(entry.key);
            if (target) {
                if (!catalog || !i18n.hasResourceBundle(code, "translation")) continue;
                const text = entryText(entry, code);
                if (target.namespace !== "translation") i18n.addResourceBundle(code, target.namespace, { [target.key]: text }, true, true, ownedBundle);
                else i18n.addResource(code, target.namespace, target.key, text, { silent: true });
            } else {
                const interfaceKey = /^upstream\.managedUi\.([0-9a-f]{1,8})$/.exec(entry.key)?.[1];
                const translated = entry.translations[code]?.trim();
                if (interfaceKey && translated) interfaceOverrides[interfaceKey] = toI18nextTemplate(translated);
            }
        }
        setPublishedInterfaceMessages(i18n, code, interfaceOverrides);
    }
    // Only the selected locale and i18next's fallback need a plugin namespace at startup.
    registerSupDancePluginLocale(DEFAULT_LOCALE);
    registerSupDancePluginLocale(useLocaleStore.getState().locale);
}
