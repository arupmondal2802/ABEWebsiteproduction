CREATE TABLE IF NOT EXISTS "addon_availability" (
	"id" text PRIMARY KEY NOT NULL,
	"hub_ids" text[] DEFAULT '{}'::text[] NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "coupons" (
	"code" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"value" numeric(10, 2) DEFAULT '0' NOT NULL,
	"min_order" numeric(10, 2) DEFAULT '0' NOT NULL,
	"max_discount" numeric(10, 2),
	"expiry_date" date,
	"is_active" boolean DEFAULT true NOT NULL,
	"hub_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "coupons_type_check" CHECK ("coupons"."type" IN ('percentage', 'flat'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "enquiries" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"mobile" text NOT NULL,
	"car" text,
	"address" text,
	"service" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hubs" (
	"hub_id" text PRIMARY KEY NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"lat" double precision DEFAULT 0 NOT NULL,
	"lon" double precision DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"radius_km_car_wash" double precision DEFAULT 0 NOT NULL,
	"radius_km_car_care" double precision DEFAULT 0 NOT NULL,
	"radius_km_tyre_replacement" double precision DEFAULT 0 NOT NULL,
	"time_slots" text[] DEFAULT '{}'::text[] NOT NULL,
	"capacity_per_slot" integer DEFAULT 0 NOT NULL,
	"min_booking_window_hours" double precision DEFAULT 0 NOT NULL,
	"free_radius_km_car_wash" double precision DEFAULT 0 NOT NULL,
	"free_radius_km_car_care" double precision DEFAULT 0 NOT NULL,
	"free_radius_km_tyre_replacement" double precision DEFAULT 0 NOT NULL,
	"charge_per_km" double precision DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "orders" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"user_mobile" varchar(10) NOT NULL,
	"user_name" text DEFAULT '' NOT NULL,
	"order_date" timestamp with time zone DEFAULT now() NOT NULL,
	"total_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"payment_method" text DEFAULT '' NOT NULL,
	"razorpay_payment_id" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'Placed' NOT NULL,
	"shipping_address" text DEFAULT '' NOT NULL,
	"service_types" text DEFAULT '' NOT NULL,
	"item_name" text DEFAULT '' NOT NULL,
	"item_thumbnail_src" text DEFAULT '' NOT NULL,
	"item_quantity" integer DEFAULT 1 NOT NULL,
	"booking_date" date,
	"booking_time" text,
	"item_price" numeric(10, 2) DEFAULT '0' NOT NULL,
	"item_addons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"car_at_order_brand" text DEFAULT '' NOT NULL,
	"car_at_order_model" text DEFAULT '' NOT NULL,
	"car_at_order_version" text DEFAULT '' NOT NULL,
	"car_at_order_tag" text DEFAULT '' NOT NULL,
	"car_at_order_reg_no" text DEFAULT '' NOT NULL,
	"car_at_order_colour" text DEFAULT '' NOT NULL,
	"hub_id" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "reviews" (
	"review_id" text PRIMARY KEY NOT NULL,
	"service_id" text NOT NULL,
	"user_mobile" varchar(10) NOT NULL,
	"user_name" text DEFAULT '' NOT NULL,
	"rating" smallint DEFAULT 0 NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "slot_blocks" (
	"block_id" text PRIMARY KEY NOT NULL,
	"hub_id" text NOT NULL,
	"type" text NOT NULL,
	"date" date,
	"days_of_week" smallint[] DEFAULT '{}'::smallint[] NOT NULL,
	"time" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	CONSTRAINT "slot_blocks_type_check" CHECK ("slot_blocks"."type" IN ('date', 'recurring'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_addresses" (
	"user_mobile" varchar(10) NOT NULL,
	"address_id" text NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"street" text DEFAULT '' NOT NULL,
	"city" text DEFAULT '' NOT NULL,
	"pincode" text DEFAULT '' NOT NULL,
	"lat" double precision,
	"lon" double precision,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "user_addresses_user_mobile_address_id_pk" PRIMARY KEY("user_mobile","address_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "users" (
	"mobile" varchar(10) PRIMARY KEY NOT NULL,
	"first_name" text DEFAULT '' NOT NULL,
	"last_name" text DEFAULT '' NOT NULL,
	"car_number" text DEFAULT '' NOT NULL,
	"car_brand" text DEFAULT '' NOT NULL,
	"car_model" text DEFAULT '' NOT NULL,
	"car_version" text DEFAULT '' NOT NULL,
	"car_tag" text DEFAULT '' NOT NULL,
	"car_fuel_type" text DEFAULT '' NOT NULL,
	"car_year_range" text DEFAULT '' NOT NULL,
	"car_front_tyres_spec" text DEFAULT '' NOT NULL,
	"car_front_tyres_width" text DEFAULT '' NOT NULL,
	"car_front_tyres_profile" text DEFAULT '' NOT NULL,
	"car_front_tyres_radius" text DEFAULT '' NOT NULL,
	"car_rear_tyres_spec" text DEFAULT '' NOT NULL,
	"car_rear_tyres_width" text DEFAULT '' NOT NULL,
	"car_rear_tyres_profile" text DEFAULT '' NOT NULL,
	"car_rear_tyres_radius" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "orders" ADD CONSTRAINT "orders_user_mobile_users_mobile_fk" FOREIGN KEY ("user_mobile") REFERENCES "public"."users"("mobile") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "orders" ADD CONSTRAINT "orders_hub_id_hubs_hub_id_fk" FOREIGN KEY ("hub_id") REFERENCES "public"."hubs"("hub_id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_mobile_users_mobile_fk" FOREIGN KEY ("user_mobile") REFERENCES "public"."users"("mobile") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "slot_blocks" ADD CONSTRAINT "slot_blocks_hub_id_hubs_hub_id_fk" FOREIGN KEY ("hub_id") REFERENCES "public"."hubs"("hub_id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "user_addresses" ADD CONSTRAINT "user_addresses_user_mobile_users_mobile_fk" FOREIGN KEY ("user_mobile") REFERENCES "public"."users"("mobile") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_order_id" ON "orders" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_user_mobile" ON "orders" USING btree ("user_mobile");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_hub_slot" ON "orders" USING btree ("hub_id","booking_date","booking_time") WHERE "orders"."status" <> 'cancelled';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_reviews_user_service" ON "reviews" USING btree ("user_mobile","service_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_reviews_service_id" ON "reviews" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_slot_blocks_hub_id" ON "slot_blocks" USING btree ("hub_id");