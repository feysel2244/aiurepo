# repoaiu

The AIU Project and Assignment Archive runs on React/Vite, Express, and MySQL 8. The Make preview contains no invented university records. The standalone app serves the built client and API from the same origin; verified members and staff use database-backed records.

## Run locally

1. Install Node.js 24 LTS and pnpm. In XAMPP, start MySQL, then run `pnpm install` in this project. Poppler's `pdftotext` is optional; PDF uploads continue without it.
2. In phpMyAdmin, import `server/sql/schema.sql` to create the database and tables. Then open the SQL tab and create the limited application account with a strong password: `CREATE USER 'archive_app'@'%' IDENTIFIED BY 'choose-a-strong-password';`. Import or run `server/sql/runtime-grants.sql` to grant the app its required database permissions. Do not run `security.sql` for this XAMPP setup: it creates extra roles with generated passwords.
3. Copy `.env.example` to `.env`. Set `DATABASE_URL` to `mysql://archive_app:<URL-encoded-password>@127.0.0.1:3306/aiu_archive` using the password from step 2, and replace the `JWT_SECRET` and Cloudinary placeholders. Uploaded files are sent directly from memory to private Cloudinary storage. Signup accepts any syntactically valid email address. Keep `.env` private; it is ignored by Git.
4. Set `CLIENT_URL=http://localhost:3000`. Add the origin you use for the Vite preview to `ALLOWED_CLIENT_ORIGINS` if it differs from the examples. Configure SMTP if you want account and decision emails; without SMTP, registration and sign-in still work but email delivery is unavailable.
5. Run `pnpm build` then `pnpm start`, and open <http://localhost:3000>. Check <http://localhost:3000/api/health> for database readiness. For development, use `pnpm run dev:server` and `pnpm run dev`; set `PORT` if the Vite preview needs a different port.

6. As a database administrator, add the university's official faculties before opening registration. Register the first administrator using any valid email address and select a faculty during signup. Add courses under their parent faculties for project submissions and browsing. Run `UPDATE aiu_archive.users SET role='admin' WHERE email='<administrator email>' AND verified_at IS NOT NULL;`, substituting the exact address, then sign in. All subsequent role changes are available in the Admin page.

**Existing databases:** Back up the database. If the `users.faculty_id` column is missing, apply `upgrade-student-faculty.sql` first. Then apply `upgrade-student-course.sql` once using phpMyAdmin's Import tab or its SQL tab. Skip both on a fresh schema. Existing students can select a course under **My profile**. Browsing and search suggestions cover the full archive rather than prioritizing a student's course or faculty.

### Official school and programme catalogue

`server/sql/official-programmes.sql` loads the official school and programme names provided for AIU. Import it in phpMyAdmin after selecting the database. School names are used as faculties and programme names as selectable courses. Code fields are optional, so no codes are inferred.

### Local email and fixtures

For local email testing, configure a local SMTP capture tool such as Mailpit separately, then set `SMTP_HOST`, `SMTP_PORT`, and `SMTP_FROM` to its local connection values. Otherwise, configure your real SMTP provider.

### Gemini AI

Set `GEMINI_API_KEY` in the server's private `.env`. The default text model is `gemini-3.5-flash-lite`; embeddings use `gemini-embedding-001`. Run `node server/scripts/reindex.mjs` to embed previously published project titles and summaries. Gemini receives project metadata for meaning-based search and author notes only when a student requests draft suggestions. Upload bytes and account fields are not sent. Free-tier prompts and responses may be used by Google to improve its products; review Google's current [Gemini API pricing and data terms](https://ai.google.dev/gemini-api/docs/pricing) before using real student notes. If the key is missing or Gemini is unavailable, keyword search and manual review remain available.

### Private Cloudinary file storage

The app accepts PDFs, PPTX files, and ZIPs as authenticated raw assets and streams them from memory to Cloudinary without writing them to the server filesystem. The API checks the current user's file permissions before generating a two-minute download URL. Configure the three Cloudinary credentials in the private server `.env`. Cloudinary notes that time-limited private download URLs are not CDN cached and use twice the bandwidth, so check your plan usage as the archive grows. [Raw file upload](https://cloudinary.com/documentation/upload_parameters) Â· [Private download URLs](https://cloudinary.com/documentation/control_access_to_media#providing_time-limited_access_to_private_media_assets)

## Deployment and backups

- Place Express behind HTTPS, with `NODE_ENV=production`, `CLIENT_URL` set to the HTTPS origin, and `TRUST_PROXY=1` only for one trusted proxy with Express bound to loopback. `deployment/Caddyfile.example` provides a reverse-proxy example. Run MySQL on a private network and restrict the runtime account's host for the deployment topology.
- For the Netlify frontend with the Railway API, deploy this repository as a Railway service (the included `Dockerfile` and `railway.json` build and health-check Express). Add a Railway MySQL service, load `server/sql/schema.sql`, `server/sql/security.sql`, and `server/sql/runtime-grants.sql`, then set `DATABASE_URL` to the generated `archive_app` account. Set `JWT_SECRET`, `CLIENT_URL=https://aiurepo.netlify.app`, and the Cloudinary credentials on the Railway API service. After Railway gives the API a public HTTPS domain, add that origin as the Netlify build variable `ARCHIVE_API_ORIGIN` and redeploy. The Netlify build writes the `/api/*` proxy rule ahead of the SPA fallback. Import existing XAMPP data separately if you need to retain current accounts and records.
- Configure authenticated SMTP. Uploads are checked for supported file type and basic structure. PDF text is checked for common plaintext secrets when Poppler is installed; raw supported bytes are checked either way. PPTX/ZIP contents are not unpacked for secret inspection. Reviewers must examine uploaded files.

## Test checklist

- Run `pnpm verify` for TypeScript, the Vite build, HTTP smoke tests, and isolated permission and file validation checks.
- Run the refused write in `server/sql/refused-operation.sql` using `archive_reporting`; expect `ERROR 1142`. Confirm live readiness from `/api/health`.
- Using two student accounts and one reviewer, verify registration domain, login, reset, draft visibility, upload limits, submit/return/resubmit, co-author review exclusion, and hidden download refusal. Repeat manual review with Gemini unavailable.
- With published work, verify filters, suggestions, misspellings, saved search URLs, clipboard citation, repeat ratings, sort order, reports, withdrawal decisions, activity log, and contact delivery. Validate search latency on deployment-sized representative data.
- Exercise search and uploads in Chrome, Firefox, Edge, and a phone browser. Check keyboard focus, form labels, the mobile menu, and layouts at 360, 768, and 1280 px.

`server/sql/queries.sql` holds parameterized query examples, and `server/sql/schema.sql` defines the full schema and reporting views. Application and moderation records are not stored in browser storage.
# aiurepo
