CREATE TABLE IF NOT EXISTS "admin_auth" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"password_hash" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_auth_single_row" CHECK ("admin_auth"."id" = 1)
);
