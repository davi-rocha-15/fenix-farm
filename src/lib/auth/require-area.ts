import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { authorize } from "./access";
import type { Role } from "./roles";
import { getSession, type SessionUser } from "./users";

// One session lookup per request, shared by the layout and the page.
const currentSession = cache(async () => getSession(await headers()));

/**
 * Server-side gate for an area. Call it in the area's layout AND in every page
 * (client-side navigation re-renders pages without re-running the layout).
 * Redirects when the visitor may not be here; returns the user otherwise.
 */
export async function requireArea(area: Role): Promise<{ user: SessionUser }> {
  const session = await currentSession();
  const decision = authorize(session, area);
  if (!decision.ok) redirect(decision.redirectTo);
  return session!;
}

/** The session for pages outside the areas (/, /login). */
export async function optionalSession() {
  return currentSession();
}
