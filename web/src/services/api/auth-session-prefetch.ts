import { assertCurrentUserSession, captureUserSession } from "@/lib/user-scope";
import type { AuthSessionPayload } from "./auth";
import type { BackendEnvelope } from "./request";

const lifetimeMs = 5_000;
let pending: { expiresAt: number; session: ReturnType<typeof captureUserSession>; result: Promise<AuthSessionPayload | undefined> } | undefined;

export function beginAuthSessionPrefetch() {
    if (typeof AbortSignal.any !== "function" || typeof AbortSignal.timeout !== "function") return;
    const base = import.meta.env.VITE_CANVAS_BACKEND_URL || "/api";
    const url = new URL(`${base.replace(/\/$/, "")}/auth/session`, window.location.href);
    if (url.origin !== window.location.origin || pending) return;
    const session = captureUserSession(true);
    const expiresAt = Date.now() + lifetimeMs;
    const signal = AbortSignal.any([session.signal, AbortSignal.timeout(lifetimeMs)]);
    const result = fetch(url, { credentials: "same-origin", cache: "no-store", signal, headers: { Accept: "application/json" } })
        .then(async (response) => {
            if (!response.ok) return;
            const envelope = (await response.json()) as BackendEnvelope<AuthSessionPayload>;
            if (envelope.code !== 0 || !envelope.data || !Object.hasOwn(envelope.data, "user")) return;
            return envelope.data;
        })
        .catch(() => undefined);
    pending = { session, expiresAt, result };
}

export function discardAuthSessionPrefetch() {
    pending = undefined;
}

export function takeAuthSessionPrefetch() {
    const entry = pending;
    pending = undefined;
    if (!entry || entry.expiresAt <= Date.now()) return;
    return entry.result
        .then((payload) => {
            if (!payload || Date.now() >= entry.expiresAt) return;
            // The user may change in another tab while application modules are still loading.
            assertCurrentUserSession(entry.session, true);
            return payload;
        })
        .catch(() => undefined);
}
