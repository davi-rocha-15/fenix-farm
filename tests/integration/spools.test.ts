import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { createMaterial } from "@/modules/catalog/materials";
import { InsufficientStockError } from "@/modules/inventory/errors";
import { getBalance, withTx } from "@/modules/inventory/ledger";
import { LOCATION_WAREHOUSE_ID as WH } from "@/modules/inventory/seed-locations";
import {
  consumeFromSpool, createSpools, getSpool, getSpoolByCode, listSpools, setRemainingByWeighing, setSpoolStatus,
} from "@/modules/inventory/spools";
import { resetAllWithAdmin } from "./inventory-helpers";

let userId: string;
let pla: string;

beforeEach(async () => {
  userId = await resetAllWithAdmin();
  pla = (
    await createMaterial({
      sku: "PLA-BR", name: "PLA Branco", kind: "filament", filamentType: "PLA", colorName: "Branco",
      brand: "Voolt3D", spoolNetGrams: "1000", emptySpoolGrams: "180",
    })
  ).id;
});

async function oneSpool() {
  const [s] = await createSpools({ materialId: pla, count: 1, costCentsEach: 8990, userId });
  return s.id;
}

const consume = (spoolId: string, grams: string) => withTx((tx) => consumeFromSpool(tx, { spoolId, grams, userId }));

test("creates sequential codes with full grams, sealed, in the warehouse", async () => {
  const spools = await createSpools({ materialId: pla, count: 2, costCentsEach: 8990, userId });
  expect(spools.map((s) => s.code)).toEqual(["R-0001", "R-0002"]);
  const s = await getSpoolByCode("r-0001");
  expect(s).toMatchObject({ initialGrams: "1000.000", remainingGrams: "1000.000", status: "sealed", locationId: WH });
  expect((await getBalance({ type: "spool", spoolId: s!.id }, WH)).toString()).toBe("1000");
});

test("parallel creation never collides", async () => {
  const r = (
    await Promise.all([1, 2, 3, 4].map(() => createSpools({ materialId: pla, count: 3, costCentsEach: 8990, userId })))
  ).flat();
  expect(new Set(r.map((s) => s.code)).size).toBe(12);
});

test("only filament can have spools", async () => {
  const box = (await createMaterial({ sku: "CX", name: "Caixa", kind: "packaging", unit: "un" })).id;
  await expect(createSpools({ materialId: box, count: 1, costCentsEach: 100, userId })).rejects.toThrow(/filamento/);
});

test("consumption cost is proportional", async () => {
  const id = await oneSpool(); // 1000 g por R$89,90; 55,5 g
  const r = await consume(id, "55.5");
  expect(r.costCents).toBe(499); // 4.98945 → 499
  expect(r.remainingGrams.toString()).toBe("944.5");
  expect((await getSpool(id)).status).toBe("open");
});

test("consuming more than remaining fails and keeps grams", async () => {
  const id = await oneSpool();
  await consume(id, "960");
  await expect(consume(id, "55")).rejects.toBeInstanceOf(InsufficientStockError);
  await expect(consume(id, "55")).rejects.toThrow("disponível 40 g, solicitado 55 g");
  expect((await getSpool(id)).remainingGrams).toBe("40.000");
});

test("two concurrent consumptions cannot overdraw a spool", async () => {
  const id = await oneSpool();
  const r = await Promise.allSettled([consume(id, "600"), consume(id, "600")]);
  expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect((await getSpool(id)).remainingGrams).toBe("400.000");
});

test("reaching zero marks spool empty", async () => {
  const id = await oneSpool();
  await consume(id, "1000");
  expect((await getSpool(id)).status).toBe("empty");
});

test("weighing 412 g gross with 180 g empty spool sets 232 g", async () => {
  const id = await oneSpool();
  await consume(id, "700"); // 300 g in the system
  const r = await setRemainingByWeighing({ spoolId: id, grossGrams: "412", userId });
  expect(r.remainingGrams.toString()).toBe("232");
  expect(r.adjustment.toString()).toBe("-68");
  expect((await getSpool(id)).remainingGrams).toBe("232.000");
  expect((await getBalance({ type: "spool", spoolId: id }, WH)).toString()).toBe("232");
  const reasons = (await db.execute(sql`select reason from stock_movement order by created_at`)).rows.map((r) => r.reason);
  expect(reasons).toEqual(["purchase", "consumption", "adjustment_out"]);
});

test("weighing more than the system thought records an adjustment in", async () => {
  const id = await oneSpool();
  await consume(id, "500");
  const r = await setRemainingByWeighing({ spoolId: id, grossGrams: "730", userId });
  expect(r.adjustment.toString()).toBe("50");
  expect((await getBalance({ type: "spool", spoolId: id }, WH)).toString()).toBe("550");
});

test("weighing below the empty spool weight leaves 0 g and empties it", async () => {
  const id = await oneSpool();
  const r = await setRemainingByWeighing({ spoolId: id, grossGrams: "150", userId });
  expect(r.remainingGrams.toString()).toBe("0");
  expect((await getSpool(id)).status).toBe("empty");
});

test("discarding writes off the remaining grams as loss", async () => {
  const id = await oneSpool();
  await setSpoolStatus(id, "discarded", userId);
  expect((await getSpool(id)).status).toBe("discarded");
  expect((await getSpool(id)).remainingGrams).toBe("0.000");
  expect((await getBalance({ type: "spool", spoolId: id }, WH)).toString()).toBe("0");
  await expect(consume(id, "1")).rejects.toThrow();
});

test("list filters by material and status", async () => {
  const a = await oneSpool();
  await oneSpool();
  await consume(a, "1000");
  expect((await listSpools({ status: ["empty"] })).map((s) => s.id)).toEqual([a]);
  expect(await listSpools({ materialId: pla })).toHaveLength(2);
});
