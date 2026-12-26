-- Run once only on a database initialized from the Part 1 schema.
USE aiu_archive;
ALTER TABLE users ADD COLUMN senior BOOLEAN NOT NULL DEFAULT FALSE CHECK (senior IN (0,1));
