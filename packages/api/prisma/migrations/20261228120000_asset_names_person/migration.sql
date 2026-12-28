-- A photo that shows a person can be marked. The AI then sees no title, description or tags of it,
-- and search does not match it by text.
ALTER TABLE "assets" ADD COLUMN "names_person" BOOLEAN NOT NULL DEFAULT false;
