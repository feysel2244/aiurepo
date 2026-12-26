-- Run once as a provisioning account on a new schema. Store generated passwords securely.
CREATE USER 'archive_app'@'%' IDENTIFIED BY RANDOM PASSWORD;
CREATE USER 'archive_reporting'@'localhost' IDENTIFIED BY RANDOM PASSWORD;
CREATE USER 'archive_admin'@'localhost' IDENTIFIED BY RANDOM PASSWORD;

-- Reset grants to a known baseline, then apply the separate runtime policy.
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'archive_app'@'%', 'archive_reporting'@'localhost', 'archive_admin'@'localhost';
GRANT SELECT ON aiu_archive.published_projects TO 'archive_reporting'@'localhost';
GRANT SELECT ON aiu_archive.review_turnaround TO 'archive_reporting'@'localhost';
GRANT ALL PRIVILEGES ON aiu_archive.* TO 'archive_admin'@'localhost';
