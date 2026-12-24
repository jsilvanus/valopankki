-- Organization slugs are looked up in lower case, so a stored upper-case slug could never be
-- reached. The database now refuses one. If a row with an upper-case slug already exists, this
-- migration stops, and that row must be renamed by hand first.
ALTER TABLE "organizations"
  ADD CONSTRAINT "organizations_slug_lowercase" CHECK ("slug" = lower("slug"));
