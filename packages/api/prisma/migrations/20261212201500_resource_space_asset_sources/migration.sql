ALTER TABLE "assets"
ADD COLUMN "resource_space_ref" TEXT,
ADD COLUMN "resource_space_checksum" TEXT,
ADD COLUMN "resource_space_updated_at" TIMESTAMP(3),
ADD COLUMN "resource_space_link_id" UUID;

CREATE UNIQUE INDEX "assets_org_id_resource_space_link_id_resource_space_ref_key"
ON "assets"("org_id", "resource_space_link_id", "resource_space_ref");

ALTER TABLE "assets"
ADD CONSTRAINT "assets_resource_space_link_id_fkey"
FOREIGN KEY ("resource_space_link_id") REFERENCES "resource_space_links"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
