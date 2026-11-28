import { Button } from "antd";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/supdance/plugins/i18n";
import { guideCopy, type GuidePlatform } from "./integration-guide-copy";
import { integrationDestination, type Integration } from "./integrations-api";
import { integrationsCopy } from "./integrations-copy";

const workbuddyDocs = {
    connector: "https://open.workbuddy.cn/docs/connector",
    buddy: "https://open.workbuddy.cn/docs/buddy-app",
    expert: "https://open.workbuddy.cn/docs/expert",
    skill: "https://open.workbuddy.cn/docs/skill",
} as const;

export function IntegrationGuide({ platform, guide, showWorkBuddyToken }: { platform: Integration; guide: GuidePlatform; showWorkBuddyToken: boolean }) {
    const { locale, t } = useI18n();
    const copy = integrationsCopy(locale);
    const setup = guideCopy[locale];
    const label = (key: string, fallback: string) => t("public.integrations." + key, undefined, fallback);
    const docs = guide === "workbuddy" ? workbuddyDocs : null;

    return (
        <article className="supdance-integration-guide">
            <div className="supdance-integrations-actions">
                <Button href="/integrations" type="text" icon={<ArrowLeft aria-hidden size={16} />}>
                    {label("setup.all", setup.all)}
                </Button>
            </div>
            <header>
                <h1>{platform.name}</h1>
                <p>{label("scenario." + platform.scenario, copy.scenarios[platform.scenario])}</p>
            </header>
            {platform.status === "candidate" && <p>{label("setup.availability", setup.availability)}</p>}
            {showWorkBuddyToken && (
                <section aria-labelledby="workbuddy-token-heading">
                    <h2 id="workbuddy-token-heading">{label("setup.workbuddyToken.title", setup.workbuddyToken.title)}</h2>
                    <ol className="supdance-integration-steps">
                        <li>{label("setup.workbuddyToken.prepare", setup.workbuddyToken.prepare)}</li>
                        <li>
                            {label("setup.workbuddyToken.run", setup.workbuddyToken.run)}
                            <div>
                                <code>bun adapters/workbuddy-token.mjs WORKBUDDY_MCP_URL PUBLIC_CLIENT_ID</code>
                            </div>
                        </li>
                        <li>{label("setup.workbuddyToken.paste", setup.workbuddyToken.paste)}</li>
                    </ol>
                </section>
            )}
            {docs && (
                <section aria-labelledby="workbuddy-entry-heading">
                    <h2 id="workbuddy-entry-heading">{label("setup.workbuddyChoices", setup.workbuddyChoices)}</h2>
                    <ul className="supdance-integrations-grid supdance-integration-entry-grid">
                        {(Object.keys(docs) as Array<keyof typeof docs>).map((key) => {
                            const [title, description] = setup.workbuddy[key];
                            const entryName = label(`setup.workbuddy.${key}.title`, title);
                            const official = label("setup.official", setup.official);
                            return (
                                <li className="supdance-integrations-card" key={key}>
                                    <div>
                                        <h3>{entryName}</h3>
                                        <p>{label(`setup.workbuddy.${key}.description`, description)}</p>
                                    </div>
                                    <div className="supdance-integrations-actions">
                                        <Button href={docs[key]} target="_blank" rel="noopener noreferrer" aria-label={`${official} · ${entryName}`} icon={<ArrowUpRight aria-hidden size={16} />}>
                                            {official}
                                        </Button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            )}
            <section aria-labelledby="integration-install-heading">
                <h2 id="integration-install-heading">{label("guide", copy.guide)}</h2>
                <ol className="supdance-integration-steps">
                    <li>{label("setup.install." + guide, setup.install[guide])}</li>
                    <li>{guide === "deepseek" ? label("setup.agentAccount", setup.agentAccount) : label("setup.account", setup.account)}</li>
                    <li>{label("setup.confirm", setup.confirm)}</li>
                </ol>
            </section>
            <div className="supdance-integrations-actions">
                <Button href={integrationDestination(platform)} type="primary">
                    {label("open", copy.open)}
                </Button>
                {!docs && (
                    <Button href={platform.guide} target="_blank" rel="noopener noreferrer" icon={<ArrowUpRight aria-hidden size={16} />}>
                        {label("setup.official", setup.official)}
                    </Button>
                )}
            </div>
        </article>
    );
}
