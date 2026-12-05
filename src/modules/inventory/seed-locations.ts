import { db } from "@/lib/db/client";
import { stockLocation } from "./schema";

// Stable ids: the migration 0001 inserts these same rows in every database.
export const LOCATION_WAREHOUSE_ID = "00000000-0000-4000-8000-000000000001";
export const LOCATION_READY_STOCK_ID = "00000000-0000-4000-8000-000000000002";

/** Idempotent: creates the two default locations if they are missing. */
export async function seedLocations(): Promise<void> {
  await db
    .insert(stockLocation)
    .values([
      { id: LOCATION_WAREHOUSE_ID, kind: "warehouse", name: "Fenix — Insumos" },
      { id: LOCATION_READY_STOCK_ID, kind: "ready_stock", name: "Pronta-entrega" },
    ])
    .onConflictDoNothing({ target: stockLocation.id });
}
