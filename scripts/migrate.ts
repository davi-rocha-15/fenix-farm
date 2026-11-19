import path from "node:path";
import { runMigrations } from "../src/lib/db/migrate";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const migrationsFolder = process.env.MIGRATIONS_FOLDER ?? path.join(process.cwd(), "drizzle");

runMigrations(databaseUrl, migrationsFolder)
  .then(() => console.log(`migrations applied from ${migrationsFolder}`))
  .catch((error) => {
    console.error("migration failed:", error);
    process.exit(1);
  });
