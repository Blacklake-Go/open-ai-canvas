import { http } from "@/services/api/request";

export async function listMusicFavorites(signal?: AbortSignal) {
    return http.get<{ trackIds: string[] }>("/v1/supdance/music/library/favorites", { signal });
}

export async function addMusicFavorite(trackId: string) {
    return http.post("/v1/supdance/music/library/favorites", { trackId });
}

export async function removeMusicFavorite(trackId: string) {
    return http.deleteWithBody("/v1/supdance/music/library/favorites", { trackId });
}
