import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { product } from "@/lib/db/schema";
import { InsufficientStockError } from "@/modules/inventory/errors";
import { withTx } from "@/modules/inventory/ledger";
import { allocateFifo, createLot, getProductBalance, moveProduct } from "@/modules/inventory/lots";
import { LOCATION_READY_STOCK_ID as READY, LOCATION_WAREHOUSE_ID as OTHER } from "@/modules/inventory/seed-locations";
import { resetAllWithAdmin } from "./inventory-helpers";

let userId: string;
let productId: string;
const M1 = "11111111-1111-4111-8111-111111111111";
const M2 = "22222222-2222-4222-8222-222222222222";

async function countMovements() {
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from stock_movement`)).rows as { n: number }[];
  return n;
}

function lot(quantity: number, producedAt: string, machineId = M1, toLocationId = READY) {
  return withTx((tx) =>
    createLot(tx, {
      productId, quantity, unitCost: "3.25", source: "production", machineId,
      producedAt: new Date(producedAt), toLocationId, userId,
    }),
  ).then((r) => r.lotId);
}

beforeEach(async () => {
  userId = await resetAllWithAdmin();
  const [p] = await db.insert(product).values({ sku: "VASO-1", name: "Vaso" }).returning();
  productId = p.id;
});

test("createLot records the lot and a production movement", async () => {
  await lot(3, "2026-12-01T10:00:00Z");
  expect((await getProductBalance(productId, READY)).toString()).toBe("3");
  const [{ reason }] = (await db.execute(sql`select reason from stock_movement`)).rows as { reason: string }[];
  expect(reason).toBe("production");
});

test("manual and migration lots enter as adjustment_in", async () => {
  await withTx((tx) => createLot(tx, { productId, quantity: 2, unitCost: 0, source: "migration", toLocationId: READY, userId }));
  const [{ reason }] = (await db.execute(sql`select reason from stock_movement`)).rows as { reason: string }[];
  expect(reason).toBe("adjustment_in");
});

test("sale takes oldest lot first and spills into next", async () => {
  const lotB = await lot(5, "2026-12-02T10:00:00Z", M2);
  const lotA = await lot(3, "2026-12-01T10:00:00Z", M1);
  const alloc = await withTx((tx) => moveProduct(tx, { productId, from: READY, quantity: 4, reason: "sale", userId }));
  expect(alloc.map((a) => [a.lotId, a.quantity.toString()])).toEqual([[lotA, "3"], [lotB, "1"]]);
  expect(alloc.map((a) => a.machineId)).toEqual([M1, M2]);
  expect((await getProductBalance(productId, READY)).toString()).toBe("4");
});

test("FIFO is per location", async () => {
  await lot(10, "2026-11-01T10:00:00Z", M1, OTHER); // older, but elsewhere
  const lotReady = await lot(2, "2026-12-01T10:00:00Z", M2);
  const alloc = await withTx((tx) => moveProduct(tx, { productId, from: READY, quantity: 2, reason: "sale", userId }));
  expect(alloc.map((a) => a.lotId)).toEqual([lotReady]);
});

test("insufficient total rejects whole sale", async () => {
  await lot(3, "2026-12-01T10:00:00Z");
  await lot(5, "2026-12-02T10:00:00Z");
  const before = await countMovements();
  const attempt = withTx((tx) => moveProduct(tx, { productId, from: READY, quantity: 9, reason: "sale", userId }));
  await expect(attempt).rejects.toBeInstanceOf(InsufficientStockError);
  await expect(attempt).rejects.toThrow("disponível 8 un, solicitado 9 un");
  expect(await countMovements()).toBe(before);
});

test("same producedAt is ordered deterministically by id", async () => {
  const a = await lot(1, "2026-12-01T10:00:00Z");
  const b = await lot(1, "2026-12-01T10:00:00Z");
  const alloc = await withTx((tx) => allocateFifo(tx, productId, READY, 1));
  expect(alloc[0].lotId).toBe([a, b].sort()[0]);
});

test("concurrent sales never sell the same unit twice", async () => {
  await lot(3, "2026-12-01T10:00:00Z");
  const sell = () => withTx((tx) => moveProduct(tx, { productId, from: READY, quantity: 2, reason: "sale", userId }));
  const r = await Promise.allSettled([sell(), sell()]);
  expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect((await getProductBalance(productId, READY)).toString()).toBe("1");
});

test("move to another location keeps lot origin", async () => {
  const a = await lot(3, "2026-12-01T10:00:00Z");
  await withTx((tx) => moveProduct(tx, { productId, from: READY, to: OTHER, quantity: 2, reason: "transfer", userId }));
  const alloc = await withTx((tx) => allocateFifo(tx, productId, OTHER, 2));
  expect(alloc).toEqual([expect.objectContaining({ lotId: a })]);
});
