CREATE TABLE IF NOT EXISTS "banners" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"image_url" text DEFAULT '' NOT NULL,
	"link_url" text DEFAULT '' NOT NULL,
	"placement" text DEFAULT 'home-body' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"scaling" text DEFAULT 'cover' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "car_brands" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"logo" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "car_models" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"brand_id" bigint NOT NULL,
	"name" text NOT NULL,
	"image" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "car_variants" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"model_id" bigint NOT NULL,
	"version" text NOT NULL,
	"year_range" text DEFAULT '' NOT NULL,
	"fuel_type" text DEFAULT '' NOT NULL,
	"tag" text DEFAULT '' NOT NULL,
	"front_tyres_spec" text DEFAULT '' NOT NULL,
	"front_tyres_width" text DEFAULT '' NOT NULL,
	"front_tyres_profile" text DEFAULT '' NOT NULL,
	"front_tyres_radius" text DEFAULT '' NOT NULL,
	"rear_tyres_spec" text DEFAULT '' NOT NULL,
	"rear_tyres_width" text DEFAULT '' NOT NULL,
	"rear_tyres_profile" text DEFAULT '' NOT NULL,
	"rear_tyres_radius" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "reels" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"video_url" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "services" (
	"id" text PRIMARY KEY NOT NULL,
	"segment" text DEFAULT '' NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"tagline" text DEFAULT '' NOT NULL,
	"estimated_time" text DEFAULT '' NOT NULL,
	"promo_text" text DEFAULT '' NOT NULL,
	"price" text,
	"mrp" jsonb,
	"size_pricing" jsonb,
	"image_urls" text[] DEFAULT '{}'::text[] NOT NULL,
	"gallery_urls" text[] DEFAULT '{}'::text[] NOT NULL,
	"features" text[] DEFAULT '{}'::text[] NOT NULL,
	"included_features" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"specifications" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"addons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"comparison_table" jsonb,
	"faqs" jsonb,
	"tyre_brand" text,
	"tyre_model" text,
	"tyre_width" text,
	"tyre_profile" text,
	"tyre_radius" text,
	"tyre_load_index" text,
	"tyre_speed_rating" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "testimonials" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"customer_name" text DEFAULT '' NOT NULL,
	"media_url" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "car_models" ADD CONSTRAINT "car_models_brand_id_car_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."car_brands"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "car_variants" ADD CONSTRAINT "car_variants_model_id_car_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."car_models"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_car_brands_name" ON "car_brands" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_car_models_brand_name" ON "car_models" USING btree ("brand_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_car_variants_model_version" ON "car_variants" USING btree ("model_id","version");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_services_segment" ON "services" USING btree ("segment");