import { useLocaleStore } from "@/stores/use-locale-store";

const HEADER_NAV_COPY: Record<string, Record<string, string>> = {
    arch: {
        "zh-CN": "架构理念",
        "zh-TW": "架構理念",
        "en-US": "Architecture",
        "ja-JP": "アーキテクチャ",
        "ko-KR": "아키텍처",
        "es-ES": "Arquitectura",
        "fr-FR": "Architecture",
        "de-DE": "Architektur",
    },
    tools: {
        "zh-CN": "工具规范",
        "zh-TW": "工具規範",
        "en-US": "Tools Schema",
        "ja-JP": "ツール定義",
        "ko-KR": "도구 명세",
        "es-ES": "Esquema de herramientas",
        "fr-FR": "Schéma d'outils",
        "de-DE": "Tool-Schema",
    },
    config: {
        "zh-CN": "接入预览",
        "zh-TW": "接入預覽",
        "en-US": "Config Spec",
        "ja-JP": "接続プレビュー",
        "ko-KR": "연동 미리보기",
        "es-ES": "Vista de configuración",
        "fr-FR": "Config & Intégration",
        "de-DE": "Konfiguration",
    },
    roadmap: {
        "zh-CN": "研发路线",
        "zh-TW": "研發路線",
        "en-US": "Roadmap",
        "ja-JP": "ロードマップ",
        "ko-KR": "로드맵",
        "es-ES": "Hoja de ruta",
        "fr-FR": "Feuille de route",
        "de-DE": "Roadmap",
    },
};

function pickNav(locale: string, key: keyof typeof HEADER_NAV_COPY): string {
    const item = HEADER_NAV_COPY[key];
    return item[locale] || item["en-US"] || item["zh-CN"];
}

export function McpSectionNav() {
    const locale = useLocaleStore((s) => s.locale);

    return (
        <nav className="mcp-section-nav mcp-shell" aria-label="MCP">
            <a href="#mcp-architecture">{pickNav(locale, "arch")}</a>
            <a href="#tools-schema">{pickNav(locale, "tools")}</a>
            <a href="#config-spec">{pickNav(locale, "config")}</a>
            <a href="#mcp-roadmap">{pickNav(locale, "roadmap")}</a>
        </nav>
    );
}
