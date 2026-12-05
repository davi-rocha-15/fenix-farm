import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { Decimal, toCents } from "@/lib/decimal";
import { material } from "@/modules/catalog/schema";
import { DomainError, NotFoundError } from "./errors";
import { recordMovement, withTx, type Tx } from "./ledger";
import { spool, type SpoolStatus } from "./schema";
import { LOCATION_WAREHOUSE_ID } from "./seed-locations";

export type Spool = typeof spool.$inferSelect;

/**
 * Registers `count` new sealed spools of a filament. Codes R-0001, R-0002…
 * come from a Postgres sequence, so parallel calls never collide.
 */
export async function createSpools(input: {
  materialId: string;
  count: number;
  costCentsEach: number;
  locationId?: string;
  userId: string;
}): Promise<Array<{ id: string; code: string }>> {
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > 100) throw new DomainError("Quantidade de rolos inválida (1 a 100)");
  if (!Number.isInteger(input.costCentsEach) || input.costCentsEach < 0) throw new DomainError("Custo do rolo inválido");

  return withTx(async (tx) => {
    const [m] = await tx.select().from(material).where(eq(material.id, input.materialId));
    if (!m) throw new NotFoundError("Insumo");
    if (m.kind !== "filament" || !m.spoolNetGrams) throw new DomainError("Rolos só existem para filamento");
    if (!m.active) throw new DomainError("Este filamento está desativado");

    const grams = new Decimal(m.spoolNetGrams);
    const locationId = input.locationId ?? LOCATION_WAREHOUSE_ID;
    const created: Array<{ id: string; code: string }> = [];
    for (let i = 0; i < input.count; i++) {
      const [row] = await tx
        .insert(spool)
        .values({
          code: sql`'R-' || lpad(nextval('spool_code_seq')::text, 4, '0')`,
          materialId: m.id,
          initialGrams: grams.toFixed(3),
          remainingGrams: grams.toFixed(3),
          costCents: input.costCentsEach,
          locationId,
        })
        .returning({ id: spool.id, code: spool.code });
      await recordMovement(tx, {
        item: { type: "spool", spoolId: row.id },
        to: locationId,
        quantity: grams,
        unitCost: new Decimal(input.costCentsEach).div(100).div(grams),
        reason: "purchase",
        userId: input.userId,
      });
      created.push(row);
    }
    return created;
  });
}

async function lockSpool(tx: Tx, spoolId: string): Promise<Spool> {
  const [s] = await tx.select().from(spool).where(eq(spool.id, spoolId)).for("update");
  if (!s) throw new NotFoundError("Rolo");
  return s;
}

function statusAfter(s: Spool, remaining: Decimal): Pick<Spool, "status" | "openedAt"> {
  if (remaining.isZero()) return { status: "empty", openedAt: s.openedAt ?? new Date() };
  if (s.status === "sealed") return { status: "open", openedAt: new Date() };
  return { status: s.status, openedAt: s.openedAt };
}

/**
 * Takes grams out of a spool (P04 calls it when a plate finishes). Cost is
 * proportional: grams × spool cost / initial grams, rounded to cents at the end.
 */
export async function consumeFromSpool(
  tx: Tx,
  input: { spoolId: string; grams: Decimal.Value; ref?: { type: string; id: string }; userId: string },
): Promise<{ remainingGrams: Decimal; costCents: number }> {
  const s = await lockSpool(tx, input.spoolId);
  if (s.status === "discarded") throw new DomainError(`O rolo ${s.code} foi descartado`);
  const grams = new Decimal(input.grams);
  const unitCost = new Decimal(s.costCents).div(100).div(s.initialGrams);

  await recordMovement(tx, {
    item: { type: "spool", spoolId: s.id },
    from: s.locationId,
    quantity: grams,
    unitCost,
    reason: "consumption",
    ref: input.ref,
    userId: input.userId,
  });

  const remaining = new Decimal(s.remainingGrams).minus(grams);
  await tx
    .update(spool)
    .set({ remainingGrams: remaining.toFixed(3), ...statusAfter(s, remaining) })
    .where(eq(spool.id, s.id));
  return { remainingGrams: remaining, costCents: toCents(grams.mul(unitCost)) };
}

