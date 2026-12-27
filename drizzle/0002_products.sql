CREATE SEQUENCE "product_code_seq" AS bigint START WITH 1;
--> statement-breakpoint
CREATE TABLE "product_codes" (
	"code" text PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	CONSTRAINT "product_code_owner" UNIQUE("product_id","code"),
	CONSTRAINT "product_code_format" CHECK ("product_codes"."code" collate "C" ~ '^[A-Z0-9._-]{1,50}$')
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"current_code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"category_id" uuid NOT NULL,
	"base_unit_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_purchasable" boolean DEFAULT false NOT NULL,
	"is_manufacturable" boolean DEFAULT false NOT NULL,
	"is_sellable" boolean DEFAULT false NOT NULL,
	"tracks_inventory" boolean DEFAULT true NOT NULL,
	"requires_serial_number" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	CONSTRAINT "product_name" CHECK (char_length(btrim("products"."name")) between 1 and 200),
	CONSTRAINT "product_description" CHECK (char_length("products"."description") <= 2000),
	CONSTRAINT "product_serial" CHECK (not "products"."requires_serial_number" or "products"."tracks_inventory")
);
--> statement-breakpoint
ALTER TABLE "product_codes" ADD CONSTRAINT "product_codes_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_codes" ADD CONSTRAINT "product_codes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_product_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."product_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_base_unit_id_units_of_measure_id_fk" FOREIGN KEY ("base_unit_id") REFERENCES "public"."units_of_measure"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "product_current_code" FOREIGN KEY ("id","current_code") REFERENCES "public"."product_codes"("product_id","code") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
CREATE INDEX "products_category_name" ON "products" USING btree ("category_id","name","id");--> statement-breakpoint
CREATE INDEX "products_name" ON "products" USING btree ("name","id");--> statement-breakpoint
CREATE INDEX "products_unit" ON "products" USING btree ("base_unit_id");