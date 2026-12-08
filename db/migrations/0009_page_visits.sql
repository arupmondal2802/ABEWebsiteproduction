CREATE TABLE IF NOT EXISTS "page_visits" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"visited_at" timestamp with time zone DEFAULT now() NOT NULL,
	"visitor_id" varchar(64) NOT NULL,
	"session_id" varchar(64) NOT NULL,
	"path" text NOT NULL,
	"page_name" text DEFAULT '' NOT NULL,
	"referrer_host" text DEFAULT '' NOT NULL,
	"referrer_url" text DEFAULT '' NOT NULL,
	"traffic_channel" varchar(32) DEFAULT 'direct' NOT NULL,
	"traffic_source" text DEFAULT 'Direct' NOT NULL,
	"utm_source" text DEFAULT '' NOT NULL,
	"utm_medium" text DEFAULT '' NOT NULL,
	"utm_campaign" text DEFAULT '' NOT NULL,
	"device_type" varchar(16) DEFAULT 'Desktop' NOT NULL,
	"is_new_visitor" boolean DEFAULT true NOT NULL,
	"is_landing" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_page_visits_visited_at" ON "page_visits" USING btree ("visited_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_page_visits_channel" ON "page_visits" USING btree ("traffic_channel");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_page_visits_visitor_id" ON "page_visits" USING btree ("visitor_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_page_visits_path" ON "page_visits" USING btree ("path");
