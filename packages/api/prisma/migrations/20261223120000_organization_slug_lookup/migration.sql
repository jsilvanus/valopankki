-- Sign-in resolves a parish slug to its organization before any tenant id is known. Under
-- the organizations policy alone, that lookup returns nothing for the application role and
-- the insert that follows is refused, so every session read failed with a server error.
--
-- A separate read-only policy lets a transaction see the one organization whose slug the
-- application has set as context. Writes stay tied to the tenant id: a new row may only be
-- inserted under the id the same transaction sets. Listing or reading other parishes stays closed.
CREATE OR REPLACE FUNCTION get_current_org_slug() RETURNS text AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_org_slug', true), '');
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

DROP POLICY IF EXISTS org_tenant_isolation ON "organizations";

CREATE POLICY org_tenant_isolation ON "organizations"
  FOR ALL
  USING ("id" = get_current_org_id())
  WITH CHECK ("id" = get_current_org_id());

CREATE POLICY org_slug_lookup ON "organizations"
  FOR SELECT
  USING ("slug" = get_current_org_slug() AND get_current_org_slug() IS NOT NULL);
