import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { createUserWithRole } from "@/lib/auth/users";
import { seedLocations } from "@/modules/inventory/seed-locations";
import { resetAuthTables } from "./helpers";

export async function resetInventory() {
  await db.execute(
    sql`truncate table stock_movement, product_lot, spool, stock_location, material, product restart identity cascade`,
  );
  await db.execute(sql`alter sequence spool_code_seq restart with 1`);
  await seedLocations();
}

/** Fresh auth + inventory tables and one admin; returns the admin id. */
export async function resetAllWithAdmin(): Promise<string> {
  await resetAuthTables();
  await resetInventory();
  const { id } = await createUserWithRole({
    email: "davi@fenix.test",
    password: "senhaforte123",
    name: "Davi",
    role: "admin",
  });
  return id;
}
