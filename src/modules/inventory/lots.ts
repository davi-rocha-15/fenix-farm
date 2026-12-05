import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { Decimal } from "@/lib/decimal";
import { product } from "@/modules/catalog/schema";
import { DomainError, InsufficientStockError, NotFoundError } from "./errors";
import { recordMovement, type Tx } from "./ledger";
import { productLot, stockMovement, type LotSource, type MovementReason } from "./schema";

export type LotAllocation = { lotId: string; quantity: Decimal; machineId: string | null };

/** Creates a lot of finished product and its entry movement into toLocationId. */
export async function createLot(
  tx: Tx,
  input: {
    productId: string;
    quantity: Decimal.Value;
    unitCost: Decimal.Value;
    source: LotSource;
    plateId?: string;
    machineId?: string;
    producedAt?: Date;
    toLocationId: string;
    userId: string;
  },
): Promise<{ lotId: string }> {
  const quantity = new Decimal(input.quantity);
  if (quantity.lte(0)) throw new DomainError("A quantidade deve ser maior que zero");
  const unitCost = new Decimal(input.unitCost);
  if (unitCost.isNegative()) throw new DomainError("O custo não pode ser negativo");
  const [exists] = await tx.select({ id: product.id }).from(product).where(eq(product.id, input.productId));
  if (!exists) throw new NotFoundError("Produto");

  const [lot] = await tx
    .insert(productLot)
    .values({
      productId: input.productId,
      source: input.source,
      plateId: input.plateId ?? null,
      machineId: input.machineId ?? null,
      quantityProduced: quantity.toFixed(3),
      unitCost: unitCost.toFixed(6),
      producedAt: input.producedAt ?? new Date(),
    })
    .returning({ id: productLot.id });

  await recordMovement(tx, {
    item: { type: "product", productId: input.productId, lotId: lot.id },
    to: input.toLocationId,
    quantity,
    unitCost,
    reason: input.source === "production" ? "production" : "adjustment_in",
    ref: input.plateId ? { type: "plate", id: input.plateId } : undefined,
    userId: input.userId,
  });
  return { lotId: lot.id };
}

type LotBalance = { lotId: string; machineId: string | null; balance: Decimal };

/**
 * Lot balances at a location, oldest first (producedAt, then id).
 * With lock, every lot of the product is locked first (in id order, so two
 * callers never deadlock), which makes the balances safe to spend.
 */
async function lotBalances(ex: Tx | typeof db, productId: string, locationId: string, lock: boolean): Promise<LotBalance[]> {
  if (lock) {
    await ex.select({ id: productLot.id }).from(productLot).where(eq(productLot.productId, productId)).orderBy(asc(productLot.id)).for("update");
  }
  const rows = await ex
    .select({
      lotId: productLot.id,
      machineId: productLot.machineId,
      balance: sql<string>`coalesce(sum(case when ${stockMovement.toLocationId} = ${locationId} then ${stockMovement.quantity}
        when ${stockMovement.fromLocationId} = ${locationId} then -${stockMovement.quantity} else 0 end), 0)`,
    })
    .from(productLot)
    .leftJoin(stockMovement, eq(stockMovement.lotId, productLot.id))
    .where(eq(productLot.productId, productId))
    .groupBy(productLot.id)
    .orderBy(asc(productLot.producedAt), asc(productLot.id));
  return rows
    .map((r) => ({ lotId: r.lotId, machineId: r.machineId, balance: new Decimal(r.balance) }))
    .filter((r) => r.balance.gt(0));
}

/** Which lots (oldest first) supply `quantity` at the location. Locks the product's lots. */
export async function allocateFifo(tx: Tx, productId: string, locationId: string, quantity: Decimal.Value): Promise<LotAllocation[]> {
  const wanted = new Decimal(quantity);
  if (wanted.lte(0)) throw new DomainError("A quantidade deve ser maior que zero");
  const lots = await lotBalances(tx, productId, locationId, true);
  const available = lots.reduce((sum, l) => sum.plus(l.balance), new Decimal(0));
  if (available.lt(wanted)) throw new InsufficientStockError(available, wanted, "un");

  const allocation: LotAllocation[] = [];
  let left = wanted;
  for (const l of lots) {
    if (left.lte(0)) break;
    const take = Decimal.min(l.balance, left);
    allocation.push({ lotId: l.lotId, quantity: take, machineId: l.machineId });
    left = left.minus(take);
  }
  return allocation;
}

/**
 * Moves product out of (and optionally into) a location, FIFO across lots:
 * one movement per lot. The returned allocation tells P07 which machine
 * (investor) each unit came from.
 */
export async function moveProduct(
  tx: Tx,
  input: {
    productId: string;
    from: string;
    to?: string;
    quantity: Decimal.Value;
    reason: MovementReason;
    ref?: { type: string; id: string };
    note?: string;
    userId: string;
  },
): Promise<LotAllocation[]> {
  const allocation = await allocateFifo(tx, input.productId, input.from, input.quantity);
  for (const a of allocation) {
    await recordMovement(tx, {
      item: { type: "product", productId: input.productId, lotId: a.lotId },
      from: input.from,
      to: input.to,
      quantity: a.quantity,
      reason: input.reason,
      ref: input.ref,
      note: input.note,
      userId: input.userId,
    });
  }
  return allocation;
}

export async function getProductBalance(productId: string, locationId: string): Promise<Decimal> {
  const lots = await lotBalances(db, productId, locationId, false);
  return lots.reduce((sum, l) => sum.plus(l.balance), new Decimal(0));
}
