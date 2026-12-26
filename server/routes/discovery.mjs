// Published-only discovery. Hidden file text cannot influence matches, snippets, or embeddings.
import { z } from 'zod'
import { check, filesVisible, id, rows, text, one } from './core.mjs'
import { cosine } from '../services/ai.mjs'

const querySchema = z.object({
  q: text(160, 0).default(''), faculty: id.optional(), course: id.optional(), lecturer: id.optional(), tool: id.optional(), tag: id.optional(),
  year: z.coerce.number().int().min(1900).max(2200).optional(), type: z.enum(['project', 'assignment', 'capstone']).optional(),
  demo: z.enum(['yes','no']).optional(), source: z.enum(['yes','no']).optional(),
  sort: z.enum(['relevance','newest','rating','views']).default('relevance'),
  mode: z.enum(['keyword','meaning']).default('keyword'), featured: z.literal('1').optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1), record: z.literal('1').optional(),
})
const size = 12
const listFields = `p.id,p.title,p.summary,p.academic_year year,p.project_type type,p.featured_at,p.published_at,
    c.name course,fa.name faculty,c.id course_id,
    (SELECT AVG(score) FROM ratings WHERE project_id=p.id) rating,
    (SELECT COUNT(*) FROM project_views WHERE project_id=p.id) views`
const joins = 'FROM projects p JOIN courses c ON c.id=p.course_id JOIN faculties fa ON fa.id=c.faculty_id'
const sorts = { relevance: 'relevance DESC,p.published_at DESC,p.id DESC', newest: 'p.published_at DESC,p.id DESC', rating: 'rating DESC,p.published_at DESC,p.id DESC', views: 'views DESC,p.published_at DESC,p.id DESC' }
const sourceRule = `EXISTS (SELECT 1 FROM files f WHERE f.project_id=p.id AND f.purpose='source' AND ${filesVisible})`

function where(query) {
  const conditions = ["p.status='published'"], values = []
  for (const [key, col] of [['faculty','fa.id'],['course','p.course_id'],['lecturer','p.lecturer_id'],['year','p.academic_year'],['type','p.project_type']]) {
    if (query[key]) { conditions.push(`${col}=?`); values.push(query[key]) }
  }
  for (const [key, table, column] of [['tool','project_tools','tool_id'],['tag','project_tags','tag_id']]) {
    if (query[key]) { conditions.push(`EXISTS (SELECT 1 FROM ${table} WHERE project_id=p.id AND ${column}=?)`); values.push(query[key]) }
  }
  if (query.demo) conditions.push(`p.demo_url IS ${query.demo === 'yes' ? 'NOT ' : ''}NULL`)
  if (query.source) conditions.push(`${query.source === 'no' ? 'NOT ' : ''}${sourceRule}`)
  if (query.featured) conditions.push('p.featured_at IS NOT NULL')
  return { conditions, values }
}
function distance(a, b) {
  let prior = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) row.push(Math.min(prior[j] + 1, row[j - 1] + 1, prior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)))
    prior = row
  }
  return prior[b.length]
}
export const tokens = s => s.toLowerCase().match(/[\p{L}\p{N}]{2,32}/gu) ?? []
export function similar(a, b) {
  const left = new Set(tokens(a)), right = new Set(tokens(b))
  return [...left].filter(word => right.has(word)).length / Math.max(1, new Set([...left, ...right]).size)
}
function snippet(textValue, q) {
  const value = textValue?.replace(/\s+/g, ' ').trim() ?? ''
  const lower = value.toLowerCase()
  const index = Math.min(...tokens(q).map(word => lower.indexOf(word)).filter(i => i >= 0))
  const start = Number.isFinite(index) ? Math.max(0, index - 45) : 0
  return `${start ? '…' : ''}${value.slice(start, start + 230)}${value.length > start + 230 ? '…' : ''}`
}

