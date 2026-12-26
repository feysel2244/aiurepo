-- Run once on an existing repoaiu database that predates student faculty preferences.
USE aiu_archive;
ALTER TABLE users
  ADD COLUMN faculty_id BIGINT UNSIGNED,
  ADD CONSTRAINT fk_users_faculty FOREIGN KEY (faculty_id)
    REFERENCES faculties(id) ON DELETE SET NULL ON UPDATE RESTRICT;
