import Decimal from "decimal.js";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { toCents } from "@/lib/decimal";
import { material } from "@/lib/db/schema";
import { InsufficientStockError } from "@/modules/inventory/errors";
import { getBalance, getBalancesByLocation, recordMovement, withTx, type ItemRef } from "@/modules/inventory/ledger";
import { LOCATION_READY_STOCK_ID as READY, LOCATION_WAREHOUSE_ID as WH } from "@/modules/inventory/seed-locations";
import { resetAllWithAdmin } from "./inventory-helpers";

let userId: string;
let mat: ItemRef;

async function countMovements() {
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from stock_movement`)).rows as { n: number }[];
  return n;
}

function purchase(quantity: Decimal.Value) {
  return withTx((tx) => recordMovement(tx, { item: mat, to: WH, quantity, reason: "purchase", userId }));
}

function out(quantity: Decimal.Value) {
  return withTx((tx) => recordMovement(tx, { item: mat, from: WH, quantity, reason: "consumption", userId }));
}

beforeEach(async () => {
  userId = await resetAllWithAdmin();
  const [m] = await db.insert(material).values({ sku: "COLA", name: "Cola", kind: "print_supply", unit: "g" }).returning();
  mat = { type: "material", materialId: m.id };
});

test("balance is sum of in minus out at a location", async () => {
  await purchase(1000);
  await out("12.37");
  expect((await getBalance(mat, WH)).toString()).toBe("987.63");
  expect((await getBalance(mat, READY)).toString()).toBe("0");
});

test("out beyond balance throws and writes nothing", async () => {
  await purchase(1000);
  const attempt = out(2000);
  await expect(attempt).rejects.toBeInstanceOf(InsufficientStockError);
  await expect(attempt).rejects.toThrow("Estoque insuficiente: disponível 1000 g, solicitado 2000 g");
  expect(await countMovements()).toBe(1);
});

test("an out with nothing in stock is refused", async () => {
  await expect(out(1)).rejects.toBeInstanceOf(InsufficientStockError);
});

test("two concurrent outs cannot overdraw", async () => {
  await purchase(100);
  const r = await Promise.allSettled([out(70), out(70)]);
  expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const rejected = r.find((x) => x.status === "rejected") as PromiseRejectedResult;
  expect(rejected.reason).toBeInstanceOf(InsufficientStockError);
  expect((await getBalance(mat, WH)).toString()).toBe("30");
});

test("decimal math is exact", () => {
  expect(toCents(new Decimal("12.37").mul("0.089"))).toBe(110); // 1.10093 BRL → 110 centavos
  expect(toCents("0.005")).toBe(1); // half-up
  expect(toCents("0.1").valueOf() + toCents("0.2")).toBe(30);
});

test("transfer moves balance between locations", async () => {
  await purchase(250);
  await withTx((tx) => recordMovement(tx, { item: mat, from: WH, to: READY, quantity: 100, reason: "transfer", userId }));
  expect((await getBalance(mat, WH)).toString()).toBe("150");
  expect((await getBalance(mat, READY)).toString()).toBe("100");
});

test("rejects zero or negative quantity before touching the database", async () => {
  await expect(purchase(0)).rejects.toThrow(/maior que zero/);
  await expect(purchase(-5)).rejects.toThrow(/maior que zero/);
  expect(await countMovements()).toBe(0);
});

test("balances by location list item names and units", async () => {
  await purchase("500.5");
  const rows = await getBalancesByLocation(WH);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ name: "Cola", unit: "g", item: mat });
  expect(rows[0].quantity.toString()).toBe("500.5");
});
