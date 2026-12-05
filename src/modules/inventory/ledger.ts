import { and, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { Decimal } from "@/lib/decimal";
import { material, product } from "@/modules/catalog/schema";
import { DomainError, InsufficientStockError, NotFoundError } from "./errors";
import { productLot, spool, stockMovement, type MovementReason } from "./schema";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type ItemRef =
  | { type: "material"; materialId: string }
  | { type: "product"; productId: string; lotId: string }
  | { type: "spool"; spoolId: string };

/** An item as listed in a location's balances: products are summed across their lots. */
export type BalanceItem =
  | { type: "material"; materialId: string }
  | { type: "product"; productId: string }
  | { type: "spool"; spoolId: string };

export type MovementInput = {
  item: ItemRef;
  from?: string;
  to?: string;
  quantity: Decimal.Value;
  reason: MovementReason;
  unitCost?: Decimal.Value;
  ref?: { type: string; id: string };
  note?: string;
  userId: string;
};

/** Runs fn in a read-committed transaction; debits take row locks inside it. */
export function withTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(fn, { isolationLevel: "read committed" });
}

type Executor = Tx | typeof db;

/** Ledger filter for one item: a lot for products, the row itself otherwise. */
function itemFilter(item: ItemRef): SQL {
  switch (item.type) {
    case "material":
      return eq(stockMovement.materialId, item.materialId);
    case "product":
      return eq(stockMovement.lotId, item.lotId);
    case "spool":
      return eq(stockMovement.spoolId, item.spoolId);
  }
}

async function balanceWith(ex: Executor, item: ItemRef, locationId: string): Promise<Decimal> {
  const [row] = await ex
    .select({
      total: sql<string>`coalesce(sum(case when ${stockMovement.toLocationId} = ${locationId} then ${stockMovement.quantity} else 0 end), 0)
        - coalesce(sum(case when ${stockMovement.fromLocationId} = ${locationId} then ${stockMovement.quantity} else 0 end), 0)`,
    })
    .from(stockMovement)
    .where(itemFilter(item));
  return new Decimal(row?.total ?? 0);
}

/**
 * Locks the item's row (material, lot or spool) until the transaction ends, so
 * two debits of the same item run one after the other. Returns the item's unit.
 */
async function lockItem(tx: Tx, item: ItemRef): Promise<string> {
  if (item.type === "material") {
    const [row] = await tx.select({ unit: material.unit }).from(material).where(eq(material.id, item.materialId)).for("update");
    if (!row) throw new NotFoundError("Insumo");
    return row.unit;
  }
  if (item.type === "product") {
    const [row] = await tx
      .select({ id: productLot.id })
      .from(productLot)
      .where(and(eq(productLot.id, item.lotId), eq(productLot.productId, item.productId)))
      .for("update");
    if (!row) throw new NotFoundError("Lote");
    return "un";
  }
  const [row] = await tx.select({ id: spool.id }).from(spool).where(eq(spool.id, item.spoolId)).for("update");
  if (!row) throw new NotFoundError("Rolo");
  return "g";
}

/**
 * Appends one movement to the ledger. With `from`, locks the item and refuses
 * (InsufficientStockError) if the origin location does not hold enough.
 */
export async function recordMovement(tx: Tx, m: MovementInput): Promise<{ id: string }> {
  const quantity = new Decimal(m.quantity);
  if (!quantity.isFinite() || quantity.lte(0)) throw new DomainError("A quantidade deve ser maior que zero");
  if (quantity.decimalPlaces() > 3) throw new DomainError("A quantidade aceita no máximo 3 casas decimais");
  if (!m.from && !m.to) throw new DomainError("Informe o local de origem ou de destino");
  if (m.from && m.from === m.to) throw new DomainError("Origem e destino devem ser diferentes");

  if (m.from) {
    const unit = await lockItem(tx, m.item);
    const available = await balanceWith(tx, m.item, m.from);
    if (available.lt(quantity)) throw new InsufficientStockError(available, quantity, unit);
  }

  const [row] = await tx
    .insert(stockMovement)
    .values({
      itemType: m.item.type,
      materialId: m.item.type === "material" ? m.item.materialId : null,
      productId: m.item.type === "product" ? m.item.productId : null,
      lotId: m.item.type === "product" ? m.item.lotId : null,
      spoolId: m.item.type === "spool" ? m.item.spoolId : null,
      fromLocationId: m.from ?? null,
      toLocationId: m.to ?? null,
      quantity: quantity.toFixed(3),
      unitCost: m.unitCost === undefined ? null : new Decimal(m.unitCost).toFixed(6),
      reason: m.reason,
      refType: m.ref?.type ?? null,
      refId: m.ref?.id ?? null,
      note: m.note ?? null,
      createdBy: m.userId,
    })
    .returning({ id: stockMovement.id });
  return row;
}

export function getBalance(item: ItemRef, locationId: string): Promise<Decimal> {
  return balanceWith(db, item, locationId);
}

/** Every item with a non-zero balance at the location (products grouped per product, not per lot). */
export async function getBalancesByLocation(
  locationId: string,
): Promise<Array<{ item: BalanceItem; name: string; quantity: Decimal; unit: string }>> {
  const rows = await db.execute<{
    item_type: "material" | "product" | "spool";
    item_id: string;
    name: string;
    unit: string;
    qty: string;
  }>(sql`
    with signed as (
      select item_type, material_id, product_id, spool_id,
             case when to_location_id = ${locationId} then quantity else -quantity end as q
      from stock_movement
      where to_location_id = ${locationId} or from_location_id = ${locationId}
    )
    select s.item_type, coalesce(s.material_id, s.product_id, s.spool_id) as item_id, 
           coalesce(m.name, p.name, sp.code || ' · ' || sm.name) as name,
           coalesce(m.unit::text, case when s.item_type = 'product' then 'un' else 'g' end) as unit,
           sum(s.q)::text as qty
    from signed s
    left join ${material} m on m.id = s.material_id
    left join ${product} p on p.id = s.product_id
    left join ${spool} sp on sp.id = s.spool_id
    left join ${material} sm on sm.id = sp.material_id
    group by 1, 2, 3, 4
    having sum(s.q) <> 0
    order by 3
  `);
  return rows.rows.map((r) => ({
    item: toItemRef(r.item_type, r.item_id),
    name: r.name,
    unit: r.unit,
    quantity: new Decimal(r.qty),
  }));
}

function toItemRef(type: "material" | "product" | "spool", id: string): BalanceItem {
  if (type === "material") return { type, materialId: id };
  if (type === "spool") return { type, spoolId: id };
  return { type, productId: id };
}
