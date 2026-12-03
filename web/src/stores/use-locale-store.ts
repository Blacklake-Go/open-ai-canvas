import { create } from "zustand";
import { persist } from "zustand/middleware";

import { isAppLocale, type AppLocale } from "@/i18n/locales";
import { LOCALE_STORAGE_KEY, LOCALE_STORAGE_VERSION, readLocalePreference } from "@/i18n/locale-preference";

type LocaleStore = {
    locale: AppLocale;
    setLocale: (locale: AppLocale) => void;
};

/** 首次访问使用英语，用户选择的界面语言保存在本设备。 */
export const useLocaleStore = create<LocaleStore>()(
    persist(
        (set) => ({
            locale: readLocalePreference(),
            // 写入前校验，防止非法值经同步或旧数据进入 i18next。
            setLocale: (next) => set((state) => (isAppLocale(next) ? { locale: next } : state)),
        }),
        {
            name: LOCALE_STORAGE_KEY,
            version: LOCALE_STORAGE_VERSION,
            merge: (persisted, current) => {
                const stored = (persisted || {}) as Partial<LocaleStore>;
                return { ...current, locale: isAppLocale(stored.locale) ? stored.locale : current.locale };
            },
        },
    ),
);
