-- Existing claims keep their content. Only the native bootstrap enables seeding.
ALTER TABLE owner_setup ADD COLUMN first_content INTEGER NOT NULL DEFAULT 0 CHECK(first_content IN (0,1));
