# repoaiu

The AIU Project and Assignment Archive runs on React/Vite, Express, and MySQL 8. The Make preview contains no invented university records. The standalone app serves the built client and API from the same origin; verified members and staff use database-backed records.

## Run locally

1. Install Node.js 24 LTS, pnpm, and a running MySQL/MariaDB server such as XAMPP. Run `pnpm install`. Poppler’s `pdftotext` is optional; PDF uploads continue without it.
2. Copy `.env.example` to `.env`. Set a local `MYSQL_ROOT_PASSWORD`, a long random `JWT_SECRET`, and `CLIENT_URL` to the standalone origin. Signup accepts any syntactically valid email address. `ALLOWED_CLIENT_ORIGINS` can include the local Vite preview origins. The Vite preview proxies `/api` to the local backend on port 3000. Configure real SMTP, or use the Mailpit test service below. Set `UPLOAD_DIR` to an absolute private directory writable by the app user and outside any served directory. Passwords must be at least six characters.
3. Initialize MySQL and apply the grants. The first command initializes the schema on a fresh volume. The grants command prints randomly generated passwords; store them securely. If upgrading an existing Part 1 database, back it up and source `/opt/aiu-sql/upgrade-part1.sql` and `/opt/aiu-sql/runtime-grants.sql` instead of recreating the accounts.

   ```sh
   docker compose up -d --wait mysql
   docker compose exec mysql mysql -u root -p -e 'SOURCE /opt/aiu-sql/security.sql; SOURCE /opt/aiu-sql/runtime-grants.sql'
   ```

4. Set `DATABASE_URL=mysql://archive_app:<URL-encoded-password>@127.0.0.1:3306/aiu_archive`. Never use root or administrator credentials in the Express process.
5. Run `ARCHIVE_STANDALONE=1 pnpm build` then `pnpm start`. Open <http://localhost:3000>. Check `/api/health` for database readiness.
6. As a database administrator, add the university’s official faculties before opening registration. Register the first administrator using any valid email address and select a faculty during signup. Add courses under their parent faculties for project submissions and browsing. Run `UPDATE aiu_archive.users SET role='admin' WHERE email='<administrator email>' AND verified_at IS NOT NULL;`, substituting the exact address, then sign in. All subsequent role changes are available in the Admin page.

**Existing databases:** Back up the database. If the `users.faculty_id` column is missing, apply `upgrade-student-faculty.sql` first. Then apply `upgrade-student-course.sql` once: `docker compose exec mysql mysql -u root -p -e 'SOURCE /opt/aiu-sql/upgrade-student-course.sql'`. Skip both on a fresh schema. Existing students can select a course under **My profile**. Browsing and search suggestions cover the full archive rather than prioritizing a student’s course or faculty.

### Official school and programme catalogue

`server/sql/official-programmes.sql` loads the official school and programme names provided for AIU. Run it on an existing database with `mysql -u root -p -e 'SOURCE /absolute/path/to/server/sql/official-programmes.sql'`. School names are used as faculties and programme names as selectable courses. Code fields are optional, so no codes are inferred.

### Local email and fixtures

Start local mail capture with `docker compose --profile test-mail up -d mailpit`. Set `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`, `SMTP_FROM=archive@archive.test`, and leave SMTP credentials blank. Read messages at <http://localhost:8025>. Keep this service off public networks.

### Gemini AI

Set `GEMINI_API_KEY` in the server's private `.env`. The default text model is `gemini-3.5-flash-lite`; embeddings use `gemini-embedding-001`. Run `node server/scripts/reindex.mjs` to embed previously published project titles and summaries. Gemini receives project metadata for meaning-based search and author notes only when a student requests draft suggestions. Upload bytes and account fields are not sent. Free-tier prompts and responses may be used by Google to improve its products; review Google's current [Gemini API pricing and data terms](https://ai.google.dev/gemini-api/docs/pricing) before using real student notes. If the key is missing or Gemini is unavailable, keyword search and manual review remain available.

### Private Cloudinary file storage

The app can store PDFs, PPTX files, and ZIPs as authenticated raw assets. The API checks the current user's file permissions before generating a two-minute download URL. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the private server `.env`. Keep `FILE_STORAGE_PROVIDER=local` until the Cloudinary credentials are configured and existing uploads have been migrated. Cloudinary notes that time-limited private download URLs are not CDN cached and use twice the bandwidth, so check your plan usage as the archive grows.

To copy existing local uploads without deleting their local copies, run `node server/scripts/migrate-local-to-cloudinary.mjs`. After it reports that every file was copied and verified, set `FILE_STORAGE_PROVIDER=cloudinary` and restart the server. New uploads then go to Cloudinary. Cloudinary documents that raw assets are stored as-is and that private/authenticated assets require signed or time-limited access. [Raw file upload](https://cloudinary.com/documentation/upload_parameters) · [Private download URLs](https://cloudinary.com/documentation/control_access_to_media#providing_time-limited_access_to_private_media_assets)

## Deployment and backups

- Place Express behind HTTPS, with `NODE_ENV=production`, `CLIENT_URL` set to the HTTPS origin, and `TRUST_PROXY=1` only for one trusted proxy with Express bound to loopback. `deployment/Caddyfile.example` provides a reverse-proxy example. Run MySQL on a private network and restrict the runtime account’s host for the deployment topology.
- Configure authenticated SMTP and a private upload volume. Uploads are checked for supported file type and basic structure. PDF text is checked for common plaintext secrets when Poppler is installed; raw supported bytes are checked either way. PPTX/ZIP contents are not unpacked for secret inspection. Reviewers must examine uploaded files.
- Schedule `bash server/scripts/backup.sh` daily during a maintenance window while writes are stopped. Provide absolute `UPLOAD_DIR`, `BACKUP_DIR`, and `MYSQL_BACKUP_OPTIONS` paths. The options file contains a `[client]` section for a separate backup/provisioning account, should be mode `0600`, and must not be committed. Store backups on a private, access-controlled volume and copy them off-host. Use `bash server/scripts/restore.sh /absolute/path/to/snapshot` with `MYSQL_RESTORE_OPTIONS` and `UPLOAD_DIR` pointing to a fresh isolated restore destination. Recreate grants and verify access before accepting new writes.

## Test checklist

- Run `pnpm verify` for TypeScript, the Vite build, HTTP smoke tests, and isolated permission and file validation checks.
- Run the refused write in `server/sql/refused-operation.sql` using `archive_reporting`; expect `ERROR 1142`. Confirm live readiness from `/api/health`.
- Using two student accounts and one reviewer, verify registration domain, login, reset, draft visibility, upload limits, submit/return/resubmit, co-author review exclusion, and hidden download refusal. Repeat manual review with Gemini unavailable.
- With published work, verify filters, suggestions, misspellings, saved search URLs, clipboard citation, repeat ratings, sort order, reports, withdrawal decisions, activity log, and contact delivery. Validate search latency on deployment-sized representative data.
- Exercise search and uploads in Chrome, Firefox, Edge, and a phone browser. Check keyboard focus, form labels, the mobile menu, and layouts at 360, 768, and 1280 px.

`server/sql/queries.sql` holds parameterized query examples, and `server/sql/schema.sql` defines the full schema and reporting views. Application and moderation records are not stored in browser storage.
# aiurepo
