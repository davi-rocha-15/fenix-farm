import { runMigrations } from "../../src/lib/db/migrate";

export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgres://fenix:fenix@localhost:5433/fenix_test";
  await runMigrations(url, "drizzle");
}
