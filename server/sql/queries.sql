-- Parameterized examples for later route modules. Bind ? parameters with mysql2;
-- this reference isn't an init script. Authorize the operation before executing writes.
USE aiu_archive;

-- How does a verified member save a published project only once?
INSERT INTO bookmarks (user_id, project_id)
SELECT ?, id FROM projects WHERE id = ? AND status = 'published'
ON DUPLICATE KEY UPDATE created_at = bookmarks.created_at;

-- How does an owner edit an editable draft without changing its status?
UPDATE projects SET title = ?, summary = ?
WHERE id = ? AND owner_id = ? AND status IN ('draft','returned');

-- How does a member remove their own bookmark?
DELETE FROM bookmarks WHERE user_id = ? AND project_id = ?;

-- Which published project metadata matches this faculty, year, and keyword?
SELECT p.id, p.title, c.name AS course, f.name AS faculty, p.academic_year,
       MATCH(p.title, p.summary) AGAINST (? IN NATURAL LANGUAGE MODE) AS relevance
FROM projects p JOIN courses c ON c.id = p.course_id
JOIN faculties f ON f.id = c.faculty_id
WHERE p.status = 'published' AND f.id = ? AND p.academic_year = ?
  AND MATCH(p.title, p.summary) AGAINST (? IN NATURAL LANGUAGE MODE) > 0
ORDER BY relevance DESC, p.id DESC LIMIT ? OFFSET ?;

-- Which courses have at least the requested number of published projects?
SELECT c.id, c.name, COUNT(*) AS project_count
FROM courses c JOIN published_projects p ON p.course_id = c.id
GROUP BY c.id, c.name
HAVING COUNT(*) >= ? ORDER BY project_count DESC, c.id;

-- Which published projects are bookmarked by this user?
SELECT p.id, p.title FROM projects p WHERE p.status = 'published'
AND p.id IN (SELECT b.project_id FROM bookmarks b WHERE b.user_id = ?)
ORDER BY p.published_at DESC, p.id DESC;

-- How long did terminal review decisions take for each course?
SELECT course_id, COUNT(*) AS completed_reviews, AVG(turnaround_minutes) AS average_minutes
FROM review_turnaround WHERE decided_at >= ?
GROUP BY course_id ORDER BY course_id;
