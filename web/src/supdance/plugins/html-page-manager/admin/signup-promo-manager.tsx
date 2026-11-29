import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Input, Select, Spin } from "antd";
import { SUPPORTED_LOCALES, type AppLocale } from "@/i18n/locales";
import { AdminSwitch } from "@/pages/admin/ui/controls";
import { http } from "@/services/api/request";
import { useI18n } from "@/supdance/plugins/i18n";
import { signupPromoMessages, type SignupPromoMessageKey } from "@/supdance/plugins/i18n/locales/signup-promo";

const api = "/admin/plugins/supdance-html-page-manager/signup-promo";
const queryKey = ["admin", "signup-promo"];
const fields = ["pillText", "title", "unit", "badge", "ctaText"] as const;
type PromoCopy = Record<(typeof fields)[number], string> & { items: string[] };
type PromoSettings = {
    enabled: boolean;
    defaultExpanded: boolean;
    ctaLink: string;
    locales: Record<AppLocale, PromoCopy>;
};
type PromoResponse = { signupPromo: PromoSettings; creditPolicy: { signupBonusCredits: number } };

function validDestination(input: string) {
    const value = input.trim();
    if (/[\\\u0000-\u0020\u007f]/.test(value)) return false;
    if (value.startsWith("/") && !value.startsWith("//")) return true;
    try {
        const url = new URL(value);
        return value.startsWith("https://") && url.protocol === "https:" && !url.username && !url.password;
    } catch {
        return false;
    }
}

export default function SignupPromoManager() {
    const { t, locale } = useI18n();
    const { modal, message } = App.useApp();
    const queryClient = useQueryClient();
    const [selectedLocale, setSelectedLocale] = useState<AppLocale>(locale);
    const [draft, setDraft] = useState<PromoSettings>();
    const label = (key: SignupPromoMessageKey) => t("admin.signupPromo." + key, undefined, signupPromoMessages[locale][key]);
    const query = useQuery({ queryKey, queryFn: ({ signal }) => http.get<PromoResponse>(api, { signal }), retry: false });
    const mutation = useMutation({
        mutationFn: (settings: PromoSettings | undefined) => (settings ? http.put<PromoResponse>(api, { signupPromo: { ...settings, ctaLink: settings.ctaLink.trim() } }) : http.post<PromoResponse>(api + "/reset", {})),
        onSuccess: (payload) => {
            queryClient.setQueryData(queryKey, payload);
            setDraft(undefined);
            void message.success(label("saved"));
        },
    });
    const config = draft ?? query.data?.signupPromo;
    const copy = config?.locales[selectedLocale];
    const patch = (update: Partial<PromoSettings>) => config && setDraft({ ...config, ...update });
    const patchCopy = (update: Partial<PromoCopy>) => {
        if (config && copy) patch({ locales: { ...config.locales, [selectedLocale]: { ...copy, ...update } } });
    };

    if (query.isError && !query.data) {
        return <Alert showIcon type="error" title={query.error.message} action={<Button onClick={() => void query.refetch()}>{t("compactPicker.retry")}</Button>} />;
    }
    if (!config || !copy || !query.data) return <Spin tip={t("page.management.loading")} />;

    const credits = new Intl.NumberFormat(selectedLocale).format(query.data.creditPolicy.signupBonusCredits);
    const preview = (value: string) => value.replaceAll("{credits}", credits).replaceAll("**", "");
    const invalid = !validDestination(config.ctaLink);

    return (
        <div className="signup-promo-admin" data-plugin-scope="supdance-html-page-manager">
            <h2>{label("title")}</h2>
            <div className="signup-promo-admin-grid">
                <form
                    className="signup-promo-admin-card"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (draft && !invalid && !mutation.isPending) mutation.mutate(config);
                    }}
                >
                    <label className="signup-promo-admin-switch">
                        <span>{label("enabled")}</span>
                        <AdminSwitch aria-label={label("enabled")} checked={config.enabled} disabled={mutation.isPending} onChange={(enabled) => patch({ enabled })} />
                    </label>
                    <label className="signup-promo-admin-switch">
                        <span>{label("expanded")}</span>
                        <AdminSwitch aria-label={label("expanded")} checked={config.defaultExpanded} disabled={mutation.isPending} onChange={(defaultExpanded) => patch({ defaultExpanded })} />
                    </label>
                    <label>
                        <span>{label("link")}</span>
                        <Input value={config.ctaLink} status={invalid ? "error" : undefined} disabled={mutation.isPending} onChange={(event) => patch({ ctaLink: event.target.value })} />
                    </label>
                    {invalid && <span role="alert">{label("invalid")}</span>}
                    <div>
                        <span>{label("copyLanguage")}</span>
                        <Select aria-label={label("copyLanguage")} value={selectedLocale} options={SUPPORTED_LOCALES.map(({ code, label }) => ({ value: code, label }))} onChange={setSelectedLocale} />
                    </div>
                    {fields.map((field) => (
                        <label key={field}>
                            <span>{label(field === "title" ? "heading" : field)}</span>
                            <Input value={copy[field]} disabled={mutation.isPending} onChange={(event) => patchCopy({ [field]: event.target.value })} />
                        </label>
                    ))}
                    <label>
                        <span>{label("items")}</span>
                        <Input.TextArea rows={4} value={copy.items.join("\n")} disabled={mutation.isPending} onChange={(event) => patchCopy({ items: event.target.value.split("\n") })} />
                    </label>
                    {mutation.isError && <Alert showIcon type="error" title={mutation.error.message} />}
                    <div className="signup-promo-admin-actions">
                        <Button type="primary" htmlType="submit" loading={mutation.isPending} disabled={!draft || invalid}>
                            {label("save")}
                        </Button>
                        <Button
                            disabled={mutation.isPending}
                            onClick={() => {
                                modal.confirm({ title: label("resetConfirm"), okText: label("reset"), onOk: () => mutation.mutateAsync(undefined).then(() => undefined) });
                            }}
                        >
                            {label("reset")}
                        </Button>
                    </div>
                </form>
                <section className="signup-promo-admin-card" lang={selectedLocale}>
                    <h3>{label("preview")}</h3>
                    <p>{preview(copy.pillText)}</p>
                    <strong>{preview(copy.badge)}</strong>
                    <h4>{preview(copy.title)}</h4>
                    <p>
                        {label("bonus")}{" "}
                        <strong>
                            +{credits} {copy.unit}
                        </strong>
                    </p>
                    <ul>
                        {copy.items
                            .filter((item) => item.trim())
                            .map((item, index) => (
                                <li key={index}>{preview(item)}</li>
                            ))}
                    </ul>
                    <Button disabled>{preview(copy.ctaText)}</Button>
                </section>
            </div>
        </div>
    );
}
