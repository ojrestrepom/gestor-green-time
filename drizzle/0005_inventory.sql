CREATE TABLE "inventory_balances" (
	"product_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"quantity" numeric NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "inventory_balances_product_id_location_id_pk" PRIMARY KEY("product_id","location_id"),
	CONSTRAINT "inv_balance" CHECK ("inventory_balances"."quantity" >= 0 and min_scale("inventory_balances"."quantity") <= 6 and abs("inventory_balances"."quantity") < 1e30 and "inventory_balances"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"type" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"location_id" uuid NOT NULL,
	"destination_id" uuid,
	"corrects_id" uuid,
	"reason" text,
	"notes" text,
	"counted_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"confirmed_at" timestamp with time zone,
	"confirmed_by" uuid,
	CONSTRAINT "inventory_documents_code_unique" UNIQUE("code"),
	CONSTRAINT "inv_document_type" CHECK ("inventory_documents"."type" in ('INITIAL','ADJUSTMENT_IN','ADJUSTMENT_OUT','TRANSFER')
    and ("inventory_documents"."type" = 'TRANSFER') = ("inventory_documents"."destination_id" is not null)
    and "inventory_documents"."location_id" is distinct from "inventory_documents"."destination_id" and "inventory_documents"."id" is distinct from "inventory_documents"."corrects_id"),
	CONSTRAINT "inv_confirmation" CHECK ("inventory_documents"."version" > 0 and (
    ("inventory_documents"."status" = 'DRAFT' and "inventory_documents"."confirmed_at" is null and "inventory_documents"."confirmed_by" is null) or
    ("inventory_documents"."status" = 'CONFIRMED' and "inventory_documents"."confirmed_at" is not null and "inventory_documents"."confirmed_by" is not null
      and ("inventory_documents"."type" <> 'INITIAL' or "inventory_documents"."counted_on" is not null)
      and (("inventory_documents"."type" in ('INITIAL','TRANSFER') and "inventory_documents"."corrects_id" is null) or nullif(trim("inventory_documents"."reason"),'') is not null))))
);
--> statement-breakpoint
CREATE TABLE "inventory_entry_costs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"line_id" uuid NOT NULL,
	"line_unit_id" uuid,
	"currency_id" uuid NOT NULL,
	"unit_cost" numeric,
	"quality" text NOT NULL,
	"reason" text,
	"source" text,
	CONSTRAINT "inv_entry_scope" UNIQUE NULLS NOT DISTINCT("line_id","line_unit_id"),
	CONSTRAINT "inv_entry_cost" CHECK (
  (("inventory_entry_costs"."quality" = 'PENDING' and "inventory_entry_costs"."unit_cost" is null) or
   ("inventory_entry_costs"."quality" in ('ESTIMATED','DOCUMENTED') and "inventory_entry_costs"."unit_cost" is not null and "inventory_entry_costs"."unit_cost" >= 0)) and min_scale("inventory_entry_costs"."unit_cost") <= 6 and abs("inventory_entry_costs"."unit_cost") < 1e18
    and ("inventory_entry_costs"."unit_cost" <> 0 or nullif(trim("inventory_entry_costs"."reason"),'') is not null))
);
--> statement-breakpoint
CREATE TABLE "inventory_initializations" (
	"line_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	CONSTRAINT "inventory_initializations_product_id_location_id_pk" PRIMARY KEY("product_id","location_id"),
	CONSTRAINT "inv_initial_line" UNIQUE("line_id")
);
--> statement-breakpoint
CREATE TABLE "inventory_line_units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"line_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"unit_id" uuid,
	"serial_number" text,
	CONSTRAINT "inv_line_unit_id" UNIQUE("id","line_id"),
	CONSTRAINT "inv_line_unit_once" UNIQUE("line_id","unit_id"),
	CONSTRAINT "inv_line_identity" CHECK (num_nonnulls("inventory_line_units"."unit_id","inventory_line_units"."serial_number") = 1 and trim("inventory_line_units"."serial_number") <> '')
);
--> statement-breakpoint
CREATE TABLE "inventory_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"quantity" numeric NOT NULL,
	"counted" numeric,
	"reviewed_balance" numeric,
	"reviewed_version" integer,
	"notes" text,
	CONSTRAINT "inv_line_product" UNIQUE("id","product_id"),
	CONSTRAINT "inv_line_quantity" CHECK (min_scale("inventory_lines"."quantity") <= 6 and abs("inventory_lines"."quantity") < 1e18 and "inventory_lines"."quantity" >= 0),
	CONSTRAINT "inv_count_review" CHECK (num_nonnulls("inventory_lines"."counted","inventory_lines"."reviewed_balance","inventory_lines"."reviewed_version") in (0,3)
    and "inventory_lines"."counted" >= 0 and min_scale("inventory_lines"."counted") <= 6 and abs("inventory_lines"."counted") < 1e30 and "inventory_lines"."reviewed_balance" >= 0 and min_scale("inventory_lines"."reviewed_balance") <= 6 and abs("inventory_lines"."reviewed_balance") < 1e30
    and "inventory_lines"."reviewed_version" >= 0 and abs("inventory_lines"."counted"-"inventory_lines"."reviewed_balance") = "inventory_lines"."quantity")
);
--> statement-breakpoint
CREATE TABLE "inventory_movement_costs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"movement_id" uuid NOT NULL,
	"unit_id" uuid,
	"currency_id" uuid NOT NULL,
	"amount" numeric,
	"quality" text NOT NULL,
	CONSTRAINT "inv_movement_scope" UNIQUE NULLS NOT DISTINCT("movement_id","unit_id"),
	CONSTRAINT "inv_movement_cost" CHECK (
  (("inventory_movement_costs"."quality" = 'PENDING' and "inventory_movement_costs"."amount" is null) or
   ("inventory_movement_costs"."quality" in ('ESTIMATED','DOCUMENTED') and "inventory_movement_costs"."amount" is not null and "inventory_movement_costs"."amount" >= 0)) and min_scale("inventory_movement_costs"."amount") <= 12 and abs("inventory_movement_costs"."amount") < 1e48)
);
--> statement-breakpoint
CREATE TABLE "inventory_movement_units" (
	"movement_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	CONSTRAINT "inventory_movement_units_movement_id_unit_id_pk" PRIMARY KEY("movement_id","unit_id")
);
--> statement-breakpoint
CREATE TABLE "inventory_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"line_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"quantity" numeric NOT NULL,
	"balance_after" numeric NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "inv_movement_product" UNIQUE("id","product_id"),
	CONSTRAINT "inv_movement_leg" UNIQUE("line_id","location_id"),
	CONSTRAINT "inv_local_order" UNIQUE("product_id","location_id","version"),
	CONSTRAINT "inv_movement_amount" CHECK ("inventory_movements"."quantity" <> 0 and min_scale("inventory_movements"."quantity") <= 6 and abs("inventory_movements"."quantity") < 1e18 and "inventory_movements"."version" > 0
    and "inventory_movements"."balance_after" >= 0 and min_scale("inventory_movements"."balance_after") <= 6 and abs("inventory_movements"."balance_after") < 1e30)
);
--> statement-breakpoint
CREATE TABLE "inventory_serial_numbers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"serial_number" text NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason" text,
	CONSTRAINT "inv_serial_text" CHECK (trim("inventory_serial_numbers"."serial_number") = "inventory_serial_numbers"."serial_number" and "inventory_serial_numbers"."serial_number" <> '')
);
--> statement-breakpoint
CREATE TABLE "inventory_units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"location_id" uuid,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "inv_unit_product" UNIQUE("id","product_id"),
	CONSTRAINT "inv_unit_status" CHECK ("inventory_units"."version" > 0 and "inventory_units"."status" in ('IN_STOCK','OUT_OF_STOCK')
    and ("inventory_units"."status" = 'IN_STOCK') = ("inventory_units"."location_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "inventory_valuation_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"valuation_id" uuid NOT NULL,
	"entry_cost_id" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"reason" text NOT NULL,
	"type" text NOT NULL,
	"quantity" numeric NOT NULL,
	"previous_amount" numeric,
	"amount" numeric NOT NULL,
	"previous_quality" text NOT NULL,
	"quality" text NOT NULL,
	CONSTRAINT "inv_event_version" UNIQUE("valuation_id","version"),
	CONSTRAINT "inv_event_change" CHECK ("inventory_valuation_events"."version" > 0 and trim("inventory_valuation_events"."reason") <> ''
    and "inventory_valuation_events"."type" in ('COMPLETE','CORRECT','RECONCILE') and "inventory_valuation_events"."quantity" > 0 and min_scale("inventory_valuation_events"."quantity") <= 6 and abs("inventory_valuation_events"."quantity") < 1e30
    and 
  (("inventory_valuation_events"."previous_quality" = 'PENDING' and "inventory_valuation_events"."previous_amount" is null) or
   ("inventory_valuation_events"."previous_quality" in ('ESTIMATED','DOCUMENTED') and "inventory_valuation_events"."previous_amount" is not null and "inventory_valuation_events"."previous_amount" >= 0)) and min_scale("inventory_valuation_events"."previous_amount") <= 12 and abs("inventory_valuation_events"."previous_amount") < 1e48
    and 
  (("inventory_valuation_events"."quality" = 'PENDING' and "inventory_valuation_events"."amount" is null) or
   ("inventory_valuation_events"."quality" in ('ESTIMATED','DOCUMENTED') and "inventory_valuation_events"."amount" is not null and "inventory_valuation_events"."amount" >= 0)) and min_scale("inventory_valuation_events"."amount") <= 12 and abs("inventory_valuation_events"."amount") < 1e48)
);
--> statement-breakpoint
CREATE TABLE "inventory_valuations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"unit_id" uuid,
	"currency_id" uuid NOT NULL,
	"quantity" numeric NOT NULL,
	"known_amount" numeric NOT NULL,
	"pending_quantity" numeric NOT NULL,
	"quality" text NOT NULL,
	"needs_reconciliation" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "inv_valuation_scope" UNIQUE NULLS NOT DISTINCT("product_id","unit_id"),
	CONSTRAINT "inv_valuation_totals" CHECK ("inventory_valuations"."version" > 0 and min_scale("inventory_valuations"."quantity") <= 6 and abs("inventory_valuations"."quantity") < 1e30 and min_scale("inventory_valuations"."pending_quantity") <= 6 and abs("inventory_valuations"."pending_quantity") < 1e30
    and "inventory_valuations"."pending_quantity" between 0 and "inventory_valuations"."quantity" and "inventory_valuations"."known_amount" >= 0
    and min_scale("inventory_valuations"."known_amount") <= 12 and abs("inventory_valuations"."known_amount") < 1e48 and ("inventory_valuations"."unit_id" is null or "inventory_valuations"."quantity" in (0,1))
    and ("inventory_valuations"."quantity" > 0 or "inventory_valuations"."known_amount" = 0)),
	CONSTRAINT "inv_valuation_state" CHECK ("inventory_valuations"."quality" in ('PENDING','DOCUMENTED','ESTIMATED')
    and ("inventory_valuations"."quality" = 'PENDING') = ("inventory_valuations"."pending_quantity" > 0 or "inventory_valuations"."needs_reconciliation" or "inventory_valuations"."quantity" = 0)
    and (not "inventory_valuations"."needs_reconciliation" or ("inventory_valuations"."unit_id" is null and "inventory_valuations"."quantity" > 0)))
);
--> statement-breakpoint
ALTER TABLE "warehouse_locations" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "inventory_balances" ADD CONSTRAINT "inventory_balances_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_balances" ADD CONSTRAINT "inventory_balances_location_id_warehouse_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."warehouse_locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_documents" ADD CONSTRAINT "inventory_documents_location_id_warehouse_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."warehouse_locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_documents" ADD CONSTRAINT "inventory_documents_destination_id_warehouse_locations_id_fk" FOREIGN KEY ("destination_id") REFERENCES "public"."warehouse_locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_documents" ADD CONSTRAINT "inventory_documents_corrects_id_inventory_documents_id_fk" FOREIGN KEY ("corrects_id") REFERENCES "public"."inventory_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_documents" ADD CONSTRAINT "inventory_documents_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_documents" ADD CONSTRAINT "inventory_documents_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_entry_costs" ADD CONSTRAINT "inventory_entry_costs_line_id_inventory_lines_id_fk" FOREIGN KEY ("line_id") REFERENCES "public"."inventory_lines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_entry_costs" ADD CONSTRAINT "inventory_entry_costs_currency_id_currencies_id_fk" FOREIGN KEY ("currency_id") REFERENCES "public"."currencies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_entry_costs" ADD CONSTRAINT "inv_cost_line_unit" FOREIGN KEY ("line_unit_id","line_id") REFERENCES "public"."inventory_line_units"("id","line_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_initializations" ADD CONSTRAINT "inventory_initializations_location_id_warehouse_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."warehouse_locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_initializations" ADD CONSTRAINT "inv_initial_product" FOREIGN KEY ("line_id","product_id") REFERENCES "public"."inventory_lines"("id","product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_line_units" ADD CONSTRAINT "inv_line_unit_line" FOREIGN KEY ("line_id","product_id") REFERENCES "public"."inventory_lines"("id","product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_line_units" ADD CONSTRAINT "inv_line_unit_owner" FOREIGN KEY ("unit_id","product_id") REFERENCES "public"."inventory_units"("id","product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_lines" ADD CONSTRAINT "inventory_lines_document_id_inventory_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."inventory_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_lines" ADD CONSTRAINT "inventory_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_lines" ADD CONSTRAINT "inventory_lines_unit_id_units_of_measure_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units_of_measure"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement_costs" ADD CONSTRAINT "inventory_movement_costs_movement_id_inventory_movements_id_fk" FOREIGN KEY ("movement_id") REFERENCES "public"."inventory_movements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement_costs" ADD CONSTRAINT "inventory_movement_costs_currency_id_currencies_id_fk" FOREIGN KEY ("currency_id") REFERENCES "public"."currencies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement_costs" ADD CONSTRAINT "inv_cost_moved_unit" FOREIGN KEY ("movement_id","unit_id") REFERENCES "public"."inventory_movement_units"("movement_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement_units" ADD CONSTRAINT "inv_moved_unit" FOREIGN KEY ("unit_id","product_id") REFERENCES "public"."inventory_units"("id","product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement_units" ADD CONSTRAINT "inv_moved_product" FOREIGN KEY ("movement_id","product_id") REFERENCES "public"."inventory_movements"("id","product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_location_id_warehouse_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."warehouse_locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inv_movement_line" FOREIGN KEY ("line_id","product_id") REFERENCES "public"."inventory_lines"("id","product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_serial_numbers" ADD CONSTRAINT "inventory_serial_numbers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_serial_numbers" ADD CONSTRAINT "inv_serial_unit" FOREIGN KEY ("unit_id","product_id") REFERENCES "public"."inventory_units"("id","product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_units" ADD CONSTRAINT "inventory_units_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_units" ADD CONSTRAINT "inventory_units_location_id_warehouse_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."warehouse_locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_valuation_events" ADD CONSTRAINT "inventory_valuation_events_valuation_id_inventory_valuations_id_fk" FOREIGN KEY ("valuation_id") REFERENCES "public"."inventory_valuations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_valuation_events" ADD CONSTRAINT "inventory_valuation_events_entry_cost_id_inventory_entry_costs_id_fk" FOREIGN KEY ("entry_cost_id") REFERENCES "public"."inventory_entry_costs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_valuation_events" ADD CONSTRAINT "inventory_valuation_events_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_valuations" ADD CONSTRAINT "inventory_valuations_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_valuations" ADD CONSTRAINT "inventory_valuations_currency_id_currencies_id_fk" FOREIGN KEY ("currency_id") REFERENCES "public"."currencies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_valuations" ADD CONSTRAINT "inv_valuation_unit" FOREIGN KEY ("unit_id","product_id") REFERENCES "public"."inventory_units"("id","product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "inv_stock_location" ON "inventory_balances" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "inv_documents_list" ON "inventory_documents" USING btree ("type","status","created_at");--> statement-breakpoint
CREATE INDEX "inv_initial_location" ON "inventory_initializations" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "inv_lines_doc" ON "inventory_lines" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "inv_unit_history" ON "inventory_movement_units" USING btree ("unit_id");--> statement-breakpoint
CREATE INDEX "inv_movements_location" ON "inventory_movements" USING btree ("location_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inv_reserved_serial" ON "inventory_serial_numbers" USING btree ("product_id",upper("serial_number"));--> statement-breakpoint
CREATE UNIQUE INDEX "inv_current_serial" ON "inventory_serial_numbers" USING btree ("unit_id") WHERE "inventory_serial_numbers"."is_current";--> statement-breakpoint
CREATE INDEX "inv_units_stock" ON "inventory_units" USING btree ("product_id","location_id");--> statement-breakpoint
CREATE SEQUENCE inventory_ini_seq AS bigint NO CYCLE;--> statement-breakpoint
CREATE SEQUENCE inventory_aju_seq AS bigint NO CYCLE;--> statement-breakpoint
CREATE SEQUENCE inventory_tra_seq AS bigint NO CYCLE;--> statement-breakpoint

CREATE FUNCTION inventory_document_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE prefix text; number text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'DRAFT' THEN RAISE EXCEPTION 'draft required' USING ERRCODE = '23514'; END IF;
    prefix := CASE NEW.type WHEN 'INITIAL' THEN 'INI' WHEN 'TRANSFER' THEN 'TRA' ELSE 'AJU' END;
    number := nextval(('inventory_' || lower(prefix) || '_seq')::regclass)::text;
    NEW.code := prefix || '-' || lpad(number, greatest(5,length(number)), '0');
    RETURN NEW;
  END IF;
  IF OLD.status = 'CONFIRMED' OR (TG_OP = 'UPDATE' AND
    (OLD.code,OLD.type,OLD.id) IS DISTINCT FROM (NEW.code,NEW.type,NEW.id)) THEN
    RAISE EXCEPTION 'immutable inventory document' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER inv_document BEFORE INSERT OR UPDATE OR DELETE ON inventory_documents
  FOR EACH ROW EXECUTE FUNCTION inventory_document_guard();--> statement-breakpoint

CREATE FUNCTION inventory_detail_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE parent uuid; line uuid; draft boolean;
BEGIN
  IF TG_TABLE_NAME = 'inventory_lines' THEN
    IF TG_OP = 'UPDATE' AND OLD.document_id <> NEW.document_id THEN
      RAISE EXCEPTION 'immutable parent' USING ERRCODE = '23514';
    END IF;
    parent := CASE WHEN TG_OP = 'DELETE' THEN OLD.document_id ELSE NEW.document_id END;
  ELSE
    IF TG_OP = 'UPDATE' AND OLD.line_id <> NEW.line_id THEN
      RAISE EXCEPTION 'immutable line' USING ERRCODE = '23514';
    END IF;
    line := CASE WHEN TG_OP = 'DELETE' THEN OLD.line_id ELSE NEW.line_id END;
    SELECT document_id INTO parent FROM inventory_lines WHERE id = line;
  END IF;
  SELECT status = 'DRAFT' INTO draft FROM inventory_documents WHERE id = parent FOR UPDATE;
  IF draft IS NOT TRUE THEN RAISE EXCEPTION 'immutable inventory detail' USING ERRCODE = '23514'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF TG_TABLE_NAME = 'inventory_lines' THEN
    IF NOT EXISTS (SELECT FROM products p JOIN units_of_measure u ON p.base_unit_id = u.id
      WHERE p.id = NEW.product_id AND u.id = NEW.unit_id AND p.tracks_inventory
        AND ((u.allows_fractions AND NOT p.requires_serial_number) OR
          (NEW.quantity = trunc(NEW.quantity) AND (NEW.counted IS NULL OR NEW.counted = trunc(NEW.counted))))) THEN
      RAISE EXCEPTION 'invalid inventory quantity or unit' USING ERRCODE = '23514';
    END IF;
    IF NEW.quantity = 0 AND NOT EXISTS (SELECT FROM inventory_documents WHERE id = parent AND type = 'INITIAL') THEN
      RAISE EXCEPTION 'zero outside initial' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER inv_lines BEFORE INSERT OR UPDATE OR DELETE ON inventory_lines
  FOR EACH ROW EXECUTE FUNCTION inventory_detail_guard();--> statement-breakpoint
CREATE TRIGGER inv_line_units BEFORE INSERT OR UPDATE OR DELETE ON inventory_line_units
  FOR EACH ROW EXECUTE FUNCTION inventory_detail_guard();--> statement-breakpoint
CREATE TRIGGER inv_entry_costs BEFORE INSERT OR UPDATE OR DELETE ON inventory_entry_costs
  FOR EACH ROW EXECUTE FUNCTION inventory_detail_guard();--> statement-breakpoint

CREATE FUNCTION inventory_history_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE doc inventory_documents%ROWTYPE; qty numeric;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'immutable history' USING ERRCODE = '23514'; END IF;
  SELECT d.* INTO doc FROM inventory_documents d JOIN inventory_lines l ON l.document_id = d.id
    WHERE l.id = NEW.line_id FOR UPDATE OF d;
  PERFORM 1 FROM products WHERE id = NEW.product_id FOR UPDATE;
  IF doc.status IS DISTINCT FROM 'DRAFT' THEN RAISE EXCEPTION 'invalid document' USING ERRCODE = '23514'; END IF;
  IF TG_TABLE_NAME = 'inventory_initializations' THEN
    IF doc.type <> 'INITIAL' OR NEW.location_id <> doc.location_id OR EXISTS
      (SELECT FROM inventory_movements WHERE product_id = NEW.product_id AND location_id = NEW.location_id) THEN
      RAISE EXCEPTION 'invalid initialization' USING ERRCODE = '23514';
    END IF;
  ELSE
    SELECT quantity INTO qty FROM inventory_lines WHERE id = NEW.line_id;
    IF NEW.location_id = doc.location_id THEN
      IF doc.type IN ('TRANSFER','ADJUSTMENT_OUT') THEN qty := -qty; END IF;
    ELSIF NEW.location_id IS DISTINCT FROM doc.destination_id THEN
      RAISE EXCEPTION 'invalid location' USING ERRCODE = '23514';
    END IF;
    IF NEW.quantity <> qty OR (doc.type = 'INITIAL' AND NOT EXISTS
      (SELECT FROM inventory_initializations WHERE line_id = NEW.line_id)) THEN
      RAISE EXCEPTION 'invalid movement' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER inv_initializations BEFORE INSERT OR UPDATE OR DELETE ON inventory_initializations
  FOR EACH ROW EXECUTE FUNCTION inventory_history_guard();--> statement-breakpoint
CREATE TRIGGER inv_movements BEFORE INSERT OR UPDATE OR DELETE ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION inventory_history_guard();--> statement-breakpoint

CREATE FUNCTION inventory_master_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE blocked boolean := false; stock boolean := false;
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'products' THEN
      IF (NEW.base_unit_id,NEW.tracks_inventory,NEW.requires_serial_number) IS DISTINCT FROM
         (OLD.base_unit_id,OLD.tracks_inventory,OLD.requires_serial_number) THEN
        blocked := EXISTS (SELECT FROM inventory_initializations WHERE product_id = OLD.id)
          OR EXISTS (SELECT FROM inventory_movements WHERE product_id = OLD.id)
          OR EXISTS (SELECT FROM inventory_balances WHERE product_id = OLD.id AND quantity > 0);
      END IF;
      stock := OLD.is_active AND NOT NEW.is_active AND EXISTS
        (SELECT FROM inventory_balances WHERE product_id = OLD.id AND quantity > 0);
    WHEN 'units_of_measure' THEN
      blocked := OLD.allows_fractions <> NEW.allows_fractions AND EXISTS
        (SELECT FROM products p WHERE p.base_unit_id = OLD.id AND
          (EXISTS (SELECT FROM inventory_initializations WHERE product_id = p.id)
           OR EXISTS (SELECT FROM inventory_movements WHERE product_id = p.id)));
    WHEN 'currencies' THEN
      blocked := (OLD.is_base <> NEW.is_base OR (OLD.is_base AND OLD.code <> NEW.code)) AND
        (EXISTS (SELECT FROM inventory_initializations) OR EXISTS (SELECT FROM inventory_movements));
    WHEN 'warehouses' THEN
      blocked := OLD.kind <> NEW.kind AND EXISTS
        (SELECT FROM warehouse_locations l WHERE l.warehouse_id = OLD.id AND
          (EXISTS (SELECT FROM inventory_initializations WHERE location_id = l.id)
           OR EXISTS (SELECT FROM inventory_movements WHERE location_id = l.id)));
      stock := OLD.is_active AND NOT NEW.is_active AND EXISTS
        (SELECT FROM inventory_balances b JOIN warehouse_locations l ON l.id = b.location_id
          WHERE l.warehouse_id = OLD.id AND b.quantity > 0);
    WHEN 'warehouse_locations' THEN
      blocked := OLD.warehouse_id <> NEW.warehouse_id AND
        (EXISTS (SELECT FROM inventory_initializations WHERE location_id = OLD.id)
         OR EXISTS (SELECT FROM inventory_movements WHERE location_id = OLD.id));
      stock := OLD.is_active AND NOT NEW.is_active AND EXISTS
        (SELECT FROM inventory_balances WHERE location_id = OLD.id AND quantity > 0);
  END CASE;
  IF stock THEN RAISE EXCEPTION 'stock' USING ERRCODE = '23514', CONSTRAINT = 'inv_stock_guard'; END IF;
  IF blocked THEN RAISE EXCEPTION 'history' USING ERRCODE = '23514', CONSTRAINT = 'inv_history_guard'; END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER inv_master_products BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION inventory_master_guard();--> statement-breakpoint
CREATE TRIGGER inv_master_units_of_measure BEFORE UPDATE ON units_of_measure
  FOR EACH ROW EXECUTE FUNCTION inventory_master_guard();--> statement-breakpoint
CREATE TRIGGER inv_master_currencies BEFORE UPDATE ON currencies
  FOR EACH ROW EXECUTE FUNCTION inventory_master_guard();--> statement-breakpoint
CREATE TRIGGER inv_master_warehouses BEFORE UPDATE ON warehouses
  FOR EACH ROW EXECUTE FUNCTION inventory_master_guard();--> statement-breakpoint
CREATE TRIGGER inv_master_warehouse_locations BEFORE UPDATE ON warehouse_locations
  FOR EACH ROW EXECUTE FUNCTION inventory_master_guard();--> statement-breakpoint

CREATE FUNCTION inventory_serial_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_TABLE_NAME = 'inventory_serial_numbers' THEN
    IF NOT OLD.is_current OR NEW.is_current OR
       (to_jsonb(NEW) - 'is_current') <> (to_jsonb(OLD) - 'is_current') THEN
      RAISE EXCEPTION 'immutable serial' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT FROM products WHERE id = NEW.product_id AND requires_serial_number) THEN
      RAISE EXCEPTION 'serialization required' USING ERRCODE = '23514';
    END IF;
  ELSIF (OLD.id,OLD.product_id) <> (NEW.id,NEW.product_id) THEN
    RAISE EXCEPTION 'immutable unit' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER inv_serial BEFORE UPDATE ON inventory_serial_numbers
  FOR EACH ROW EXECUTE FUNCTION inventory_serial_guard();--> statement-breakpoint
CREATE TRIGGER inv_unit BEFORE INSERT OR UPDATE ON inventory_units
  FOR EACH ROW EXECUTE FUNCTION inventory_serial_guard();