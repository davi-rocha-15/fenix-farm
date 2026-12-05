CREATE TYPE "public"."material_kind" AS ENUM('filament', 'packaging', 'tool', 'accessory', 'print_supply', 'other');--> statement-breakpoint
CREATE TYPE "public"."material_unit" AS ENUM('g', 'un', 'ml', 'm');--> statement-breakpoint
CREATE TYPE "public"."stock_location_kind" AS ENUM('warehouse', 'ready_stock', 'consignment', 'machine_slot');--> statement-breakpoint
CREATE TYPE "public"."product_lot_source" AS ENUM('production', 'migration', 'manual');--> statement-breakpoint
CREATE TYPE "public"."stock_item_type" AS ENUM('material', 'product', 'spool');--> statement-breakpoint
CREATE TYPE "public"."stock_movement_reason" AS ENUM('purchase', 'consumption', 'production', 'sale', 'consignment_out', 'consignment_return', 'adjustment_in', 'adjustment_out', 'loss', 'transfer');--> statement-breakpoint
CREATE TYPE "public"."spool_status" AS ENUM('sealed', 'open', 'loaded', 'empty', 'discarded');--> statement-breakpoint
CREATE SEQUENCE "public"."spool_code_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "material" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"kind" "material_kind" NOT NULL,
	"unit" "material_unit" NOT NULL,
	"avg_unit_cost" numeric(14, 6) DEFAULT '0' NOT NULL,
	"min_quantity" numeric(14, 3),
	"active" boolean DEFAULT true NOT NULL,
	"filament_type" text,
	"color_name" text,
	"color_hex" char(7),
	"brand" text,
	"diameter_mm" numeric(4, 2) DEFAULT '1.75',
	"spool_net_grams" numeric(14, 3),
	"empty_spool_grams" numeric(14, 3),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "material_sku_unique" UNIQUE("sku"),
	CONSTRAINT "material_filament_shape" CHECK ("material"."kind" <> 'filament' or ("material"."unit" = 'g' and "material"."spool_net_grams" is not null and "material"."spool_net_grams" > 0)),
	CONSTRAINT "material_min_quantity_nonneg" CHECK ("material"."min_quantity" is null or "material"."min_quantity" >= 0),
	CONSTRAINT "material_avg_cost_nonneg" CHECK ("material"."avg_unit_cost" >= 0)
);
--> statement-breakpoint
CREATE TABLE "product" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"category" text,
	"active" boolean DEFAULT true NOT NULL,
	"standard_unit_cost" numeric(14, 6),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_sku_unique" UNIQUE("sku")
);
--> statement-breakpoint
CREATE TABLE "product_lot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"source" "product_lot_source" NOT NULL,
	"plate_id" uuid,
	"machine_id" uuid,
	"quantity_produced" numeric(14, 3) NOT NULL,
	"unit_cost" numeric(14, 6) NOT NULL,
	"produced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_lot_quantity_positive" CHECK ("product_lot"."quantity_produced" > 0),
	CONSTRAINT "product_lot_cost_nonneg" CHECK ("product_lot"."unit_cost" >= 0)
);
--> statement-breakpoint
CREATE TABLE "spool" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"material_id" uuid NOT NULL,
	"initial_grams" numeric(14, 3) NOT NULL,
	"remaining_grams" numeric(14, 3) NOT NULL,
	"cost_cents" integer NOT NULL,
	"status" "spool_status" DEFAULT 'sealed' NOT NULL,
	"location_id" uuid NOT NULL,
	"opened_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spool_code_unique" UNIQUE("code"),
	CONSTRAINT "spool_remaining_nonneg" CHECK ("spool"."remaining_grams" >= 0),
	CONSTRAINT "spool_initial_positive" CHECK ("spool"."initial_grams" > 0),
	CONSTRAINT "spool_cost_nonneg" CHECK ("spool"."cost_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "stock_location" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "stock_location_kind" NOT NULL,
	"name" text NOT NULL,
	"ref_id" uuid,
	"slot" smallint,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_movement" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_type" "stock_item_type" NOT NULL,
	"material_id" uuid,
	"product_id" uuid,
	"lot_id" uuid,
	"spool_id" uuid,
	"from_location_id" uuid,
	"to_location_id" uuid,
	"quantity" numeric(14, 3) NOT NULL,
	"unit_cost" numeric(14, 6),
	"reason" "stock_movement_reason" NOT NULL,
	"ref_type" text,
	"ref_id" uuid,
	"note" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movement_quantity_positive" CHECK ("stock_movement"."quantity" > 0),
	CONSTRAINT "stock_movement_has_location" CHECK ("stock_movement"."from_location_id" is not null or "stock_movement"."to_location_id" is not null),
	CONSTRAINT "stock_movement_distinct_locations" CHECK ("stock_movement"."from_location_id" is distinct from "stock_movement"."to_location_id"),
	CONSTRAINT "stock_movement_item_shape" CHECK (("stock_movement"."item_type" = 'material' and "stock_movement"."material_id" is not null and "stock_movement"."product_id" is null and "stock_movement"."lot_id" is null and "stock_movement"."spool_id" is null)
       or ("stock_movement"."item_type" = 'product' and "stock_movement"."product_id" is not null and "stock_movement"."lot_id" is not null and "stock_movement"."material_id" is null and "stock_movement"."spool_id" is null)
       or ("stock_movement"."item_type" = 'spool' and "stock_movement"."spool_id" is not null and "stock_movement"."material_id" is null and "stock_movement"."product_id" is null and "stock_movement"."lot_id" is null))
);
--> statement-breakpoint
ALTER TABLE "product_lot" ADD CONSTRAINT "product_lot_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spool" ADD CONSTRAINT "spool_material_id_material_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."material"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spool" ADD CONSTRAINT "spool_location_id_stock_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."stock_location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_material_id_material_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."material"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_lot_id_product_lot_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."product_lot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_spool_id_spool_id_fk" FOREIGN KEY ("spool_id") REFERENCES "public"."spool"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_from_location_id_stock_location_id_fk" FOREIGN KEY ("from_location_id") REFERENCES "public"."stock_location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_to_location_id_stock_location_id_fk" FOREIGN KEY ("to_location_id") REFERENCES "public"."stock_location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_lot_product_idx" ON "product_lot" USING btree ("product_id","produced_at");--> statement-breakpoint
CREATE INDEX "spool_material_idx" ON "spool" USING btree ("material_id","status");--> statement-breakpoint
CREATE INDEX "stock_movement_material_idx" ON "stock_movement" USING btree ("material_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_movement_lot_idx" ON "stock_movement" USING btree ("lot_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_movement_spool_idx" ON "stock_movement" USING btree ("spool_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_movement_to_idx" ON "stock_movement" USING btree ("to_location_id");--> statement-breakpoint
CREATE INDEX "stock_movement_from_idx" ON "stock_movement" USING btree ("from_location_id");--> statement-breakpoint
CREATE INDEX "stock_movement_created_idx" ON "stock_movement" USING btree ("created_at");--> statement-breakpoint
CREATE FUNCTION "stock_movement_immutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'stock_movement is append-only: record a new adjustment instead';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "stock_movement_no_update_delete" BEFORE UPDATE OR DELETE ON "stock_movement"
  FOR EACH ROW EXECUTE FUNCTION "stock_movement_immutable"();--> statement-breakpoint
INSERT INTO "stock_location" ("id", "kind", "name") VALUES
  ('00000000-0000-4000-8000-000000000001', 'warehouse', 'Fenix — Insumos'),
  ('00000000-0000-4000-8000-000000000002', 'ready_stock', 'Pronta-entrega')
ON CONFLICT ("id") DO NOTHING;
