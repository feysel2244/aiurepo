-- AIU Archive schema for MySQL 8.0.18+. Status removals retain project history.
CREATE DATABASE IF NOT EXISTS aiu_archive CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE aiu_archive;
SET time_zone = '+00:00';

CREATE TABLE faculties (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(24) UNIQUE,
  name VARCHAR(160) NOT NULL UNIQUE,
  archived_at DATETIME(6)
) ENGINE=InnoDB;

-- Official academic structure is separate from faculty/course codes used by
-- archive submissions. Programme names are stored without invented codes.
CREATE TABLE academic_schools (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE programmes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(200) NOT NULL,
  UNIQUE (school_id, name),
  FOREIGN KEY (school_id) REFERENCES academic_schools(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE courses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  faculty_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(24),
  name VARCHAR(160) NOT NULL,
  archived_at DATETIME(6),
  UNIQUE (faculty_id, code),
  FOREIGN KEY (faculty_id) REFERENCES faculties(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student','reviewer','professor','admin') NOT NULL DEFAULT 'student',
  faculty_id BIGINT UNSIGNED,
  course_id BIGINT UNSIGNED,
  verified_at DATETIME(6),
  disabled_at DATETIME(6),
  open_to_questions BOOLEAN NOT NULL DEFAULT FALSE CHECK (open_to_questions IN (0,1)),
  senior BOOLEAN NOT NULL DEFAULT FALSE CHECK (senior IN (0,1)),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX (role, disabled_at),
  CONSTRAINT fk_users_faculty FOREIGN KEY (faculty_id) REFERENCES faculties(id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_users_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE tokens (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  purpose ENUM('verify','reset','session') NOT NULL,
  token_digest BINARY(32) NOT NULL UNIQUE,
  expires_at DATETIME(6) NOT NULL,
  used_at DATETIME(6),
  INDEX (user_id, purpose, expires_at),
  INDEX (expires_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE lecturers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED UNIQUE,
  directory_name VARCHAR(160) NOT NULL,
  archived_at DATETIME(6),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE projects (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NOT NULL,
  lecturer_id BIGINT UNSIGNED,
  parent_id BIGINT UNSIGNED,
  title VARCHAR(240) NOT NULL,
  summary TEXT NOT NULL,
  academic_year SMALLINT UNSIGNED NOT NULL CHECK (academic_year BETWEEN 1900 AND 2200),
  project_type ENUM('project','assignment','capstone') NOT NULL,
  status ENUM('draft','pending','published','returned','removed') NOT NULL DEFAULT 'draft',
  review_round SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  passed_at DATETIME(6),
  consent_at DATETIME(6),
  submitted_at DATETIME(6),
  published_at DATETIME(6),
  removed_at DATETIME(6),
  featured_at DATETIME(6),
  demo_url VARCHAR(2048),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  INDEX (status, published_at, id),
  INDEX (status, submitted_at, id),
  INDEX (status, featured_at),
  INDEX (course_id, academic_year, status),
  INDEX (owner_id, status, updated_at),
  FULLTEXT KEY ft_project_content (title, summary),
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (lecturer_id) REFERENCES lecturers(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (parent_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE project_authors (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED,
  credit_name VARCHAR(160) NOT NULL,
  author_order SMALLINT UNSIGNED NOT NULL CHECK (author_order > 0),
  UNIQUE (project_id, author_order),
  UNIQUE (project_id, user_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE tools (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB;
CREATE TABLE project_tools (
  project_id BIGINT UNSIGNED NOT NULL,
  tool_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (project_id, tool_id),
  INDEX (tool_id, project_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (tool_id) REFERENCES tools(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE tags (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB;
CREATE TABLE project_tags (
  project_id BIGINT UNSIGNED NOT NULL,
  tag_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (project_id, tag_id),
  INDEX (tag_id, project_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE resources (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  professor_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('sample','guideline') NOT NULL,
  title VARCHAR(240) NOT NULL,
  description TEXT NOT NULL,
  published_at DATETIME(6),
  removed_at DATETIME(6),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX (course_id, published_at),
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (professor_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE files (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED,
  resource_id BIGINT UNSIGNED,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  kind ENUM('pdf','pptx','zip') NOT NULL,
  purpose ENUM('document','presentation','source') NOT NULL,
  byte_size INT UNSIGNED NOT NULL CHECK (byte_size > 0 AND byte_size <= 26214400),
  sha256 BINARY(32) NOT NULL,
  scan_status ENUM('pending','clean','blocked','error') NOT NULL DEFAULT 'pending',
  scanned_at DATETIME(6),
  hidden BOOLEAN NOT NULL DEFAULT FALSE CHECK (hidden IN (0,1)),
  release_at DATETIME(6),
  removed_at DATETIME(6),
  extracted_text MEDIUMTEXT,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CHECK ((project_id IS NULL) <> (resource_id IS NULL)),
  INDEX (project_id, hidden, release_at),
  INDEX (resource_id, hidden, release_at),
  INDEX (sha256),
  -- Search file text separately so the same permission predicate applies to hits and snippets.
  FULLTEXT KEY ft_file_content (extracted_text),
  -- Omitted actions use MySQL's default restrictive behavior on the XOR-checked columns.
  FOREIGN KEY (project_id) REFERENCES projects(id),
  FOREIGN KEY (resource_id) REFERENCES resources(id)
) ENGINE=InnoDB;

CREATE TABLE reviews (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  reviewer_id BIGINT UNSIGNED NOT NULL,
  review_round SMALLINT UNSIGNED NOT NULL CHECK (review_round > 0),
  queued_at DATETIME(6) NOT NULL,
  decision ENUM('approve','return','pass') NOT NULL,
  reason TEXT,
  checklist JSON NOT NULL CHECK (JSON_TYPE(checklist) = 'OBJECT'),
  decided_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CHECK (decision <> 'return' OR (reason IS NOT NULL AND CHAR_LENGTH(TRIM(reason)) > 0)),
  CHECK (decided_at >= queued_at),
  UNIQUE (project_id, review_round, decision),
  INDEX (project_id, decided_at),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE comments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  body TEXT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  removed_at DATETIME(6),
  INDEX (project_id, removed_at, created_at),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE bookmarks (
  user_id BIGINT UNSIGNED NOT NULL,
  project_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (user_id, project_id),
  INDEX (user_id, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE ratings (
  user_id BIGINT UNSIGNED NOT NULL,
  project_id BIGINT UNSIGNED NOT NULL,
  score TINYINT UNSIGNED NOT NULL CHECK (score BETWEEN 1 AND 5),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (user_id, project_id),
  INDEX (project_id, score),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE reports (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  reporter_id BIGINT UNSIGNED NOT NULL,
  reason TEXT NOT NULL,
  status ENUM('open','dismissed','actioned') NOT NULL DEFAULT 'open',
  resolved_by BIGINT UNSIGNED,
  resolved_at DATETIME(6),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX (status, created_at),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE withdrawal_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  requested_by BIGINT UNSIGNED NOT NULL,
  reason TEXT NOT NULL,
  status ENUM('open','approved','declined') NOT NULL DEFAULT 'open',
  resolved_by BIGINT UNSIGNED,
  resolved_at DATETIME(6),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  pending_project_id BIGINT UNSIGNED GENERATED ALWAYS AS (IF(status = 'open', project_id, NULL)) STORED,
  UNIQUE (pending_project_id),
  INDEX (status, created_at),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE activity_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_id BIGINT UNSIGNED,
  action VARCHAR(64) NOT NULL,
  target_type VARCHAR(64) NOT NULL,
  target_id BIGINT UNSIGNED NOT NULL,
  details JSON,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX (target_type, target_id, created_at),
  INDEX (created_at),
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE saved_searches (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  label VARCHAR(100) NOT NULL,
  query_state JSON NOT NULL CHECK (JSON_TYPE(query_state) = 'OBJECT'),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE (user_id, label),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE recent_searches (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  query_state JSON NOT NULL CHECK (JSON_TYPE(query_state) = 'OBJECT'),
  searched_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX (user_id, searched_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE ideas (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  author_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED,
  title VARCHAR(240) NOT NULL,
  description TEXT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  removed_at DATETIME(6),
  INDEX (removed_at, created_at),
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE sign_ins (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  signed_in_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX (signed_in_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE project_views (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED,
  viewed_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX (project_id, viewed_at),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE contact_messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED,
  reply_email VARCHAR(254) NOT NULL,
  subject VARCHAR(240) NOT NULL,
  message TEXT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  resolved_at DATETIME(6),
  INDEX (resolved_at, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE embeddings (
  project_id BIGINT UNSIGNED NOT NULL,
  model VARCHAR(100) NOT NULL,
  vector JSON NOT NULL CHECK (JSON_TYPE(vector) = 'ARRAY'),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (project_id, model),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE ai_flags (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  review_round SMALLINT UNSIGNED NOT NULL,
  model VARCHAR(100) NOT NULL,
  category VARCHAR(64) NOT NULL,
  explanation TEXT NOT NULL,
  disposition ENUM('open','accepted','dismissed') NOT NULL DEFAULT 'open',
  decided_by BIGINT UNSIGNED,
  decided_at DATETIME(6),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX (project_id, review_round, disposition),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

-- Report views omit user identities, private text, files, and credentials.
CREATE VIEW published_projects AS
SELECT id, course_id, academic_year, project_type, published_at
FROM projects WHERE status = 'published';

CREATE VIEW review_turnaround AS
SELECT p.course_id, r.project_id, r.review_round, r.decision, r.decided_at,
       TIMESTAMPDIFF(MINUTE, r.queued_at, r.decided_at) AS turnaround_minutes
FROM reviews r JOIN projects p ON p.id = r.project_id
WHERE r.decision IN ('approve', 'return');
