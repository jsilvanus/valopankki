CREATE TABLE "resource_space_connections" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "base_url" TEXT NOT NULL,
    "auth_type" TEXT NOT NULL,
    "username" TEXT,
    "credential_ciphertext" TEXT,
    "credential_iv" TEXT,
    "credential_tag" TEXT,
    "password_verifier" TEXT,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "resource_space_connections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "resource_space_links" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "connection_id" UUID NOT NULL,
    "remote_collection_ref" TEXT NOT NULL,
    "remote_collection_name" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'snapshot',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_sync_at" TIMESTAMP(3),
    "sync_status" TEXT NOT NULL DEFAULT 'never',
    "sync_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "resource_space_links_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "resource_space_connections_org_id_name_key"
  ON "resource_space_connections"("org_id", "name");
CREATE UNIQUE INDEX "resource_space_links_org_id_collection_id_connection_id_remote_collection_ref_key"
  ON "resource_space_links"("org_id", "collection_id", "connection_id", "remote_collection_ref");
CREATE INDEX "resource_space_links_org_id_mode_idx"
  ON "resource_space_links"("org_id", "mode");

ALTER TABLE "resource_space_connections"
  ADD CONSTRAINT "resource_space_connections_org_id_fkey"
  FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "resource_space_links"
  ADD CONSTRAINT "resource_space_links_org_id_fkey"
  FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "resource_space_links"
  ADD CONSTRAINT "resource_space_links_collection_id_fkey"
  FOREIGN KEY ("collection_id") REFERENCES "collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "resource_space_links"
  ADD CONSTRAINT "resource_space_links_connection_id_fkey"
  FOREIGN KEY ("connection_id") REFERENCES "resource_space_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "resource_space_connections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "resource_space_connections" FORCE ROW LEVEL SECURITY;
ALTER TABLE "resource_space_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "resource_space_links" FORCE ROW LEVEL SECURITY;

CREATE POLICY resource_space_connections_tenant_isolation
  ON "resource_space_connections" FOR ALL
  USING ("org_id" = get_current_org_id())
  WITH CHECK ("org_id" = get_current_org_id());

CREATE POLICY resource_space_links_tenant_isolation
  ON "resource_space_links" FOR ALL
  USING ("org_id" = get_current_org_id())
  WITH CHECK ("org_id" = get_current_org_id());
