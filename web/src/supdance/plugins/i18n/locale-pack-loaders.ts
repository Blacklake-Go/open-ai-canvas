import { DEFAULT_LOCALE, type AppLocale } from "@/i18n/locales";

export const packLoaders: Record<Exclude<AppLocale, "zh-CN">, () => Promise<{ default: Record<string, string> }>> = {
    "en-US": () => import("./locales/packs/en-US"),
    "zh-TW": () => import("./locales/packs/zh-TW"),
    "ja-JP": () => import("./locales/packs/ja-JP"),
    "ko-KR": () => import("./locales/packs/ko-KR"),
    "es-ES": () => import("./locales/packs/es-ES"),
    "fr-FR": () => import("./locales/packs/fr-FR"),
    "de-DE": () => import("./locales/packs/de-DE"),
};

export function preloadSupDanceLocalePack(locale: AppLocale) {
    if (locale !== DEFAULT_LOCALE && locale !== "zh-CN") return packLoaders[locale]();
}
