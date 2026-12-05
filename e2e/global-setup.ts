import { e2eEnv } from "../playwright.config";

export const E2E_PASSWORD = "senhaforte123";

export default async function globalSetup() {
  Object.assign(process.env, e2eEnv);
  // Imported after the env is set: these modules validate it on load.
  const { runMigrations } = await import("../src/lib/db/migrate");
  await runMigrations(e2eEnv.DATABASE_URL, "drizzle");

  const { sql } = await import("drizzle-orm");
  const { db, pool } = await import("../src/lib/db/client");
  const { createUserWithRole } = await import("../src/lib/auth/users");

  await db.execute(sql`truncate table "user", "session", "account", "verification", "rate_limit" cascade`);
  await createUserWithRole({ email: "admin@t.com", password: E2E_PASSWORD, name: "Davi", role: "admin" });
  await createUserWithRole({ email: "loja@t.com", password: E2E_PASSWORD, name: "Loja Centro", role: "expositor" });
  await createUserWithRole({ email: "inv@t.com", password: E2E_PASSWORD, name: "Investidor Um", role: "investidor" });
  await pool.end();
}
