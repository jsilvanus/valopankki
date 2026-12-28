-- The platform database login for the superuser tools (the admin API and the admin CLI).
-- Separate from the application role valopankki_app. It needs BYPASSRLS, because the platform
-- tools list and count every parish. Set the password yourself, outside this file, and give the
-- server its URL as PLATFORM_DATABASE_URL. When that is not set, the platform tools are off.
--
-- Usage (as a superuser, once per database):
--   psql "$DATABASE_URL" -v platform_password="$PLATFORM_DB_PASSWORD" -f prisma/platform_role.sql
--   (the password is passed as a psql variable; it is not stored in this file)

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'valopankki_platform') THEN
    CREATE ROLE valopankki_platform WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS;
  END IF;
END
$$;

\if :{?platform_password}
ALTER ROLE valopankki_platform WITH PASSWORD :'platform_password';
\endif

DO $$ BEGIN EXECUTE format('GRANT CONNECT ON DATABASE %I TO valopankki_platform', current_database()); END $$;
GRANT USAGE ON SCHEMA public TO valopankki_platform;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO valopankki_platform;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO valopankki_platform;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO valopankki_platform;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO valopankki_platform;
