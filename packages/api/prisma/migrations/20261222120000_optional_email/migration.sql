-- A Tunnus account may have no email address. Store NULL for those, never a made-up address.
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "oidc_sessions" ALTER COLUMN "user_email" DROP NOT NULL;

UPDATE "users" SET "email" = NULL WHERE btrim("email") = '';
UPDATE "oidc_sessions" SET "user_email" = NULL WHERE btrim("user_email") = '';
