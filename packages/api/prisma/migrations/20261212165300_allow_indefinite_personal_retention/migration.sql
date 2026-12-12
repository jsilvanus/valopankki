-- Personal collections may keep captures indefinitely.
ALTER TABLE "personal_groups"
ALTER COLUMN "retention_hours" DROP NOT NULL;