/** Corrects a spool by weighing it: remaining = gross − empty spool weight (never below 0). */
export async function setRemainingByWeighing(input: {
  spoolId: string;
  grossGrams: Decimal.Value;
  userId: string;
}): Promise<{ remainingGrams: Decimal; adjustment: Decimal }> {
  const gross = new Decimal(input.grossGrams);
  if (!gross.isFinite() || gross.isNegative()) throw new DomainError("Peso inválido");

  return withTx(async (tx) => {
    const s = await lockSpool(tx, input.spoolId);
    if (s.status === "discarded") throw new DomainError(`O rolo ${s.code} foi descartado`);
    const [m] = await tx.select().from(material).where(eq(material.id, s.materialId));
    if (!m?.emptySpoolGrams) throw new DomainError("Cadastre o peso do carretel vazio deste filamento antes de pesar");

    const remaining = Decimal.max(gross.minus(m.emptySpoolGrams), 0).toDecimalPlaces(3);
    const adjustment = remaining.minus(s.remainingGrams);
    if (!adjustment.isZero()) {
      await recordMovement(tx, {
        item: { type: "spool", spoolId: s.id },
        ...(adjustment.isPositive() ? { to: s.locationId } : { from: s.locationId }),
        quantity: adjustment.abs(),
        reason: adjustment.isPositive() ? "adjustment_in" : "adjustment_out",
        note: `Pesagem: ${gross.toString()} g bruto`,
        userId: input.userId,
      });
    }
    await tx
      .update(spool)
      .set({ remainingGrams: remaining.toFixed(3), ...statusAfter(s, remaining) })
      .where(eq(spool.id, s.id));
    return { remainingGrams: remaining, adjustment };
  });
}

/**
 * "discarded" writes the grams still on the spool off as a loss.
 * "open" marks a sealed spool as opened.
 */
export async function setSpoolStatus(spoolId: string, status: "discarded" | "open", userId: string): Promise<void> {
  await withTx(async (tx) => {
    const s = await lockSpool(tx, spoolId);
    if (s.status === "discarded") throw new DomainError(`O rolo ${s.code} já foi descartado`);
    if (status === "open") {
      if (s.status === "sealed") await tx.update(spool).set({ status: "open", openedAt: new Date() }).where(eq(spool.id, s.id));
      return;
    }
    const remaining = new Decimal(s.remainingGrams);
    if (remaining.gt(0)) {
      await recordMovement(tx, {
        item: { type: "spool", spoolId: s.id },
        from: s.locationId,
        quantity: remaining,
        reason: "loss",
        note: "Rolo descartado",
        userId,
      });
    }
    await tx.update(spool).set({ status: "discarded", remainingGrams: "0" }).where(eq(spool.id, s.id));
  });
}

export async function getSpool(id: string): Promise<Spool> {
  const s = await db.query.spool.findFirst({ where: eq(spool.id, id) });
  if (!s) throw new NotFoundError("Rolo");
  return s;
}

export async function getSpoolByCode(code: string): Promise<Spool | undefined> {
  return db.query.spool.findFirst({ where: eq(spool.code, code.trim().toUpperCase()) });
}

export async function listSpools(filter: { materialId?: string; status?: SpoolStatus[] } = {}) {
  return db
    .select({ spool, material: { id: material.id, name: material.name, colorHex: material.colorHex, filamentType: material.filamentType } })
    .from(spool)
    .innerJoin(material, eq(material.id, spool.materialId))
    .where(
      and(
        filter.materialId ? eq(spool.materialId, filter.materialId) : undefined,
        filter.status?.length ? inArray(spool.status, filter.status) : undefined,
      ),
    )
    .orderBy(desc(spool.code))
    .then((rows) => rows.map((r) => ({ ...r.spool, material: r.material })));
}
