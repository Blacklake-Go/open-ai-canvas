import { DEFAULT_LOCALE, isAppLocale } from "./locales";

export const LOCALE_STORAGE_KEY = "yingce:locale";
export const LOCALE_STORAGE_VERSION = 0;

export function readLocalePreference() {
    try {
        const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
        if (stored) {
            const { state, version } = JSON.parse(stored);
            if ((typeof version !== "number" || version === LOCALE_STORAGE_VERSION) && isAppLocale(state?.locale)) return state.locale;
        } else {
            const legacy = window.localStorage.getItem("supdance:i18n:locale");
            if (isAppLocale(legacy)) return legacy;
        }
    } catch {
        // Storage can be blocked, unavailable, or contain an invalid preference.
    }
    return DEFAULT_LOCALE;
}
