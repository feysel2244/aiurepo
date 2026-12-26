// Submission state machine, guarded project metadata and file delivery.
import { z } from 'zod'
import { atomic, audit, check, coauthor, filesVisible, getProject, id, isOwner, one, professors, reviewers, roles, rows, text, url, assignedReviewer } from './core.mjs'
import { receive } from '../services/files.mjs'

const optionalId = id.nullish()
const projectInput = z.object({
  title: text(240), summary: text(6000), course: id, lecturer: optionalId,
  year: z.number().int().min(1900).max(2200), type: z.enum(['project', 'assignment', 'capstone']),
  authors: z.array(z.object({ name: text(160), email: z.email().max(254).optional() })).max(12).default([]),
  tools: z.array(text(100)).max(12).default([]), tags: z.array(text(100)).max(12).default([]),
  demo: url.nullish(), parent: optionalId, consent: z.boolean().default(false),
})
const editable = (project, user) => isOwner(project, user) && ['draft', 'returned'].includes(project.status)
const requireDraft = (project, user) => check(editable(project, user), 404, 'Editable submission not found.')

async function saveMetadata(db, pid, data, user) {
  await rows(db, 'DELETE FROM project_authors WHERE project_id=?', [pid])
  await rows(db, 'INSERT INTO project_authors (project_id,user_id,credit_name,author_order) VALUES (?,?,?,1)', [pid, user.id, user.name])
  const seen = new Set([String(user.id)])
  for (const [i, author] of data.authors.entries()) {
    const member = author.email ? await one(db, 'SELECT id,name FROM users WHERE email=? AND verified_at IS NOT NULL AND disabled_at IS NULL', [author.email.toLowerCase()]) : null
    if (author.email) check(member, 400, 'A co-author email did not match a verified archive member.')
    if (member) { check(!seen.has(String(member.id)), 400, 'A co-author was entered twice.'); seen.add(String(member.id)) }
    await rows(db, 'INSERT INTO project_authors (project_id,user_id,credit_name,author_order) VALUES (?,?,?,?)', [pid, member?.id ?? null, member?.name ?? author.name, i + 2])
  }
  for (const [dictionary, link, field, values] of [['tools','project_tools','tool_id',data.tools], ['tags','project_tags','tag_id',data.tags]]) {
    await rows(db, `DELETE FROM ${link} WHERE project_id=?`, [pid])
    for (const name of values) {
      await rows(db, `INSERT IGNORE INTO ${dictionary} (name) VALUES (?)`, [name])
      await rows(db, `INSERT IGNORE INTO ${link} (project_id,${field}) SELECT ?,id FROM ${dictionary} WHERE name=?`, [pid, name])
    }
  }
}

export async function addFile(db, file, target, key, purpose) {
  const result = await rows(db, `INSERT INTO files (${target === 'project' ? 'project_id' : 'resource_id'},original_name,stored_name,kind,purpose,byte_size,sha256,scan_status,scanned_at,extracted_text)
    VALUES (?,?,?,?,?,?,?,'clean',UTC_TIMESTAMP(6),?)`, [key, file.original, file.stored, file.kind, purpose, file.bytes, file.hash, file.extracted])
  return String(result.insertId)
}
export const purposeField = z.enum(['document', 'presentation', 'source']).default('document')

