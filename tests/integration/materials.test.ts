import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { spool } from "@/lib/db/schema";
import {
  createMaterial, deactivateMaterial, getMaterial, listLowStock, registerPurchase, updateMaterial,
} from "@/modules/catalog/materials";
import { createProduct, deactivateProduct, updateProduct } from "@/modules/catalog/products";
import { DuplicateCodeError } from "@/modules/inventory/errors";
import { getBalance } from "@/modules/inventory/ledger";
import { LOCATION_WAREHOUSE_ID as WH } from "@/modules/inventory/seed-locations";
import { resetAllWithAdmin } from "./inventory-helpers";

let userId: string;
let box: string;
let pla: string;
const boxInput = { sku: "CX-P", name: "Caixa P", kind: "packaging" as const, unit: "un" as const, minQuantity: "20" };
const plaInput = {
  sku: "PLA-BR", name: "PLA Branco", kind: "filament" as const, filamentType: "PLA", colorName: "Branco",
  colorHex: "#ffffff", brand: "Voolt3D", spoolNetGrams: "1000", emptySpoolGrams: "180", minQuantity: "1500",
};

beforeEach(async () => {
  userId = await resetAllWithAdmin();
  box = (await createMaterial(boxInput)).id;
  pla = (await createMaterial(plaInput)).id;
});

test("weighted average cost after two purchases", async () => {
  await registerPurchase({ materialId: box, quantity: 100, totalCents: 5000, userId }); // R$0,50/un
  await registerPurchase({ materialId: box, quantity: 50, totalCents: 4000, userId }); // R$0,80/un
  expect((await getMaterial(box)).avgUnitCost).toBe("0.600000");
  expect((await getBalance({ type: "material", materialId: box }, WH)).toString()).toBe("150");
});

test("filament purchase must go through spools", async () => {
  await expect(registerPurchase({ materialId: pla, quantity: 1000, totalCents: 9000, userId })).rejects.toThrow(/rolo/);
});

test("filament is always measured in grams", async () => {
  expect((await getMaterial(pla)).unit).toBe("g");
});

test("low stock lists box below minimum and filament by remaining spool grams", async () => {
  await registerPurchase({ materialId: box, quantity: 10, totalCents: 500, userId });
  // One open spool with 900 g and one empty: 900 g < 1500 g
  await db.insert(spool).values([
    { code: "R-9001", materialId: pla, initialGrams: "1000", remainingGrams: "900", costCents: 8990, status: "open", locationId: WH },
    { code: "R-9002", materialId: pla, initialGrams: "1000", remainingGrams: "0", costCents: 8990, status: "empty", locationId: WH },
  ]);
  const low = await listLowStock();
  expect(low.map((l) => [l.name, l.quantity.toString(), l.minQuantity.toString(), l.unit])).toEqual([
    ["Caixa P", "10", "20", "un"],
    ["PLA Branco", "900", "1500", "g"],
  ]);
});

test("item above minimum and inactive items are not low", async () => {
  await registerPurchase({ materialId: box, quantity: 50, totalCents: 500, userId });
  await deactivateMaterial(pla);
  expect(await listLowStock()).toEqual([]);
});

test("duplicate sku gives friendly error", async () => {
  await expect(createMaterial({ ...boxInput, name: "Outra" })).rejects.toThrow("Já existe um item com este código");
  await expect(createMaterial({ ...boxInput, name: "Outra" })).rejects.toBeInstanceOf(DuplicateCodeError);
  await createProduct({ sku: "VASO-1", name: "Vaso" });
  await expect(createProduct({ sku: "VASO-1", name: "Vaso 2" })).rejects.toBeInstanceOf(DuplicateCodeError);
});

test("update keeps history and validates input", async () => {
  await updateMaterial(box, { ...boxInput, name: "Caixa pequena" });
  expect((await getMaterial(box)).name).toBe("Caixa pequena");
  await expect(updateMaterial(box, { ...boxInput, name: "" })).rejects.toThrow(/nome/i);
  const { id } = await createProduct({ sku: "VASO-1", name: "Vaso" });
  await updateProduct(id, { sku: "VASO-1", name: "Vaso grande" });
  await deactivateProduct(id);
  const [row] = (await db.execute(sql`select name, active from product`)).rows as { name: string; active: boolean }[];
  expect(row).toEqual({ name: "Vaso grande", active: false });
});

test("purchase rejects zero quantity and negative total", async () => {
  await expect(registerPurchase({ materialId: box, quantity: 0, totalCents: 100, userId })).rejects.toThrow();
  await expect(registerPurchase({ materialId: box, quantity: 1, totalCents: -1, userId })).rejects.toThrow();
});
