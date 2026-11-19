import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

// Deliberately independent of src/lib/env.ts: the container entrypoint runs
// this before the app starts, with only DATABASE_URL available.
export async function runMigrations(databaseUrl: string, migrationsFolder = "drizzle"): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder });
  } finally {
    await pool.end();
  }
}
