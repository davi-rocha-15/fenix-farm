import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auth } from "@/lib/auth/server";
import { env } from "@/lib/env";

export async function resetAuthTables() {
  await db.execute(sql`truncate table "user", "session", "account", "verification", "rate_limit" cascade`);
}

type AuthError = Error & { status: number };

// Goes through the real HTTP handler (not auth.api) so the per-IP rate limiter runs.
export async function signIn(email: string, password: string, ip = "203.0.113.7") {
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-in/email`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: env.BETTER_AUTH_URL,
        "x-forwarded-for": ip,
      },
      body: JSON.stringify({ email, password }),
    }),
  );
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body?.message ?? `HTTP ${response.status}`) as AuthError;
    error.status = response.status;
    throw error;
  }
  return { body, setCookie: response.headers.get("set-cookie") };
}
