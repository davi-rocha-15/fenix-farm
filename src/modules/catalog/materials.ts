import { and, eq, isNotNull, notInArray, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { Decimal } from "@/lib/decimal";
import { DomainError, NotFoundError } from "@/modules/inventory/errors";
import { recordMovement, withTx } from "@/modules/inventory/ledger";
import { spool, stockMovement } from "@/modules/inventory/schema";
import { LOCATION_WAREHOUSE_ID } from "@/modules/inventory/seed-locations";
import { mapUnique } from "./db-errors";
import { material } from "./schema";
import { firstIssue, materialInput, type MaterialInput } from "./validation";

function parse(input: MaterialInput) {
  const parsed = materialInput.safeParse(input);
  if (!parsed.success) throw new DomainError(firstIssue(parsed.error));
  return parsed.data;
}

export async function createMaterial(input: MaterialInput): Promise<{ id: string }> {
  const data = parse(input);
  const [row] = await mapUnique(db.insert(material).values(data).returning({ id: material.id }));
  return row;
}

/** Kind cannot change once created (filament history lives in spools). */
export async function updateMaterial(id: string, input: MaterialInput): Promise<void> {
  const current = await getMaterial(id);
  const data = parse({ ...input, kind: current.kind });
  await mapUnique(db.update(material).set(data).where(eq(material.id, id)));
}

/** Never deleted: movements keep pointing at it and keep showing its name. */
export async function deactivateMaterial(id: string): Promise<void> {
  await db.update(material).set({ active: false }).where(eq(material.id, id));
}

export async function reactivateMaterial(id: string): Promise<void> {
  await db.update(material).set({ active: true }).where(eq(material.id, id));
}

export async function getMaterial(id: string) {
  const row = await db.query.material.findFirst({ where: eq(material.id, id) });
  if (!row) throw new NotFoundError("Insumo");
  return row;
}

export async function listMaterials(filter: { kind?: (typeof material.$inferSelect)["kind"]; includeInactive?: boolean } = {}) {
  return db.query.material.findMany({
    where: and(
      filter.kind ? eq(material.kind, filter.kind) : undefined,
      filter.includeInactive ? undefined : eq(material.active, true),
    ),
    orderBy: (m, { asc }) => [asc(m.name)],
  });
}

/** Total balance of a non-filament material over every location. */
async function totalBalance(ex: Pick<typeof db, "select">, materialId: string): Promise<Decimal> {
  const [row] = await ex
    .select({
      total: sql<string>`coalesce(sum(case when ${stockMovement.toLocationId} is not null then ${stockMovement.quantity} else 0 end), 0)
        - coalesce(sum(case when ${stockMovement.fromLocationId} is not null then ${stockMovement.quantity} else 0 end), 0)`,
    })
    .from(stockMovement)
    // A transfer has both ends and nets to zero, as it should.
    .where(eq(stockMovement.materialId, materialId));
  return new Decimal(row?.total ?? 0);
}

/**
 * Stock purchase of a non-filament material. Updates the weighted average cost:
 * (balance × avg + total) / (balance + quantity).
 */
export async function registerPurchase(input: {
  materialId: string;
  quantity: Decimal.Value;
  totalCents: number;
  locationId?: string;
  supplier?: string;
  userId: string;
}): Promise<void> {
  const quantity = new Decimal(input.quantity);
  if (quantity.lte(0)) throw new DomainError("A quantidade deve ser maior que zero");
  if (!Number.isInteger(input.totalCents) || input.totalCents < 0) throw new DomainError("Valor total inválido");

  await withTx(async (tx) => {
    const [m] = await tx.select().from(material).where(eq(material.id, input.materialId)).for("update");
    if (!m) throw new NotFoundError("Insumo");
    if (m.kind === "filament") throw new DomainError("Filamento entra por rolo: use a tela de rolos");

    const total = new Decimal(input.totalCents).div(100);
    const balance = Decimal.max(await totalBalance(tx, m.id), 0);
    const newAvg = balance.mul(m.avgUnitCost).plus(total).div(balance.plus(quantity));

    await recordMovement(tx, {
      item: { type: "material", materialId: m.id },
      to: input.locationId ?? LOCATION_WAREHOUSE_ID,
      quantity,
      unitCost: total.div(quantity),
      reason: "purchase",
      note: input.supplier ? `Fornecedor: ${input.supplier}` : undefined,
      userId: input.userId,
    });
    await tx.update(material).set({ avgUnitCost: newAvg.toFixed(6) }).where(eq(material.id, m.id));
  });
}

export async function getMaterialTotal(materialId: string): Promise<Decimal> {
  const m = await getMaterial(materialId);
  if (m.kind !== "filament") return totalBalance(db, materialId);
  const [row] = await db
    .select({ grams: sql<string>`coalesce(sum(${spool.remainingGrams}), 0)` })
    .from(spool)
    .where(and(eq(spool.materialId, materialId), notInArray(spool.status, ["empty", "discarded"])));
  return new Decimal(row?.grams ?? 0);
}

/** Active materials with a minimum whose total (or, for filament, grams left in spools) is at or below it. */
export async function listLowStock(): Promise<
  Array<{ materialId: string; name: string; quantity: Decimal; minQuantity: Decimal; unit: string }>
> {
  const candidates = await db
    .select()
    .from(material)
    .where(and(eq(material.active, true), isNotNull(material.minQuantity)))
    .orderBy(material.name);
  const result = [];
  for (const m of candidates) {
    const quantity = await getMaterialTotal(m.id);
    const min = new Decimal(m.minQuantity!);
    if (quantity.lte(min)) result.push({ materialId: m.id, name: m.name, quantity, minQuantity: min, unit: m.unit });
  }
  return result;
}

/** Manual stock out of a non-filament material (use, loss or correction). */
export async function registerMaterialOut(input: {
  materialId: string;
  quantity: Decimal.Value;
  reason: "consumption" | "loss" | "adjustment_out";
  locationId?: string;
  note?: string;
  userId: string;
}): Promise<void> {
  await withTx(async (tx) => {
    const [m] = await tx.select({ kind: material.kind }).from(material).where(eq(material.id, input.materialId));
    if (!m) throw new NotFoundError("Insumo");
    if (m.kind === "filament") throw new DomainError("Filamento sai pelo rolo: use a tela de rolos");
    await recordMovement(tx, {
      item: { type: "material", materialId: input.materialId },
      from: input.locationId ?? LOCATION_WAREHOUSE_ID,
      quantity: input.quantity,
      reason: input.reason,
      note: input.note,
      userId: input.userId,
    });
  });
}
