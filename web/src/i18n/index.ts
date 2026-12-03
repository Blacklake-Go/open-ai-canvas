import i18next, { type Resource } from "i18next";
import { initReactI18next } from "react-i18next";

import { useLocaleStore } from "@/stores/use-locale-store";
import { expandCatalog } from "./catalog-utils";
import { CREATION_NAMESPACE, MODEL_NAMESPACE } from "./catalog-namespaces";
import { loadRuntimeCatalog, runtimeCatalogs } from "./runtime-catalogs";
import { walletCheckoutCatalog, WALLET_CHECKOUT_NAMESPACE } from "@/supdance/plugins/i18n/locales/wallet-checkout";
import { toI18nextTemplate } from "./interpolation";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type AppLocale } from "./locales";
import { INTERFACE_NAMESPACE, prepareInterfaceLocale, registerInterfacePack, type InterfacePack } from "./interface-packs";

function localeResources(locale: AppLocale) {
    const catalog = runtimeCatalogs[locale];
    if (!catalog) throw new Error(`Missing catalog for ${locale}`);
    return {
        translation: expandCatalog(catalog.native),
        [MODEL_NAMESPACE]: { ...catalog.model },
        [CREATION_NAMESPACE]: Object.fromEntries(Object.entries(catalog.creation).map(([key, text]) => [key, toI18nextTemplate(text)])),
        [WALLET_CHECKOUT_NAMESPACE]: expandCatalog(walletCheckoutCatalog(locale)),
    };
}

function buildResources(): Resource {
    return Object.fromEntries(SUPPORTED_LOCALES.filter(({ code }) => runtimeCatalogs[code]).map(({ code }) => [code, localeResources(code)]));
}

/** The entry loads the active catalog before evaluating modules that translate at import time. */
export const i18n = i18next.createInstance();

void i18n.use(initReactI18next).init({
    resources: buildResources(),
    lng: useLocaleStore.getState().locale,
    fallbackLng: DEFAULT_LOCALE,
    fallbackNS: INTERFACE_NAMESPACE,
    initAsync: false,
    returnNull: false,
    interpolation: { escapeValue: false },
    react: { bindI18nStore: "added removed" },
});

export function prepareCoreLocale(locale: AppLocale): Promise<void> | undefined {
    if (i18n.hasResourceBundle(locale, "translation")) return;
    const install = () => {
        if (i18n.hasResourceBundle(locale, "translation")) return;
        for (const [namespace, messages] of Object.entries(localeResources(locale))) {
            i18n.addResourceBundle(locale, namespace, messages, false, false, { skipCopy: true });
        }
    };
    const loading = loadRuntimeCatalog(locale);
    if (loading) return loading.then(install);
    install();
}

useLocaleStore.subscribe((state, previous) => {
    if (state.locale === previous.locale) return;
    const catalogReady = prepareCoreLocale(state.locale);
    const packsReady = prepareInterfaceLocale(i18n, state.locale);
    if (!catalogReady && !packsReady) void i18n.changeLanguage(state.locale);
    else
        void Promise.all([catalogReady, packsReady])
            .then(() => {
                if (useLocaleStore.getState().locale === state.locale) void i18n.changeLanguage(state.locale);
            })
            .catch((error: unknown) => console.warn("Could not load language resources", error));
});

export function installInterfacePack(pack: InterfacePack) {
    return registerInterfacePack(i18n, pack, useLocaleStore.getState().locale);
}

/** 当前界面语言；用于 Intl 日期与数字格式化。 */
export function currentLocale(): AppLocale {
    return useLocaleStore.getState().locale;
}

/** 非组件代码（服务层、工具函数）使用的翻译函数。 */
export function translate(key: string, options?: Record<string, unknown>): string {
    return i18n.t(key, options) as string;
}

/**
 * 用户切换界面语言：保存偏好后整页刷新。部分文案在模块加载或缓存数据里生成，
 * 只靠组件重渲染会出现新旧语言混排；刷新保证整页使用同一种语言。
 */
export async function switchLocale(next: AppLocale, options: { updateLanguageQuery?: boolean } = {}) {
    const { savePreferredLanguage } = await import("@/supdance/plugins/email-marketing/language");
    await savePreferredLanguage(next);
    if (next === currentLocale()) return;
    useLocaleStore.getState().setLocale(next);
    if (typeof window !== "undefined") {
        if (options.updateLanguageQuery) {
            const url = new URL(window.location.href);
            url.searchParams.set("lang", next);
            window.location.assign(url.href);
        } else window.location.reload();
    }
}
