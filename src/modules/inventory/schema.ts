import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgEnum,
  pgSequence,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "@/lib/db/schema/auth";
import { material, product } from "@/modules/catalog/schema";

export const locationKind = pgEnum("stock_location_kind", ["warehouse", "ready_stock", "consignment", "machine_slot"]);

export const stockLocation = pgTable("stock_location", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: locationKind("kind").notNull(),
  name: text("name").notNull(),
  // Exhibitor (P08) or machine (P03), depending on kind.
  refId: uuid("ref_id"),
  slot: smallint("slot"),
  active: boolean("active").default(true).notNull(),
});

/** Source of spool codes R-0001, R-0002…: a sequence never hands out a number twice. */
export const spoolCodeSeq = pgSequence("spool_code_seq", { startWith: 1 });

export const spoolStatus = pgEnum("spool_status", ["sealed", "open", "loaded", "empty", "discarded"]);
export type SpoolStatus = (typeof spoolStatus.enumValues)[number];

export const spool = pgTable(
  "spool",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    materialId: uuid("material_id")
      .notNull()
      .references(() => material.id),
    initialGrams: numeric("initial_grams", { precision: 14, scale: 3 }).notNull(),
    remainingGrams: numeric("remaining_grams", { precision: 14, scale: 3 }).notNull(),
    costCents: integer("cost_cents").notNull(),
    status: spoolStatus("status").default("sealed").notNull(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => stockLocation.id),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("spool_remaining_nonneg", sql`${t.remainingGrams} >= 0`),
    check("spool_initial_positive", sql`${t.initialGrams} > 0`),
    check("spool_cost_nonneg", sql`${t.costCents} >= 0`),
    index("spool_material_idx").on(t.materialId, t.status),
  ],
);

export const lotSource = pgEnum("product_lot_source", ["production", "migration", "manual"]);
export type LotSource = (typeof lotSource.enumValues)[number];

/** A batch of finished product. Its machine decides which investor a sale credits (spec §5.4). */
export const productLot = pgTable(
  "product_lot",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    source: lotSource("source").notNull(),
    // Foreign keys are added by P03 (machine) and P04 (plate).
    plateId: uuid("plate_id"),
    machineId: uuid("machine_id"),
    quantityProduced: numeric("quantity_produced", { precision: 14, scale: 3 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 14, scale: 6 }).notNull(),
    producedAt: timestamp("produced_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("product_lot_quantity_positive", sql`${t.quantityProduced} > 0`),
    check("product_lot_cost_nonneg", sql`${t.unitCost} >= 0`),
    index("product_lot_product_idx").on(t.productId, t.producedAt),
  ],
);

export const movementItemType = pgEnum("stock_item_type", ["material", "product", "spool"]);

export const movementReason = pgEnum("stock_movement_reason", [
  "purchase",
  "consumption",
  "production",
  "sale",
  "consignment_out",
  "consignment_return",
  "adjustment_in",
  "adjustment_out",
  "loss",
  "transfer",
]);
export type MovementReason = (typeof movementReason.enumValues)[number];

/**
 * The stock ledger. Balances are always sums of these rows; rows are never
 * updated or deleted (a trigger enforces it). Corrections are new adjustments.
 */
export const stockMovement = pgTable(
  "stock_movement",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemType: movementItemType("item_type").notNull(),
    materialId: uuid("material_id").references(() => material.id),
    productId: uuid("product_id").references(() => product.id),
    lotId: uuid("lot_id").references(() => productLot.id),
    spoolId: uuid("spool_id").references(() => spool.id),
    fromLocationId: uuid("from_location_id").references(() => stockLocation.id),
    toLocationId: uuid("to_location_id").references(() => stockLocation.id),
    quantity: numeric("quantity", { precision: 14, scale: 3 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 14, scale: 6 }),
    reason: movementReason("reason").notNull(),
    refType: text("ref_type"),
    refId: uuid("ref_id"),
    note: text("note"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("stock_movement_quantity_positive", sql`${t.quantity} > 0`),
    check("stock_movement_has_location", sql`${t.fromLocationId} is not null or ${t.toLocationId} is not null`),
    check("stock_movement_distinct_locations", sql`${t.fromLocationId} is distinct from ${t.toLocationId}`),
    check(
      "stock_movement_item_shape",
      sql`(${t.itemType} = 'material' and ${t.materialId} is not null and ${t.productId} is null and ${t.lotId} is null and ${t.spoolId} is null)
       or (${t.itemType} = 'product' and ${t.productId} is not null and ${t.lotId} is not null and ${t.materialId} is null and ${t.spoolId} is null)
       or (${t.itemType} = 'spool' and ${t.spoolId} is not null and ${t.materialId} is null and ${t.productId} is null and ${t.lotId} is null)`,
    ),
    index("stock_movement_material_idx").on(t.materialId, t.createdAt),
    index("stock_movement_lot_idx").on(t.lotId, t.createdAt),
    index("stock_movement_spool_idx").on(t.spoolId, t.createdAt),
    index("stock_movement_to_idx").on(t.toLocationId),
    index("stock_movement_from_idx").on(t.fromLocationId),
    index("stock_movement_created_idx").on(t.createdAt),
  ],
);
