CREATE TABLE "product_bom_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid,
	"unit_code" text,
	"unit_name" text,
	"unit_symbol" text,
	"unit_magnitude" text,
	"unit_allows_fractions" boolean,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"bom_id" uuid NOT NULL,
	"component_id" uuid NOT NULL,
	"quantity" numeric NOT NULL,
	"notes" text,
	"sort_order" integer NOT NULL,
	CONSTRAINT "bom_component" UNIQUE("bom_id","component_id"),
	CONSTRAINT "bom_quantity_positive" CHECK ("product_bom_items"."quantity" > 0 and "product_bom_items"."quantity" < 'Infinity'::numeric),
	CONSTRAINT "bom_item_snapshot" CHECK (num_nonnulls("product_bom_items"."unit_id", "product_bom_items"."unit_code", "product_bom_items"."unit_name",
    "product_bom_items"."unit_symbol", "product_bom_items"."unit_magnitude", "product_bom_items"."unit_allows_fractions") in (0, 6))
);
--> statement-breakpoint
CREATE TABLE "product_boms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid,
	"unit_code" text,
	"unit_name" text,
	"unit_symbol" text,
	"unit_magnitude" text,
	"unit_allows_fractions" boolean,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"output_quantity" numeric NOT NULL,
	"description" text,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"published_at" timestamp with time zone,
	"published_by" uuid,
	CONSTRAINT "bom_version" UNIQUE("product_id","version"),
	CONSTRAINT "bom_version_positive" CHECK ("product_boms"."version" > 0),
	CONSTRAINT "bom_output_positive" CHECK ("product_boms"."output_quantity" > 0 and "product_boms"."output_quantity" < 'Infinity'::numeric),
	CONSTRAINT "bom_publication" CHECK (num_nonnulls("product_boms"."published_at", "product_boms"."published_by", "product_boms"."unit_id", "product_boms"."unit_code",
    "product_boms"."unit_name", "product_boms"."unit_symbol", "product_boms"."unit_magnitude", "product_boms"."unit_allows_fractions") =
    case when "product_boms"."status" = 'DRAFT' then 0 when "product_boms"."status" in ('ACTIVE','ARCHIVED') then 8 else -1 end)
);
--> statement-breakpoint
ALTER TABLE "product_bom_items" ADD CONSTRAINT "product_bom_items_unit_id_units_of_measure_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units_of_measure"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_bom_items" ADD CONSTRAINT "product_bom_items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_bom_items" ADD CONSTRAINT "product_bom_items_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_bom_items" ADD CONSTRAINT "product_bom_items_bom_id_product_boms_id_fk" FOREIGN KEY ("bom_id") REFERENCES "public"."product_boms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_bom_items" ADD CONSTRAINT "product_bom_items_component_id_products_id_fk" FOREIGN KEY ("component_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_boms" ADD CONSTRAINT "product_boms_unit_id_units_of_measure_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units_of_measure"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_boms" ADD CONSTRAINT "product_boms_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_boms" ADD CONSTRAINT "product_boms_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_boms" ADD CONSTRAINT "product_boms_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_boms" ADD CONSTRAINT "product_boms_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bom_item_component" ON "product_bom_items" USING btree ("component_id");--> statement-breakpoint
CREATE INDEX "bom_item_order" ON "product_bom_items" USING btree ("bom_id","sort_order","id");--> statement-breakpoint
CREATE UNIQUE INDEX "bom_draft" ON "product_boms" USING btree ("product_id") WHERE "product_boms"."status" = 'DRAFT';--> statement-breakpoint
CREATE UNIQUE INDEX "bom_active" ON "product_boms" USING btree ("product_id") WHERE "product_boms"."status" = 'ACTIVE';