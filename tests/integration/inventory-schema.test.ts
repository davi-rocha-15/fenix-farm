import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { material, product, stockLocation, stockMovement } from "@/lib/db/schema";
import { seedLocations, LOCATION_WAREHOUSE_ID } from "@/modules/inventory/seed-locations";
import { resetAllWithAdmin } from "./inventory-helpers";

let userId: string;

beforeEach(async () => {
  userId = await resetAllWithAdmin();
});

const box = { sku: "CX-P", name: "Caixa P", kind: "packaging" as const, unit: "un" as const };

test("seed creates warehouse and ready stock once", async () => {
  await seedLocations();
  await seedLocations();
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from stock_location`)).rows as { n: number }[];
  expect(n).toBe(2);
});

test("duplicate material sku rejected", async () => {
  await db.insert(material).values(box);
  await expect(db.insert(material).values({ ...box, name: "Outra" })).rejects.toThrow();
});

test("filament requires grams unit and spoolNetGrams", async () => {
  await expect(
    db.insert(material).values({ sku: "PLA-BR", name: "PLA Branco", kind: "filament", unit: "un", spoolNetGrams: "1000" }),
  ).rejects.toThrow();
  await expect(db.insert(material).values({ sku: "PLA-BR", name: "PLA Branco", kind: "filament", unit: "g" })).rejects.toThrow();
  await expect(
    db.insert(material).values({ sku: "PLA-BR", name: "PLA Branco", kind: "filament", unit: "g", spoolNetGrams: "1000" }),
  ).resolves.toBeTruthy();
});

test("movement with zero quantity rejected", async () => {
  const [m] = await db.insert(material).values(box).returning();
  await expect(
    db.insert(stockMovement).values({
      itemType: "material", materialId: m.id, toLocationId: LOCATION_WAREHOUSE_ID,
      quantity: "0", reason: "purchase", createdBy: userId,
    }),
  ).rejects.toThrow();
});

test("product movement without lot rejected", async () => {
  const [p] = await db.insert(product).values({ sku: "VASO-1", name: "Vaso" }).returning();
  await expect(
    db.insert(stockMovement).values({
      itemType: "product", productId: p.id, lotId: null, toLocationId: LOCATION_WAREHOUSE_ID,
      quantity: "1", reason: "adjustment_in", createdBy: userId,
    }),
  ).rejects.toThrow();
});

test("movement needs a from or to location and only its own item column", async () => {
  const [m] = await db.insert(material).values(box).returning();
  await expect(
    db.insert(stockMovement).values({ itemType: "material", materialId: m.id, quantity: "1", reason: "purchase", createdBy: userId }),
  ).rejects.toThrow();
  const [p] = await db.insert(product).values({ sku: "VASO-1", name: "Vaso" }).returning();
  await expect(
    db.insert(stockMovement).values({
      itemType: "material", materialId: m.id, productId: p.id, toLocationId: LOCATION_WAREHOUSE_ID,
      quantity: "1", reason: "purchase", createdBy: userId,
    }),
  ).rejects.toThrow();
});

test("ledger rows cannot be updated or deleted", async () => {
  const [m] = await db.insert(material).values(box).returning();
  await db.insert(stockMovement).values({
    itemType: "material", materialId: m.id, toLocationId: LOCATION_WAREHOUSE_ID,
    quantity: "1", reason: "purchase", createdBy: userId,
  });
  await expect(db.execute(sql`update stock_movement set quantity = 5`)).rejects.toThrow();
  await expect(db.execute(sql`delete from stock_movement`)).rejects.toThrow();
  expect((await db.select().from(stockLocation)).length).toBe(2);
});
