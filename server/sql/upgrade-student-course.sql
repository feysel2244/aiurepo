-- Run once after upgrade-student-faculty.sql on existing databases.
-- Leave course NULL for existing accounts; their previously selected faculty remains a fallback.
USE aiu_archive;
ALTER TABLE users
  ADD COLUMN course_id BIGINT UNSIGNED,
  ADD CONSTRAINT fk_users_course FOREIGN KEY (course_id)
    REFERENCES courses(id) ON DELETE SET NULL ON UPDATE RESTRICT;
