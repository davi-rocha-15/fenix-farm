import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { user } from "@/lib/db/schema/auth";
import { db } from "@/lib/db/client";
import { Decimal } from "@/lib/decimal";
import { material, product, type MaterialKind } from "@/modules/catalog/schema";
import { productLot, spool, stockLocation, stockMovement, type MovementReason } from "./schema";

/** Materials with their total stock (filament: grams left on non-empty spools). */
export async function listMaterialsWithTotals(filter: { kind?: MaterialKind; includeInactive?: boolean } = {}) {
  const rows = await db.execute<{
    id: string; sku: string; name: string; kind: MaterialKind; unit: string; active: boolean;
    min_quantity: string | null; color_hex: string | null; total: string; spools: number;
  }>(sql`
    select m.id, m.sku, m.name, m.kind, m.unit, m.active, m.min_quantity, m.color_hex,
      case when m.kind = 'filament' then
        coalesce((select sum(s.remaining_grams) from ${spool} s where s.material_id = m.id and s.status not in ('empty','discarded')), 0)
      else
        coalesce((select sum(case when mv.to_location_id is not null then mv.quantity else 0 end)
                       - sum(case when mv.from_location_id is not null then mv.quantity else 0 end)
                  from ${stockMovement} mv where mv.material_id = m.id), 0)
      end::text as total,
      (select count(*)::int from ${spool} s where s.material_id = m.id and s.status not in ('empty','discarded')) as spools
    from ${material} m
    where (${filter.kind ?? null}::material_kind is null or m.kind = ${filter.kind ?? null}::material_kind)
      and (${filter.includeInactive ?? false} or m.active)
    order by m.active desc, m.name
  `);
  return rows.rows.map((r) => {
    const total = new Decimal(r.total);
    return {
      id: r.id, sku: r.sku, name: r.name, kind: r.kind, unit: r.unit, active: r.active, colorHex: r.color_hex,
      spools: r.spools, total,
      minQuantity: r.min_quantity === null ? null : new Decimal(r.min_quantity),
      low: r.min_quantity !== null && total.lte(r.min_quantity),
    };
  });
}

/** Finished-product balance per product at a location (sum over lots). */
export async function listProductsWithStock(filter: { includeInactive?: boolean } = {}) {
  const rows = await db.execute<{ id: string; sku: string; name: string; category: string | null; active: boolean; ready: string }>(sql`
    select p.id, p.sku, p.name, p.category, p.active,
      coalesce((select sum(case when mv.to_location_id = '00000000-0000-4000-8000-000000000002' then mv.quantity
                                 when mv.from_location_id = '00000000-0000-4000-8000-000000000002' then -mv.quantity else 0 end)
                from ${stockMovement} mv where mv.product_id = p.id), 0)::text as ready
    from ${product} p
    where ${filter.includeInactive ?? false} or p.active
    order by p.active desc, p.name
  `);
  return rows.rows.map((r) => ({ ...r, ready: new Decimal(r.ready) }));
}

/** Lots of a product with their balance at each location (only non-zero). */
export async function getProductLots(productId: string) {
  const rows = await db.execute<{
    lot_id: string; source: string; machine_id: string | null; produced_at: string; unit_cost: string;
    location_id: string; location_name: string; balance: string;
  }>(sql`
    select l.id as lot_id, l.source, l.machine_id, l.produced_at, l.unit_cost, loc.id as location_id, loc.name as location_name,
      sum(case when mv.to_location_id = loc.id then mv.quantity else -mv.quantity end)::text as balance
    from ${productLot} l
    join ${stockMovement} mv on mv.lot_id = l.id
    join ${stockLocation} loc on loc.id = mv.to_location_id or loc.id = mv.from_location_id
    where l.product_id = ${productId}
    group by l.id, loc.id
    having sum(case when mv.to_location_id = loc.id then mv.quantity else -mv.quantity end) <> 0
    order by l.produced_at, l.id
  `);
  return rows.rows.map((r) => ({
    lotId: r.lot_id, source: r.source, machineId: r.machine_id, producedAt: new Date(r.produced_at),
    unitCost: new Decimal(r.unit_cost), locationName: r.location_name, balance: new Decimal(r.balance),
  }));
}

export function listLocations() {
  return db.select().from(stockLocation).where(eq(stockLocation.active, true)).orderBy(stockLocation.name);
}

export type MovementFilter = {
  page?: number;
  itemType?: "material" | "product" | "spool";
  reason?: MovementReason;
  materialId?: string;
  productId?: string;
  spoolId?: string;
};

export const MOVEMENTS_PAGE_SIZE = 50;

/** The ledger, newest first, with names (inactive items included) and who recorded each row. */
export async function listMovements(filter: MovementFilter = {}) {
  const page = Math.max(1, filter.page ?? 1);
  const fromLoc = alias(stockLocation, "from_loc");
  const toLoc = alias(stockLocation, "to_loc");
  const spoolMat = alias(material, "spool_mat");
  const where: SQL[] = [];
  if (filter.itemType) where.push(eq(stockMovement.itemType, filter.itemType));
  if (filter.reason) where.push(eq(stockMovement.reason, filter.reason));
  if (filter.materialId) where.push(eq(stockMovement.materialId, filter.materialId));
  if (filter.productId) where.push(eq(stockMovement.productId, filter.productId));
  if (filter.spoolId) where.push(eq(stockMovement.spoolId, filter.spoolId));

  const rows = await db
    .select({
      id: stockMovement.id,
      itemType: stockMovement.itemType,
      createdAt: stockMovement.createdAt,
      reason: stockMovement.reason,
      quantity: stockMovement.quantity,
      note: stockMovement.note,
      materialName: material.name,
      materialUnit: material.unit,
      productName: product.name,
      spoolCode: spool.code,
      spoolMaterialName: spoolMat.name,
      fromName: fromLoc.name,
      toName: toLoc.name,
      userName: user.name,
    })
    .from(stockMovement)
    .leftJoin(material, eq(material.id, stockMovement.materialId))
    .leftJoin(product, eq(product.id, stockMovement.productId))
    .leftJoin(spool, eq(spool.id, stockMovement.spoolId))
    .leftJoin(spoolMat, eq(spoolMat.id, spool.materialId))
    .leftJoin(fromLoc, eq(fromLoc.id, stockMovement.fromLocationId))
    .leftJoin(toLoc, eq(toLoc.id, stockMovement.toLocationId))
    .leftJoin(user, eq(user.id, stockMovement.createdBy))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(stockMovement.createdAt), desc(stockMovement.id))
    .limit(MOVEMENTS_PAGE_SIZE + 1)
    .offset((page - 1) * MOVEMENTS_PAGE_SIZE);

  return {
    page,
    hasNext: rows.length > MOVEMENTS_PAGE_SIZE,
    rows: rows.slice(0, MOVEMENTS_PAGE_SIZE).map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      reason: r.reason,
      quantity: new Decimal(r.quantity),
      note: r.note,
      itemName:
        r.itemType === "material" ? r.materialName! : r.itemType === "product" ? r.productName! : `${r.spoolCode} · ${r.spoolMaterialName}`,
      unit: r.itemType === "material" ? r.materialUnit! : r.itemType === "product" ? "un" : "g",
      fromName: r.fromName,
      toName: r.toName,
      userName: r.userName,
    })),
  };
}
