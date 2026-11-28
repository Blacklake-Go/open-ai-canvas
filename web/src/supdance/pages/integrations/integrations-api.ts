import { http } from "@/services/api/request";

export type Integration = {
    id: string;
    name: string;
    guide: string;
    status: "candidate" | "existing";
    scenario: "product-images" | "advertising" | "storyboards" | "music-videos" | "image-video";
};

export function loadIntegrations(signal: AbortSignal) {
    return http.get<{ version: string; platforms: Integration[] }>("/public/ai-connect/catalog", { signal });
}

export function integrationDestination(platform: Integration) {
    const query = new URLSearchParams({ utm_source: platform.id, utm_medium: "ai_connector" });
    return "/create?" + query.toString();
}
