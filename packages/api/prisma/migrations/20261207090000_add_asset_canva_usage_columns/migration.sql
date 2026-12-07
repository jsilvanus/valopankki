-- The Prisma schema maps these columns, but no earlier migration created them.
-- Idempotent so databases that already have the columns are unaffected.
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "canva_design_id" TEXT;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "uses_photos" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "designer_name" TEXT;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "creator_email" TEXT;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "usage_channels" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "source_asset_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "collections" ADD COLUMN IF NOT EXISTS "is_private" BOOLEAN NOT NULL DEFAULT false;
