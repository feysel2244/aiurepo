// Shared database, validation, transaction, and access helpers.
import { z } from 'zod'

export const id = z.string().regex(/^[1-9]\d{0,19}$/).refine(value => BigInt(value) <= 18446744073709551615n, 'Invalid ID.')
export const text = (max, min = 1) => z.string().trim().min(min).max(max)
export const url = z.url({ protocol: /^https?$/ }).max(2048)
export const reviewers = ['reviewer', 'professor', 'admin']
export const professors = ['professor', 'admin']
export function fail(status, message) { throw Object.assign(new Error(message), { archiveStatus: status }) }
export function check(condition, status, message) { if (!condition) fail(status, message) }
export async function rows(db, sql, params = []) { const [result] = await db.execute(sql, params); return result }
export async function one(db, sql, params = []) { return (await rows(db, sql, params))[0] }
export async function atomic(pool, work) {
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const value = await work(connection)
    await connection.commit()
    return value
  } catch (error) {
    await connection.rollback()
    throw error
  } finally { connection.release() }
}
export async function audit(db, actor, action, target, key, details = null) {
  await rows(db, 'INSERT INTO activity_log (actor_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?)', [actor, action, target, key, details ? JSON.stringify(details) : null])
}
export const roles = (...allowed) => (req, _res, next) => { check(allowed.includes(req.user.role), 403, 'You do not have access to this action.'); next() }
export const isOwner = (project, user) => String(project.owner_id) === String(user.id)
export const assignedReviewer = (project, user) => ['professor', 'admin'].includes(user.role) || (user.role === 'reviewer' && !project.passed_at)
export async function coauthor(db, project, user) {
  return isOwner(project, user) || Boolean(await one(db, 'SELECT id FROM project_authors WHERE project_id=? AND user_id=?', [project.id, user.id]))
}
export async function getProject(db, key, lock = false) {
  const project = await one(db, `SELECT * FROM projects WHERE id=? ${lock ? 'FOR UPDATE' : ''}`, [id.parse(key)])
  check(project, 404, 'Project not found.')
  return project
}
export const filesVisible = "(f.scan_status='clean' AND f.removed_at IS NULL AND f.hidden=0 AND (f.release_at IS NULL OR f.release_at<=UTC_TIMESTAMP(6)))"
