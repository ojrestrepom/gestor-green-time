CREATE TABLE "product_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"kind" text NOT NULL,
	"original_name" text NOT NULL,
	"storage_key" uuid NOT NULL,
	"media_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	CONSTRAINT "product_files_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "file_content" CHECK (("product_files"."kind" = 'IMAGE' and "product_files"."media_type" in ('image/jpeg','image/png','image/webp'))
    or ("product_files"."kind" = 'DOCUMENT' and "product_files"."media_type" = 'application/pdf' and not "product_files"."is_primary")),
	CONSTRAINT "file_size" CHECK ("product_files"."size_bytes" > 0)
);
--> statement-breakpoint
CREATE TABLE "product_specifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"name" text NOT NULL,
	"value" text NOT NULL,
	"unit" text,
	"sort_order" integer NOT NULL,
	CONSTRAINT "specification_text" CHECK (btrim("product_specifications"."name") <> '' and btrim("product_specifications"."value") <> '')
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "minimum_stock" numeric;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "reference_sale_price" numeric;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "sale_currency_id" uuid;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "sale_price_includes_tax" boolean;--> statement-breakpoint
ALTER TABLE "product_files" ADD CONSTRAINT "product_files_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_files" ADD CONSTRAINT "product_files_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_files" ADD CONSTRAINT "product_files_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_specifications" ADD CONSTRAINT "product_specifications_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_specifications" ADD CONSTRAINT "product_specifications_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_specifications" ADD CONSTRAINT "product_specifications_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "files_product" ON "product_files" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "files_primary" ON "product_files" USING btree ("product_id") WHERE "product_files"."is_primary";--> statement-breakpoint
CREATE INDEX "specifications_order" ON "product_specifications" USING btree ("product_id","sort_order","id");--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_sale_currency_id_currencies_id_fk" FOREIGN KEY ("sale_currency_id") REFERENCES "public"."currencies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "products_currency" ON "products" USING btree ("sale_currency_id");--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "product_price_complete" CHECK (num_nonnulls("products"."reference_sale_price", "products"."sale_currency_id", "products"."sale_price_includes_tax") in (0, 3));--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "product_price_valid" CHECK ("products"."reference_sale_price" >= 0 and "products"."reference_sale_price" < 'Infinity'::numeric);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "product_minimum_valid" CHECK ("products"."minimum_stock" >= 0 and "products"."minimum_stock" < 'Infinity'::numeric);