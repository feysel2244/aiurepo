// Staff review, audit, aggregate statistics and administrator actions.
import { z } from 'zod'
import { assignedReviewer, atomic, audit, check, coauthor, getProject, id, isOwner, one, professors, reviewers, roles, rows, text } from './core.mjs'
import { similar } from './discovery.mjs'

const checklistNames = ['complete','consent','privacy','citations','release','safety']
const checklist = z.object(Object.fromEntries(checklistNames.map(key => [key, z.boolean()])))
const pending = async (db, project, user) => {
  check(project.status === 'pending' && assignedReviewer(project, user) && !await coauthor(db, project, user), 404, 'Review case not found.')
}
function weekdays(start) {
  const date = new Date(start)
  const end = new Date()
  date.setUTCHours(0,0,0,0)
  end.setUTCHours(0,0,0,0)
  const days = Math.max(0, Math.round((end-date)/86_400_000))
  let total = Math.floor(days/7)*5
  for (let i=1; i<=days%7; i++) if (![0,6].includes((date.getUTCDay()+i)%7)) total++
  return total
}

export function managementRoutes(router, { pool, mail, ai, config }) {
  router.get('/reviews', roles(...reviewers), async (req, res) => {
    const eligible = await rows(pool, `SELECT p.id,p.title,p.submitted_at,p.passed_at,c.name course FROM projects p JOIN courses c ON c.id=p.course_id
      WHERE p.status='pending' AND p.owner_id<>? AND (? OR p.passed_at IS NULL)
      AND NOT EXISTS (SELECT 1 FROM project_authors WHERE project_id=p.id AND user_id=?)
      ORDER BY p.submitted_at LIMIT 200`, [req.user.id, req.user.role !== 'reviewer', req.user.id])
    res.json(eligible.map(item => ({ ...item, workingDays: weekdays(item.submitted_at) })))
  })
  router.get('/reviews/:id/flags', roles(...reviewers), async (req, res) => {
    const p = await getProject(pool, req.params.id)
    await pending(pool, p, req.user)
    const [duplicates, candidates, zips, flags] = await Promise.all([
      rows(pool, `SELECT DISTINCT a.original_name FROM files a JOIN files b ON a.sha256=b.sha256
        JOIN projects other ON other.id=b.project_id WHERE a.project_id=? AND b.project_id<>? AND a.removed_at IS NULL AND b.removed_at IS NULL LIMIT 25`, [p.id, p.id]),
      rows(pool, "SELECT id,title,summary FROM projects WHERE id<>? AND status='published' ORDER BY published_at DESC LIMIT 500", [p.id]),
      one(pool, "SELECT COUNT(*) count FROM files WHERE project_id=? AND kind='zip' AND removed_at IS NULL", [p.id]),
      rows(pool, 'SELECT id,category,explanation,disposition FROM ai_flags WHERE project_id=? AND review_round=? ORDER BY id', [p.id, p.review_round]),
    ])
    const close = candidates.filter(candidate => similar(candidate.title,p.title) >= .65 || similar(candidate.summary,p.summary) >= .55).map(({ id, title }) => ({ id,title }))
    res.json({ duplicates, close, zipWarning: Number(zips.count) > 0, flags })
  })
  router.post('/reviews/:id/flags', roles(...reviewers), async (req, res) => {
    const project = await getProject(pool, req.params.id)
    await pending(pool, project, req.user)
    const codeMap = { privacy: 'Check the submission for private information.', citation: 'Check whether the described sources are credited.', unclear: 'Check whether the project summary is clear enough for the archive.' }
    const result = await ai.suggestions(`Classify this academic summary using only these optional labels: privacy, citation, unclear. No quotes or student data in the output. JSON format: {"flags":["privacy"]}. Summary: ${JSON.stringify(project.summary)}`)
    const parsed = z.object({ flags: z.array(z.enum(['privacy','citation','unclear'])).max(3) }).safeParse(result)
    check(parsed.success, 503, 'Gemini suggestions are unavailable. Review manually.')
    await atomic(pool, async db => {
      const p = await getProject(db, project.id, true)
      await pending(db, p, req.user)
      check(p.review_round === project.review_round, 409, 'This submission has changed; reload the review.')
      for (const field of new Set(parsed.data.flags)) {
        if (!await one(db, 'SELECT id FROM ai_flags WHERE project_id=? AND review_round=? AND category=?', [p.id, p.review_round, field])) {
          await rows(db, 'INSERT INTO ai_flags (project_id,review_round,model,category,explanation) VALUES (?,?,?,?,?)', [p.id, p.review_round, config.geminiModel, field, codeMap[field]])
        }
      }
    })
    res.json({ message: 'AI flag suggestions reviewed by the system for display. A reviewer must decide what to do with them.' })
  })
  router.patch('/reviews/:id/flags/:flag', roles(...reviewers), async (req, res) => {
    const value = z.enum(['accepted','dismissed']).parse(req.body.disposition)
    await atomic(pool, async db => {
      const p = await getProject(db, req.params.id, true)
      await pending(db, p, req.user)
      const result = await rows(db, 'UPDATE ai_flags SET disposition=?,decided_by=?,decided_at=UTC_TIMESTAMP(6) WHERE id=? AND project_id=? AND review_round=?', [value, req.user.id, id.parse(req.params.flag), p.id, p.review_round])
      check(result.affectedRows, 404, 'Flag not found.')
    })
    res.json({ message: 'Flag decision saved.' })
  })
  router.post('/reviews/:id', roles(...reviewers), async (req, res) => {
    const data = z.object({ decision: z.enum(['approve','return','pass']), reason: text(3000,0).default(''), checklist }).parse(req.body)
    if (data.decision === 'return') check(data.reason, 400, 'Write a reason before returning a submission.')
    if (data.decision === 'approve') check(Object.values(data.checklist).every(Boolean), 400, 'Complete all checklist items before approval.')
    const project = await atomic(pool, async db => {
      const p = await getProject(db, req.params.id, true)
      await pending(db, p, req.user)
      if (data.decision === 'pass') check(req.user.role === 'reviewer' && !p.passed_at, 403, 'Only a reviewer can pass an unassigned case.')
      await rows(db, 'INSERT INTO reviews (project_id,reviewer_id,review_round,queued_at,decision,reason,checklist) VALUES (?,?,?,?,?,?,?)', [p.id, req.user.id, p.review_round, p.submitted_at, data.decision, data.reason || null, JSON.stringify(data.checklist)])
      if (data.decision === 'pass') await rows(db, 'UPDATE projects SET passed_at=UTC_TIMESTAMP(6) WHERE id=?', [p.id])
      if (data.decision === 'return') await rows(db, "UPDATE projects SET status='returned' WHERE id=?", [p.id])
      if (data.decision === 'approve') await rows(db, "UPDATE projects SET status='published',published_at=UTC_TIMESTAMP(6) WHERE id=?", [p.id])
      await audit(db, req.user.id, `review.${data.decision}`, 'project', p.id)
      return p
    })
    if (data.decision === 'approve') {
      const vector = await ai.vector(`${project.title}\n${project.summary}`, 'RETRIEVAL_DOCUMENT')
      if (vector) await rows(pool, `INSERT INTO embeddings (project_id,model,vector) SELECT id,?,? FROM projects WHERE id=? AND status='published'
        ON DUPLICATE KEY UPDATE vector=?`, [config.geminiEmbeddingModel, JSON.stringify(vector), project.id, JSON.stringify(vector)])
    }
    if (data.decision !== 'pass') {
      const user = await one(pool, 'SELECT email FROM users WHERE id=?', [project.owner_id])
      if (user) await mail(user.email, 'repoaiu review decision', `Your submission was ${data.decision === 'approve' ? 'approved' : 'returned'}.\n${data.reason}\n${config.origin}/submissions`)
    }
    res.json({ message: { approve: 'Project published.', return: 'Project returned to its author.', pass: 'Case passed to a professor.' }[data.decision] })
  })
  router.get('/stats', roles(...professors), async (_req, res) => {
    const [totals, courses, turnaround] = await Promise.all([
      one(pool, `SELECT (SELECT COUNT(*) FROM projects WHERE submitted_at IS NOT NULL) uploads,
       (SELECT COUNT(*) FROM published_projects) published,
       (SELECT COUNT(*) FROM projects WHERE status='pending') pending,
       (SELECT COUNT(DISTINCT user_id) FROM sign_ins WHERE signed_in_at>=UTC_TIMESTAMP()-INTERVAL 30 DAY) active`),
      rows(pool, `SELECT c.id,c.name,COUNT(p.id) count FROM courses c LEFT JOIN published_projects p ON p.course_id=c.id
        GROUP BY c.id,c.name HAVING COUNT(p.id)>0 ORDER BY count DESC`),
      rows(pool, `SELECT c.id,c.name,COUNT(*) count,ROUND(AVG(r.turnaround_minutes)/60,1) hours
        FROM review_turnaround r JOIN courses c ON c.id=r.course_id GROUP BY c.id,c.name ORDER BY c.name`),
    ])
    res.json({ totals, courses, turnaround })
  })

  router.use('/admin', roles('admin'))
  const adminLists = {
    users: 'SELECT id,name,email,role,senior,disabled_at,verified_at FROM users ORDER BY id DESC LIMIT 200',
    faculties: 'SELECT id,code,name,archived_at FROM faculties ORDER BY name LIMIT 200',
    courses: 'SELECT id,faculty_id,code,name,archived_at FROM courses ORDER BY name LIMIT 200',
    lecturers: 'SELECT id,directory_name name,archived_at FROM lecturers ORDER BY directory_name LIMIT 200',
    reports: 'SELECT r.id,r.project_id,r.reason,r.status,r.created_at,p.title FROM reports r JOIN projects p ON p.id=r.project_id ORDER BY r.id DESC LIMIT 200',
    withdrawals: 'SELECT w.id,w.project_id,w.reason,w.status,w.created_at,p.title FROM withdrawal_requests w JOIN projects p ON p.id=w.project_id ORDER BY w.id DESC LIMIT 200',
    activity: 'SELECT id,actor_id,action,target_type,target_id,created_at FROM activity_log ORDER BY id DESC LIMIT 200',
    contact: 'SELECT id,reply_email,subject,message,created_at,resolved_at FROM contact_messages ORDER BY id DESC LIMIT 200',
  }
  for (const [table, sql] of Object.entries(adminLists)) router.get(`/admin/${table}`, async (_req, res) => res.json(await rows(pool, sql)))
  router.patch('/admin/users/:id', async (req, res) => {
    const key = id.parse(req.params.id)
    const data = z.object({ role: z.enum(['student','reviewer','professor','admin']), senior: z.boolean(), disabled: z.boolean() }).parse(req.body)
    check(key !== String(req.user.id), 400, 'Another administrator must change your own account.')
    await atomic(pool, async db => {
      const found = await one(db, 'SELECT id,role FROM users WHERE id=? FOR UPDATE', [key])
      check(found, 404, 'User not found.')
      await rows(db, 'UPDATE users SET role=?,senior=?,disabled_at=IF(?,COALESCE(disabled_at,UTC_TIMESTAMP(6)),NULL) WHERE id=?', [data.role, data.senior, data.disabled, key])
      if (data.disabled || found.role !== data.role) await rows(db, "UPDATE tokens SET used_at=UTC_TIMESTAMP(6) WHERE user_id=? AND purpose='session' AND used_at IS NULL", [key])
      await audit(db, req.user.id, 'user.update', 'user', key, data)
    })
    res.json({ message: 'Account updated.' })
  })
  for (const type of ['faculties','courses','lecturers']) {
    const schema = z.object({ name: text(160), code: text(24).optional(), faculty: id.optional(), archived: z.boolean().default(false) })
    const columns = type === 'faculties' ? ['code','name'] : type === 'courses' ? ['faculty_id','code','name'] : ['directory_name']
    for (const method of ['post','patch']) {
      router[method](`/admin/${type}${method === 'patch' ? '/:id' : ''}`, async (req, res) => {
        const data = schema.parse(req.body)
        const code = data.code ? text(24).parse(data.code) : null
        const vals = type === 'faculties' ? [code,data.name] : type === 'courses' ? [id.parse(data.faculty),code,data.name] : [data.name]
        await atomic(pool, async db => {
          let key
          if (method === 'post') {
            const result = await rows(db, `INSERT INTO ${type} (${columns.join(',')},archived_at) VALUES (${columns.map(() => '?').join(',')},IF(?,UTC_TIMESTAMP(6),NULL))`, [...vals,data.archived])
            key = result.insertId
          } else {
            key = id.parse(req.params.id)
            const result = await rows(db, `UPDATE ${type} SET ${columns.map(col => `${col}=?`).join(',')},archived_at=IF(?,COALESCE(archived_at,UTC_TIMESTAMP(6)),NULL) WHERE id=?`, [...vals,data.archived,key])
            check(result.affectedRows, 404, 'Record not found.')
          }
          await audit(db, req.user.id, `${type}.${method}`, type, key)
        })
        res.json({ message: 'Catalogue updated.' })
      })
    }
  }
  for (const group of ['reports','withdrawals']) {
    router.patch(`/admin/${group}/:id`, async (req, res) => {
      const key = id.parse(req.params.id)
      const decision = z.enum(['accept','dismiss']).parse(req.body.decision)
      const table = group === 'reports' ? 'reports' : 'withdrawal_requests'
      const status = group === 'reports' ? (decision === 'accept' ? 'actioned' : 'dismissed') : (decision === 'accept' ? 'approved' : 'declined')
      await atomic(pool, async db => {
        const item = await one(db, `SELECT project_id FROM ${table} WHERE id=?`, [key])
        check(item, 404, 'Case not found.')
        const p = await getProject(db, item.project_id, true)
        const changed = await rows(db, `UPDATE ${table} SET status=?,resolved_by=?,resolved_at=UTC_TIMESTAMP(6) WHERE id=? AND status='open'`, [status, req.user.id, key])
        check(changed.affectedRows, 404, 'Open case not found.')
        if (decision === 'accept' && p.status === 'published') {
          await rows(db, "UPDATE projects SET status='removed',removed_at=UTC_TIMESTAMP(6),featured_at=NULL WHERE id=?", [p.id])
          await audit(db, req.user.id, 'project.remove', 'project', p.id, { case: key, group })
        }
        await audit(db, req.user.id, `${group}.${status}`, group, key)
      })
      res.json({ message: 'Case resolved.' })
    })
  }
  router.post('/admin/projects/:id/remove', async (req, res) => {
    const reason = text(2500).parse(req.body.reason)
    await atomic(pool, async db => {
      const p = await getProject(db, req.params.id, true)
      check(p.status === 'published', 404, 'Published project not found.')
      await rows(db, "UPDATE projects SET status='removed',removed_at=UTC_TIMESTAMP(6),featured_at=NULL WHERE id=?", [p.id])
      await audit(db, req.user.id, 'project.remove', 'project', p.id, { reason })
    })
    res.json({ message: 'Project removed from the archive.' })
  })
  router.patch('/admin/contact/:id', async (req, res) => {
    const key = id.parse(req.params.id)
    await atomic(pool, async db => {
      const changed = await rows(db, 'UPDATE contact_messages SET resolved_at=UTC_TIMESTAMP(6) WHERE id=? AND resolved_at IS NULL', [key])
      check(changed.affectedRows, 404, 'Open message not found.')
      await audit(db, req.user.id, 'contact.resolve', 'contact', key)
    })
    res.json({ message: 'Message marked resolved.' })
  })
}
