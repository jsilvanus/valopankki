-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "sub" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_members" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'viewer',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_kits" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "primary_colors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "fonts" JSONB,
    "guidelines" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brand_kits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collections" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'curated',
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assets" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "uploader_id" UUID,
    "brand_kit_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "format" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "s3_original_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_size_bytes" BIGINT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "aspect_ratio" DOUBLE PRECISION,
    "dominant_colors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'published',
    "is_brand_asset" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_variants" (
    "id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "variant_type" TEXT NOT NULL,
    "s3_key" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "file_size_bytes" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collection_assets" (
    "collection_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collection_assets_pkey" PRIMARY KEY ("collection_id","asset_id")
);

-- CreateTable
CREATE TABLE "asset_usage_logs" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "user_id" UUID,
    "channel" TEXT NOT NULL DEFAULT 'canva',
    "canva_design_id" TEXT,
    "canva_design_title" TEXT,
    "client_ip" TEXT,
    "user_agent" TEXT,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "notified_at" TIMESTAMP(3),
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_usage_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_sub_key" ON "users"("sub");

-- CreateIndex
CREATE UNIQUE INDEX "organization_members_org_id_user_id_key" ON "organization_members"("org_id", "user_id");

-- CreateIndex
CREATE INDEX "assets_org_id_status_idx" ON "assets"("org_id", "status");

-- CreateIndex
CREATE INDEX "assets_org_id_is_brand_asset_idx" ON "assets"("org_id", "is_brand_asset");

-- CreateIndex
CREATE INDEX "assets_org_id_kind_idx" ON "assets"("org_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "asset_variants_asset_id_variant_type_key" ON "asset_variants"("asset_id", "variant_type");

-- CreateIndex
CREATE INDEX "asset_usage_logs_org_id_timestamp_idx" ON "asset_usage_logs"("org_id", "timestamp");

-- CreateIndex
CREATE INDEX "asset_usage_logs_asset_id_idx" ON "asset_usage_logs"("asset_id");

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_kits" ADD CONSTRAINT "brand_kits_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collections" ADD CONSTRAINT "collections_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_uploader_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_brand_kit_id_fkey" FOREIGN KEY ("brand_kit_id") REFERENCES "brand_kits"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_variants" ADD CONSTRAINT "asset_variants_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_assets" ADD CONSTRAINT "collection_assets_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_assets" ADD CONSTRAINT "collection_assets_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_usage_logs" ADD CONSTRAINT "asset_usage_logs_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_usage_logs" ADD CONSTRAINT "asset_usage_logs_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_usage_logs" ADD CONSTRAINT "asset_usage_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ==========================================
-- ROW LEVEL SECURITY (RLS) FOR MULTI-TENANCY
-- (Enforced per ADR 0007)
-- ==========================================

-- Enable and force Row Level Security on tenant tables
ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organizations" FORCE ROW LEVEL SECURITY;

ALTER TABLE "organization_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_members" FORCE ROW LEVEL SECURITY;

ALTER TABLE "brand_kits" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "brand_kits" FORCE ROW LEVEL SECURITY;

ALTER TABLE "collections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "collections" FORCE ROW LEVEL SECURITY;

ALTER TABLE "assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "assets" FORCE ROW LEVEL SECURITY;

ALTER TABLE "asset_variants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "asset_variants" FORCE ROW LEVEL SECURITY;

ALTER TABLE "collection_assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "collection_assets" FORCE ROW LEVEL SECURITY;

ALTER TABLE "asset_usage_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "asset_usage_logs" FORCE ROW LEVEL SECURITY;

-- Helper function to safely read transaction-local tenant context
CREATE OR REPLACE FUNCTION get_current_org_id() RETURNS uuid AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_org_id', true), '')::uuid;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- Organizations policy
CREATE POLICY org_tenant_isolation ON "organizations"
  FOR ALL
  USING ("id" = get_current_org_id())
  WITH CHECK ("id" = get_current_org_id());

-- Organization Members policy
CREATE POLICY members_tenant_isolation ON "organization_members"
  FOR ALL
  USING ("org_id" = get_current_org_id())
  WITH CHECK ("org_id" = get_current_org_id());

-- Brand Kits policy
CREATE POLICY brand_kits_tenant_isolation ON "brand_kits"
  FOR ALL
  USING ("org_id" = get_current_org_id())
  WITH CHECK ("org_id" = get_current_org_id());

-- Collections policy
CREATE POLICY collections_tenant_isolation ON "collections"
  FOR ALL
  USING ("org_id" = get_current_org_id())
  WITH CHECK ("org_id" = get_current_org_id());

-- Assets policy
CREATE POLICY assets_tenant_isolation ON "assets"
  FOR ALL
  USING ("org_id" = get_current_org_id())
  WITH CHECK ("org_id" = get_current_org_id());

-- Asset Variants policy
CREATE POLICY asset_variants_tenant_isolation ON "asset_variants"
  FOR ALL
  USING ("asset_id" IN (SELECT "id" FROM "assets" WHERE "org_id" = get_current_org_id()))
  WITH CHECK ("asset_id" IN (SELECT "id" FROM "assets" WHERE "org_id" = get_current_org_id()));

-- Collection Assets policy
CREATE POLICY collection_assets_tenant_isolation ON "collection_assets"
  FOR ALL
  USING ("collection_id" IN (SELECT "id" FROM "collections" WHERE "org_id" = get_current_org_id()))
  WITH CHECK ("collection_id" IN (SELECT "id" FROM "collections" WHERE "org_id" = get_current_org_id()));

-- Asset Usage Logs policy
CREATE POLICY usage_logs_tenant_isolation ON "asset_usage_logs"
  FOR ALL
  USING ("org_id" = get_current_org_id())
  WITH CHECK ("org_id" = get_current_org_id());
