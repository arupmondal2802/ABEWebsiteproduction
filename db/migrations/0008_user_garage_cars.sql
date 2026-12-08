ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "garage_cars" jsonb DEFAULT '[]'::jsonb NOT NULL;