export function projectRoutes(router, { pool, store, fileLimit }) {
  router.get('/submissions', async (req, res) => res.json(await rows(pool, `SELECT p.id,p.title,p.status,p.updated_at,
    (SELECT reason FROM reviews WHERE project_id=p.id AND decision='return' ORDER BY id DESC LIMIT 1) return_reason,
    EXISTS(SELECT 1 FROM withdrawal_requests WHERE project_id=p.id AND status='open') withdrawal_pending
    FROM projects p WHERE owner_id=? ORDER BY updated_at DESC`, [req.user.id])))

  router.get('/projects/:id', async (req, res) => {
    const p = await getProject(pool, req.params.id)
    const owner = isOwner(p, req.user)
    const published = p.status === 'published'
    const staff = reviewers.includes(req.user.role)
    check(published || owner || (p.status === 'pending' && staff && assignedReviewer(p, req.user) && !await coauthor(pool, p, req.user)), 404, 'Project not found.')
    const metadata = await one(pool, `SELECT c.name course,c.code course_code,fa.name faculty,l.directory_name lecturer_name,
      (SELECT title FROM projects WHERE id=? AND status='published') parent_title
      FROM courses c JOIN faculties fa ON fa.id=c.faculty_id LEFT JOIN lecturers l ON l.id=? WHERE c.id=?`, [p.parent_id, p.lecturer_id, p.course_id])
    const privilegedFiles = owner || staff
    const authors = await rows(pool, `SELECT a.user_id,a.credit_name,COALESCE(u.open_to_questions,0) open_to_questions${owner ? ',u.email' : ''}
      FROM project_authors a LEFT JOIN users u ON u.id=a.user_id WHERE project_id=? ORDER BY author_order`, [p.id])
    const [tools, tags, files, comments, rating, related, bookmark] = await Promise.all([
      rows(pool, 'SELECT t.id,t.name FROM tools t JOIN project_tools j ON j.tool_id=t.id WHERE j.project_id=? ORDER BY t.name', [p.id]),
      rows(pool, 'SELECT t.id,t.name FROM tags t JOIN project_tags j ON j.tag_id=t.id WHERE j.project_id=? ORDER BY t.name', [p.id]),
      rows(pool, `SELECT id,original_name,kind,purpose,byte_size,hidden,release_at FROM files f WHERE project_id=? AND scan_status='clean' AND removed_at IS NULL AND (? OR ${filesVisible})`, [p.id, privilegedFiles]),
      published ? rows(pool, 'SELECT c.id,c.body,c.created_at,u.id user_id,u.name FROM comments c JOIN users u ON u.id=c.user_id WHERE c.project_id=? AND c.removed_at IS NULL ORDER BY c.id DESC LIMIT 100', [p.id]) : [],
      published ? one(pool, 'SELECT COUNT(*) count,AVG(score) average,MAX(CASE WHEN user_id=? THEN score END) mine FROM ratings WHERE project_id=?', [req.user.id, p.id]) : null,
      published ? rows(pool, 'SELECT id,title FROM projects WHERE status=\'published\' AND course_id=? AND id<>? ORDER BY published_at DESC LIMIT 4', [p.course_id, p.id]) : [],
      published ? one(pool, 'SELECT 1 saved FROM bookmarks WHERE project_id=? AND user_id=?', [p.id, req.user.id]) : null,
    ])
    if (published && req.query.view === '1') {
      await rows(pool, `INSERT INTO project_views (project_id,user_id)
        SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM project_views WHERE project_id=? AND user_id=? AND viewed_at>UTC_TIMESTAMP(6)-INTERVAL 10 MINUTE)`, [p.id, req.user.id, p.id, req.user.id])
    }
    res.json({
      id: p.id, title: p.title, summary: p.summary, year: p.academic_year, type: p.project_type,
      status: p.status, course_id: p.course_id, lecturer_id: p.lecturer_id, consent: owner && Boolean(p.consent_at),
      demo: p.demo_url, parent: metadata.parent_title ? p.parent_id : null, featured: Boolean(p.featured_at),
      owner, published, editable: editable(p, req.user), authors, tools, tags, files, comments, rating, related,
      bookmarked: Boolean(bookmark), ...metadata,
    })
  })

  for (const method of ['post', 'put']) {
    router[method](method === 'post' ? '/projects' : '/projects/:id', async (req, res) => {
      const data = projectInput.parse(req.body)
      const key = await atomic(pool, async db => {
        const existing = method === 'put' ? await getProject(db, req.params.id, true) : null
        if (existing) requireDraft(existing, req.user)
        if (data.parent) {
          check(data.parent !== existing?.id, 400, 'Select a different parent project.')
          check(await one(db, 'SELECT id FROM projects WHERE id=? AND status=\'published\'', [data.parent]), 400, 'Select a published parent project.')
        }
        check(await one(db, 'SELECT id FROM courses WHERE id=? AND archived_at IS NULL', [data.course]), 400, 'Select an active course.')
        const values = [data.title, data.summary, data.course, data.lecturer ?? null, data.year, data.type, data.demo ?? null, data.parent ?? null, data.consent]
        let pid = existing?.id
        if (existing) await rows(db, `UPDATE projects SET title=?,summary=?,course_id=?,lecturer_id=?,academic_year=?,
          project_type=?,demo_url=?,parent_id=?,consent_at=IF(?,UTC_TIMESTAMP(6),NULL) WHERE id=?`, [...values, pid])
        else {
          const result = await rows(db, `INSERT INTO projects (title,summary,course_id,lecturer_id,academic_year,project_type,demo_url,parent_id,consent_at,owner_id)
            VALUES (?,?,?,?,?,?,?,?,IF(?,UTC_TIMESTAMP(6),NULL),?)`, [...values, req.user.id])
          pid = String(result.insertId)
        }
        await saveMetadata(db, pid, data, req.user)
        return pid
      })
      res.status(method === 'post' ? 201 : 200).json({ id: key, message: 'Draft saved.' })
    })
  }

  router.post('/projects/:id/files', fileLimit, async (req, _res, next) => {
    requireDraft(await getProject(pool, req.params.id), req.user)
    next()
  }, receive, async (req, res) => {
    const purpose = purposeField.parse(req.body.purpose)
    const file = await store.save(req.file)
    try {
      const fileId = await atomic(pool, async db => {
        const project = await getProject(db, req.params.id, true)
        requireDraft(project, req.user)
        const count = await one(db, 'SELECT COUNT(*) count FROM files WHERE project_id=? AND removed_at IS NULL', [project.id])
        check(Number(count.count) < 12, 400, 'A submission can have at most 12 files.')
        return addFile(db, file, 'project', project.id, purpose)
      })
      res.status(201).json({ id: fileId, message: 'File uploaded.' })
    } catch (error) { await store.remove(file.stored).catch(() => {}); throw error }
  })
  router.delete('/projects/:id/files/:file', async (req, res) => {
    await atomic(pool, async db => {
      const p = await getProject(db, req.params.id, true)
      requireDraft(p, req.user)
      const result = await rows(db, 'UPDATE files SET removed_at=UTC_TIMESTAMP(6) WHERE project_id=? AND id=? AND removed_at IS NULL', [p.id, id.parse(req.params.file)])
      check(result.affectedRows, 404, 'File not found.')
    })
    res.json({ message: 'File removed from the draft.' })
  })
  router.get('/files/:id', async (req, res, next) => {
    const file = await one(pool, `SELECT f.stored_name,f.original_name,p.id,p.owner_id,p.status,p.passed_at,
      r.removed_at resource_removed,r.published_at resource_published,f.resource_id,${filesVisible} visible
      FROM files f LEFT JOIN projects p ON p.id=f.project_id LEFT JOIN resources r ON r.id=f.resource_id
      WHERE f.id=? AND f.removed_at IS NULL AND f.scan_status='clean'`, [id.parse(req.params.id)])
    const privileged = file && (isOwner(file, req.user) || (file.status === 'published' && reviewers.includes(req.user.role)) || (file.status === 'pending' && reviewers.includes(req.user.role) && assignedReviewer(file, req.user) && !await coauthor(pool, file, req.user)) || (file.resource_id && professors.includes(req.user.role)))
    check(file && (privileged || (file.visible && (file.status === 'published' || (file.resource_published && !file.resource_removed)))), 404, 'File not found.')
    await store.download(file.stored_name, file.original_name, res, next)
  })
  router.post('/projects/:id/submit', async (req, res) => {
    await atomic(pool, async db => {
      const p = await getProject(db, req.params.id, true)
      requireDraft(p, req.user)
      check(p.title && p.summary && p.course_id && p.consent_at, 400, 'Complete the required fields and confirm publication consent.')
      check(await one(db, 'SELECT id FROM files WHERE project_id=? AND scan_status=\'clean\' AND removed_at IS NULL LIMIT 1', [p.id]), 400, 'Upload at least one file before submitting.')
      await rows(db, `UPDATE projects SET status='pending',review_round=review_round+1,submitted_at=UTC_TIMESTAMP(6),passed_at=NULL WHERE id=?`, [p.id])
      await audit(db, req.user.id, 'project.submit', 'project', p.id)
    })
    res.json({ message: 'Submitted for review.' })
  })
  router.post('/projects/:id/withdraw', async (req, res) => {
    const reason = text(2200).parse(req.body.reason)
    await atomic(pool, async db => {
      const p = await getProject(db, req.params.id, true)
      check(isOwner(p, req.user) && p.status === 'published', 404, 'Published submission not found.')
      await rows(db, 'INSERT INTO withdrawal_requests (project_id,requested_by,reason) VALUES (?,?,?)', [p.id, req.user.id, reason])
      await audit(db, req.user.id, 'withdrawal.open', 'project', p.id)
    })
    res.status(201).json({ message: 'Withdrawal requested.' })
  })
  router.patch('/projects/:id/visibility', roles(...professors), async (req, res) => {
    const data = z.object({ file: id, hidden: z.boolean(), release: z.iso.datetime().nullable() }).parse(req.body)
    await atomic(pool, async db => {
      const p = await getProject(db, req.params.id, true)
      check(['pending', 'published'].includes(p.status), 404, 'Project not found.')
      const result = await rows(db, 'UPDATE files SET hidden=?,release_at=? WHERE id=? AND project_id=? AND removed_at IS NULL', [data.hidden, data.release ? new Date(data.release) : null, data.file, p.id])
      check(result.affectedRows, 404, 'File not found.')
      await audit(db, req.user.id, 'file.visibility', 'file', data.file, data)
    })
    res.json({ message: 'File visibility updated.' })
  })
  router.patch('/projects/:id/featured', roles(...professors), async (req, res) => {
    const enabled = z.boolean().parse(req.body.featured)
    await atomic(pool, async db => {
      const p = await getProject(db, req.params.id, true)
      check(p.status === 'published', 404, 'Published project not found.')
      await rows(db, 'UPDATE projects SET featured_at=IF(?,UTC_TIMESTAMP(6),NULL) WHERE id=?', [enabled, p.id])
      await audit(db, req.user.id, 'project.featured', 'project', p.id, { enabled })
    })
    res.json({ message: enabled ? 'Project featured.' : 'Project unfeatured.' })
  })
}
