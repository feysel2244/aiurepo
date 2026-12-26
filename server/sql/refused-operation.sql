-- Run as archive_reporting: expect ERROR 1142, UPDATE command denied.
-- WHERE FALSE ensures there is no data change even with an accidental elevated grant.
UPDATE aiu_archive.faculties SET name = 'Permission check' WHERE FALSE;
