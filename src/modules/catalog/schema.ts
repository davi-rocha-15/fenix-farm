import { sql } from "drizzle-orm";
import { boolean, check, char, numeric, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const materialKind = pgEnum("material_kind", [
  "filament",
  "packaging",
  "tool",
  "accessory",
  "print_supply",
  "other",
]);
export type MaterialKind = (typeof materialKind.enumValues)[number];

export const materialUnit = pgEnum("material_unit", ["g", "un", "ml", "m"]);
export type MaterialUnit = (typeof materialUnit.enumValues)[number];

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

/** Finished goods sold by Fenix. Never deleted: `active = false`. */
export const product = pgTable("product", {
  id: uuid("id").primaryKey().defaultRandom(),
  sku: text("sku").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category"),
  active: boolean("active").default(true).notNull(),
  // Filled by the production (P04) and pricing (P05) modules.
  standardUnitCost: numeric("standard_unit_cost", { precision: 14, scale: 6 }),
  ...timestamps,
});

/** Every input used in orders: filament, packaging, tools, accessories, supplies. */
export const material = pgTable(
  "material",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sku: text("sku").notNull().unique(),
    name: text("name").notNull(),
    kind: materialKind("kind").notNull(),
    unit: materialUnit("unit").notNull(),
    avgUnitCost: numeric("avg_unit_cost", { precision: 14, scale: 6 }).default("0").notNull(),
    minQuantity: numeric("min_quantity", { precision: 14, scale: 3 }),
    active: boolean("active").default(true).notNull(),
    // Filament only (null for the other kinds).
    filamentType: text("filament_type"),
    colorName: text("color_name"),
    colorHex: char("color_hex", { length: 7 }),
    brand: text("brand"),
    diameterMm: numeric("diameter_mm", { precision: 4, scale: 2 }).default("1.75"),
    spoolNetGrams: numeric("spool_net_grams", { precision: 14, scale: 3 }),
    emptySpoolGrams: numeric("empty_spool_grams", { precision: 14, scale: 3 }),
    ...timestamps,
  },
  (t) => [
    check(
      "material_filament_shape",
      sql`${t.kind} <> 'filament' or (${t.unit} = 'g' and ${t.spoolNetGrams} is not null and ${t.spoolNetGrams} > 0)`,
    ),
    check("material_min_quantity_nonneg", sql`${t.minQuantity} is null or ${t.minQuantity} >= 0`),
    check("material_avg_cost_nonneg", sql`${t.avgUnitCost} >= 0`),
  ],
);
