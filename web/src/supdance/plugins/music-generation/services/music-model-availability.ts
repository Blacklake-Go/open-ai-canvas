/** Localize server-owned availability diagnostics, never model identities or user drafts.
 * Keep the original reason on the capability object for diagnostics; unknown upstream
 * messages use a localized unavailable state rather than leaking an English UI string.
 */
export function musicModelUnavailableKey(reason?: string): string {
    return reason?.trim() === "Model currently unavailable on upstream Koyosim account tier" ? "music.creation_model_tier_unavailable" : "music.creation_model_unavailable";
}
