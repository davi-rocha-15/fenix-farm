import type { Role } from "./roles";

export type AreaPath = "/admin" | "/expositor" | "/investidor";

export type AccessDecision = { ok: true } | { ok: false; redirectTo: string };

const HOMES: Record<Role, AreaPath> = {
  admin: "/admin",
  expositor: "/expositor",
  investidor: "/investidor",
};

export function homeFor(role: Role): AreaPath {
  return HOMES[role];
}

/**
 * Each role may use only its own area — the admin included: admin screens
 * that show store or investor data live under /admin.
 */
export function authorize(session: { user: { role: Role } } | null, area: Role): AccessDecision {
  if (!session) return { ok: false, redirectTo: "/login" };
  if (session.user.role !== area) return { ok: false, redirectTo: homeFor(session.user.role) };
  return { ok: true };
}

/**
 * Where to go after logging in: the `next` path the middleware remembered,
 * but only if it is a plain path inside the user's own area; otherwise home.
 */
export function postLoginPath(role: Role, next: string | null | undefined): string {
  const home = homeFor(role);
  if (!next || next.includes("\\") || next.startsWith("//")) return home;
  const insideHome = next === home || ["/", "?", "#"].some((sep) => next.startsWith(home + sep));
  return insideHome ? next : home;
}
