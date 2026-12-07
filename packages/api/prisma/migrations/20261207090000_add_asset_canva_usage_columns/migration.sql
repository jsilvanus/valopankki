-- The Prisma schema maps these Asset fields, but no earlier migration created them.
-- Idempotent so databases that already have the columns (created by hand) are unaffected.
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "canva_design_id" TEXT;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "uses_photos" BOOLEAN NOT NULL DEFAULT false;
