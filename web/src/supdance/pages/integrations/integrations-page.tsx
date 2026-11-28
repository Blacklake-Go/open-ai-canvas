import { useQuery } from "@tanstack/react-query";
import { Button } from "antd";
import { ArrowUpRight } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { SupdanceAboutFooter } from "@/supdance/components/site-footer/supdance-about-footer";
import { TopbarLanguageSwitcher, useI18n } from "@/supdance/plugins/i18n";
import { integrationDestination, loadIntegrations } from "./integrations-api";
import { integrationsCopy } from "./integrations-copy";
import "./integrations-page.css";

export default function IntegrationsPage() {
    const { locale, t } = useI18n();
    const copy = integrationsCopy(locale);
    const label = (key: string, fallback: string) => t("public.integrations." + key, undefined, fallback);
    const [search] = useSearchParams();
    const selection = search.get("platform");
    const catalog = useQuery({
        queryKey: ["supdance", "ai-connect-catalog"],
        queryFn: ({ signal }) => loadIntegrations(signal),
        staleTime: 300_000,
        retry: false,
    });
    return (
        <div className="supdance-integrations">
            <header className="supdance-integrations-header">
                <Link to="/" className="supdance-integrations-brand">
                    <img src="/supdance-mark.png" width={28} height={28} alt="" />
                    SupDance
                </Link>
                <TopbarLanguageSwitcher />
            </header>
            <main className="supdance-integrations-main">
                <h1>{label("title", copy.title)}</h1>
                <p>{label("intro", copy.intro)}</p>
                {catalog.isPending && <p role="status">{label("loading", copy.loading)}</p>}
                {catalog.isError && (
                    <div role="alert">
                        <p>{label("unavailable", copy.unavailable)}</p>
                        <Button onClick={() => void catalog.refetch()} loading={catalog.isFetching}>
                            {label("retry", copy.retry)}
                        </Button>
                    </div>
                )}
                {catalog.data && (
                    <ul className="supdance-integrations-grid">
                        {catalog.data.platforms.map((platform) => (
                            <li key={platform.id} id={platform.id} className="supdance-integrations-card" data-selected={platform.id === selection}>
                                <div>
                                    <h2>{platform.name}</h2>
                                    <p>{label("scenario." + platform.scenario, copy.scenarios[platform.scenario])}</p>
                                </div>
                                <p>{platform.status === "existing" ? label("review", copy.review) : label("candidate", copy.candidate)}</p>
                                <div className="supdance-integrations-actions">
                                    <Button href={platform.guide} target="_blank" rel="noopener noreferrer" icon={<ArrowUpRight aria-hidden size={16} />}>
                                        {label("guide", copy.guide)}
                                    </Button>
                                    <Button href={integrationDestination(platform)} type="primary">
                                        {label("open", copy.open)}
                                    </Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </main>
            <SupdanceAboutFooter />
        </div>
    );
}
