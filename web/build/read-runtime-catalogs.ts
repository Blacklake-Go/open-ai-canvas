import { NATIVE_CATALOGS } from "../src/i18n/catalogs";
import { SUPPORTED_LOCALES } from "../src/i18n/locales";
import { CREATION_CATALOGS } from "../src/supdance/plugins/i18n/creation-catalogs";
import { MODEL_CATALOGS } from "../src/supdance/plugins/i18n/model-catalogs";

console.log(
    JSON.stringify(
        Object.fromEntries(
            SUPPORTED_LOCALES.map(({ code }) => {
                // The static UI compiler delivers these strings in separate route-scoped assets.
                const native = Object.fromEntries(Object.entries(NATIVE_CATALOGS[code]).filter(([key]) => !key.startsWith("managedUi.")));
                return [code, { native, creation: CREATION_CATALOGS[code], model: MODEL_CATALOGS[code] }];
            }),
        ),
    ),
);
