import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import { reportStartupLoadFailure } from "@/lib/chunk-recovery";
import { isGuestWorkspacePath } from "@/lib/guest-workspace";
import { beginAuthSessionPrefetch } from "@/services/api/auth-session-prefetch";
import { isIsolatedPrevisRepro } from "@/lib/dev-repro";
import { withModuleLoadPriority } from "@/lib/module-preload";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { readLocalePreference } from "@/i18n/locale-preference";
import { loadRuntimeCatalog } from "@/i18n/runtime-catalogs";
import { preloadSupDanceLocalePack } from "@/supdance/plugins/i18n/locale-pack-loaders";
import { prepareStartupInterface } from "virtual:supdance-interface:common";

const pathname = window.location.pathname;
const isCreation = isGuestWorkspacePath(pathname);
if (import.meta.env.PROD && isCreation) beginAuthSessionPrefetch();
const startupPriority = { foreground: true, useNativePreloads: true };

const startupTranslations = withModuleLoadPriority(startupPriority, () => {
    const locale = readLocalePreference();
    const localePack = preloadSupDanceLocalePack(locale);
    const catalogsReady = Promise.all([loadRuntimeCatalog(DEFAULT_LOCALE), loadRuntimeCatalog("zh-CN"), loadRuntimeCatalog(locale)]);
    const localeStore = catalogsReady.then(() => withModuleLoadPriority(startupPriority, () => import("@/supdance/plugins/i18n/store")));
    const pluginTranslations = Promise.all([localePack, localeStore]).then(([, { prepareSupDanceLocales }]) => withModuleLoadPriority(startupPriority, () => prepareSupDanceLocales([locale])));
    return Promise.all([prepareStartupInterface(locale, catalogsReady, isCreation), pluginTranslations]);
});
void startupTranslations
    .then(() => withModuleLoadPriority(startupPriority, () => (/^\/welcome\/?$/.test(pathname) ? import("./welcome-application") : import("./application"))))
    .then(({ startApplication }) => startApplication())
    .catch(reportStartupLoadFailure);

// Start appearance loading in parallel, without putting its dependency graph in the HTML entry.
if (!isIsolatedPrevisRepro(import.meta.env.DEV, pathname)) {
    void startupTranslations
        .then(() => withModuleLoadPriority(startupPriority, () => import("@/services/appearance-bootstrap")))
        .then(({ bootstrapAppearance }) => bootstrapAppearance())
        .catch(() => undefined);
}