export function discoveryRoutes(router, { pool, ai, config }) {
  router.get('/catalog', async (_req, res) => {
    const [faculties, courses, lecturers, tools, tags, years] = await Promise.all([
      rows(pool, 'SELECT id,code,name FROM faculties WHERE archived_at IS NULL ORDER BY name'),
      rows(pool, 'SELECT c.id,c.faculty_id,c.code,c.name FROM courses c JOIN faculties f ON f.id=c.faculty_id WHERE c.archived_at IS NULL AND f.archived_at IS NULL ORDER BY c.code'),
      rows(pool, 'SELECT id,directory_name name FROM lecturers WHERE archived_at IS NULL ORDER BY directory_name'),
      rows(pool, 'SELECT DISTINCT t.id,t.name FROM tools t JOIN project_tools j ON j.tool_id=t.id JOIN published_projects p ON p.id=j.project_id ORDER BY t.name'),
      rows(pool, 'SELECT DISTINCT t.id,t.name FROM tags t JOIN project_tags j ON j.tag_id=t.id JOIN published_projects p ON p.id=j.project_id ORDER BY t.name'),
      rows(pool, 'SELECT DISTINCT academic_year year FROM published_projects ORDER BY year DESC'),
    ])
    res.json({ faculties, courses, lecturers, tools, tags, years })
  })
  router.get('/suggestions', async (req, res) => {
    const q = text(100, 2).parse(req.query.q)
    // The directory is shared: use the query, never the account's faculty or course.
    const [titles, faculties, courses, tools] = await Promise.all([
      rows(pool, `SELECT p.title value,p.id FROM projects p
        WHERE p.status='published' AND LOCATE(?,p.title)>0 ORDER BY LOCATE(?,p.title),p.title,p.id LIMIT 5`, [q, q]),
      rows(pool, `SELECT name value,id FROM faculties
        WHERE archived_at IS NULL AND (LOCATE(?,name)>0 OR LOCATE(?,code)>0) ORDER BY name LIMIT 4`, [q, q]),
      rows(pool, `SELECT CONCAT(c.code,' · ',c.name) value,c.id FROM courses c JOIN faculties f ON f.id=c.faculty_id
        WHERE c.archived_at IS NULL AND f.archived_at IS NULL AND (LOCATE(?,c.name)>0 OR LOCATE(?,c.code)>0) ORDER BY c.name,c.id LIMIT 4`, [q, q]),
      rows(pool, `SELECT DISTINCT t.name value,t.id FROM tools t JOIN project_tools j ON j.tool_id=t.id
        JOIN published_projects p ON p.id=j.project_id WHERE LOCATE(?,t.name)>0 ORDER BY t.name,t.id LIMIT 4`, [q]),
    ])
    res.json({ titles, faculties, courses, tools })
  })
  router.get('/projects', async (req, res) => {
    const q = querySchema.parse(req.query)
    const { conditions, values } = where(q)
    const start = (q.page - 1) * size
    const base = `WHERE ${conditions.join(' AND ')}`
    let list, total, close = [], meaningUnavailable = false
    const vector = q.mode === 'meaning' && q.q ? await ai.vector(`search_query: ${q.q}`) : null
    if (vector) {
      const candidates = await rows(pool, `SELECT ${listFields},e.vector ${joins} JOIN embeddings e ON e.project_id=p.id AND e.model=? ${base} ORDER BY p.published_at DESC LIMIT 900`, [config.geminiEmbeddingModel, ...values])
      if (candidates.length) {
        const ranked = candidates.map(({ vector: raw, ...item }) => ({ ...item, relevance: cosine(vector, typeof raw === 'string' ? JSON.parse(raw) : raw) })).filter(item => item.relevance > 0.35)
        const comparison = { relevance: (a,b) => b.relevance-a.relevance, newest: (a,b) => new Date(b.published_at)-new Date(a.published_at), rating: (a,b) => Number(b.rating)-Number(a.rating), views: (a,b) => Number(b.views)-Number(a.views) }
        ranked.sort(comparison[q.sort])
        total = ranked.length
        list = ranked.slice(start, start + size)
      }
    }
    if (!list) {
      meaningUnavailable = q.mode === 'meaning'
      let match = '', score = '0', extra = [], selectParams = []
      if (q.q) {
        const ft = 'MATCH(p.title,p.summary) AGAINST (? IN NATURAL LANGUAGE MODE)'
        const fp = `f.project_id=p.id AND ${filesVisible} AND MATCH(f.extracted_text) AGAINST (? IN NATURAL LANGUAGE MODE)>0`
        const named = `LOCATE(?,p.title)>0 OR LOCATE(?,p.summary)>0 OR LOCATE(?,c.name)>0 OR LOCATE(?,c.code)>0 OR LOCATE(?,fa.name)>0 OR LOCATE(?,fa.code)>0 OR EXISTS
          (SELECT 1 FROM project_tools jt JOIN tools t ON jt.tool_id=t.id WHERE jt.project_id=p.id AND LOCATE(?,t.name)>0)`
        match = ` AND (${ft}>0 OR EXISTS(SELECT 1 FROM files f WHERE ${fp}) OR ${named})`
        extra = Array(9).fill(q.q)
        score = `(${ft}+IF(LOCATE(?,p.title)>0,3,0)+COALESCE((SELECT MAX(MATCH(f.extracted_text) AGAINST (? IN NATURAL LANGUAGE MODE)) FROM files f WHERE f.project_id=p.id AND ${filesVisible}),0))`
        selectParams = Array(3).fill(q.q)
      }
      const [result, count] = await Promise.all([
        rows(pool, `SELECT ${listFields},${score} relevance ${joins} ${base}${match} ORDER BY ${sorts[q.sort]} LIMIT ${size} OFFSET ${start}`, [...selectParams, ...values, ...extra]),
        one(pool, `SELECT COUNT(*) total ${joins} ${base}${match}`, [...values, ...extra]),
      ])
      list = result
      total = Number(count.total)
      if (!total && q.q) {
        const words = tokens(q.q).slice(0, 6)
        const candidates = await rows(pool, `SELECT ${listFields} ${joins} ${base} ORDER BY p.published_at DESC LIMIT 250`, values)
        close = candidates.filter(item => {
          const source = [...new Set(tokens(`${item.title} ${item.course} ${item.summary.slice(0, 350)}`))]
          return words.length && words.every(word => source.some(other => word === other || (word.length > 3 && Math.abs(word.length - other.length) <= 2 && distance(word, other) <= (word.length > 5 ? 2 : 1))))
        }).slice(0, 12).map(({ id, title, course }) => ({ id, title, course }))
      }
    }
    const items = await Promise.all(list.map(async entry => {
      let source = entry.summary
      if (q.q && !tokens(q.q).some(word => `${entry.title} ${source}`.toLowerCase().includes(word))) {
        const file = await one(pool, `SELECT extracted_text FROM files f WHERE project_id=? AND ${filesVisible}
          AND MATCH(f.extracted_text) AGAINST (? IN NATURAL LANGUAGE MODE)>0 LIMIT 1`, [entry.id, q.q])
        if (file) source = file.extracted_text
      }
      return { ...entry, snippet: snippet(source, q.q) }
    }))
    if (q.record && q.q && q.page === 1) {
      const { record, ...state } = q
      await rows(pool, 'INSERT INTO recent_searches (user_id,query_state) VALUES (?,?)', [req.user.id, JSON.stringify(state)])
    }
    res.json({ items, total, page: q.page, pages: Math.ceil(total / size), close, meaningUnavailable })
  })
  router.get('/searches', async (req, res) => res.json({
    saved: await rows(pool, 'SELECT id,label,query_state FROM saved_searches WHERE user_id=? ORDER BY created_at DESC LIMIT 50', [req.user.id]),
    recent: await rows(pool, 'SELECT id,query_state FROM recent_searches WHERE user_id=? ORDER BY id DESC LIMIT 10', [req.user.id]),
  }))
  router.post('/searches', async (req, res) => {
    const label = text(100).parse(req.body.label)
    const { record, page, ...query } = querySchema.parse(req.body.query)
    await rows(pool, 'INSERT INTO saved_searches (user_id,label,query_state) VALUES (?,?,?)', [req.user.id, label, JSON.stringify(query)])
    res.status(201).json({ message: 'Search saved.' })
  })
  router.delete('/searches/:id', async (req, res) => {
    const result = await rows(pool, 'DELETE FROM saved_searches WHERE user_id=? AND id=?', [req.user.id, id.parse(req.params.id)])
    check(result.affectedRows, 404, 'Saved search not found.')
    res.json({ message: 'Saved search removed.' })
  })
  router.post('/topics/check', async (req, res) => {
    const topic = text(900).parse(req.body.topic)
    const vector = await ai.vector(topic, 'RETRIEVAL_QUERY')
    const candidates = await rows(pool, `SELECT p.id,p.title,p.summary,e.vector FROM projects p
      LEFT JOIN embeddings e ON e.project_id=p.id AND e.model=? WHERE p.status='published' ORDER BY p.published_at DESC LIMIT 500`, [config.geminiEmbeddingModel])
    const items = candidates.map(({ vector: raw, summary, ...item }) => ({ ...item, score: vector && raw ? cosine(vector, typeof raw === 'string' ? JSON.parse(raw) : raw) : similar(topic, `${item.title} ${summary}`) }))
    res.json(items.filter(item => item.score > 0.05).sort((a,b) => b.score-a.score).slice(0, 8))
  })
}
