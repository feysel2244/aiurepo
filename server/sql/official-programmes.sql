-- Official schools and programmes supplied by AIU. Safe to run repeatedly.
USE aiu_archive;

ALTER TABLE faculties MODIFY code VARCHAR(24) NULL;
ALTER TABLE courses MODIFY code VARCHAR(24) NULL;

CREATE TABLE IF NOT EXISTS academic_schools (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS programmes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(200) NOT NULL,
  UNIQUE (school_id, name),
  FOREIGN KEY (school_id) REFERENCES academic_schools(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

INSERT IGNORE INTO academic_schools (name) VALUES
  ('School of Business & Social Sciences'),
  ('School of Education & Human Sciences'),
  ('School of Computing and Informatics'),
  ('Centre for Foundation and General Studies');

INSERT IGNORE INTO faculties (code, name)
SELECT NULL, name FROM academic_schools;

INSERT IGNORE INTO programmes (school_id, name)
SELECT s.id, p.name
FROM academic_schools s
JOIN (
  SELECT 'School of Business & Social Sciences' AS school_name, 'Bachelor of Business Administration (Honours)' AS name
  UNION ALL SELECT 'School of Business & Social Sciences', 'Bachelor of Business Administration (Honours) (Marketing)'
  UNION ALL SELECT 'School of Business & Social Sciences', 'Bachelor of Business Administration (Honours) (Human Resource Management)'
  UNION ALL SELECT 'School of Business & Social Sciences', 'Bachelor of Economics (Honours)'
  UNION ALL SELECT 'School of Business & Social Sciences', 'Bachelor of Social Development (Honours)'
  UNION ALL SELECT 'School of Business & Social Sciences', 'Bachelor of Finance (Islamic Finance) (Honours)'
  UNION ALL SELECT 'School of Business & Social Sciences', 'Bachelor of Politics and International Relations (Honours)'
  UNION ALL SELECT 'School of Business & Social Sciences', 'Bachelor of Business Administration with Computer Science (Honours)'
  UNION ALL SELECT 'School of Business & Social Sciences', 'Master of Business Management'
  UNION ALL SELECT 'School of Business & Social Sciences', 'Master in Social Business'
  UNION ALL SELECT 'School of Business & Social Sciences', 'Doctor of Philosophy'
  UNION ALL SELECT 'School of Education & Human Sciences', 'Bachelor of Elementary Education (Honours)'
  UNION ALL SELECT 'School of Education & Human Sciences', 'Bachelor in Early Childhood Education (Honours)'
  UNION ALL SELECT 'School of Education & Human Sciences', 'Bachelor of Media and Communication (Honours)'
  UNION ALL SELECT 'School of Education & Human Sciences', 'Master of Education'
  UNION ALL SELECT 'School of Education & Human Sciences', 'Doctor of Philosophy'
  UNION ALL SELECT 'School of Computing and Informatics', 'Bachelor in Computer Science (Honours)'
  UNION ALL SELECT 'School of Computing and Informatics', 'Bachelor in Data Science (Honours)'
  UNION ALL SELECT 'School of Computing and Informatics', 'Bachelor in Information Technology (Cybersecurity) (Honours)'
  UNION ALL SELECT 'School of Computing and Informatics', 'Master of Computing'
  UNION ALL SELECT 'School of Computing and Informatics', 'Doctor of Philosophy in Computer Science'
  UNION ALL SELECT 'Centre for Foundation and General Studies', 'Foundation in Computing'
  UNION ALL SELECT 'Centre for Foundation and General Studies', 'Foundation in Arts'
) p ON p.school_name = s.name;

INSERT INTO courses (faculty_id, code, name)
SELECT f.id, NULL, p.name
FROM academic_schools s
JOIN faculties f ON f.name = s.name
JOIN programmes p ON p.school_id = s.id
WHERE NOT EXISTS (
  SELECT 1 FROM courses c WHERE c.faculty_id = f.id AND c.name = p.name
);
