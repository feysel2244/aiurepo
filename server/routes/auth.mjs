// Email registration, SMTP tokens, and revocable JWT cookie sessions.
import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import nodemailer from 'nodemailer'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { atomic, check, id, one, rows, text } from './core.mjs'

const email = z.email().max(254).trim().toLowerCase()
const password = z.string().min(6, 'Use at least 6 characters.').refine(v => Buffer.byteLength(v) <= 72, 'Use at most 72 UTF-8 bytes.')
const courseField = z.object({ course: id })
// A saved course supplies its parent faculty; otherwise use the faculty selected at registration.
const studentPlacement = `f.id faculty_id,f.name faculty_name,
  IF(c.archived_at IS NULL AND f.id IS NOT NULL,c.id,NULL) course_id,
  IF(c.archived_at IS NULL AND f.id IS NOT NULL,c.name,NULL) course_name`
const placementJoins = `LEFT JOIN courses c ON c.id=u.course_id
  LEFT JOIN faculties f ON f.id=COALESCE(c.faculty_id,u.faculty_id) AND f.archived_at IS NULL`
const tokenValue = z.string().regex(/^[a-f0-9]{64}$/)
const digest = token => createHash('sha256').update(token).digest()
const opaque = () => randomBytes(32).toString('hex')
const lifetime = 60 * 60 * 12
const dummyHash = bcrypt.hashSync(opaque(), 12)

export function authRoutes(router, pool, config) {
  const cookieName = config.secure ? '__Host-aiu' : 'aiu-dev'
  const cookie = { httpOnly: true, secure: config.secure, sameSite: 'lax', path: '/' }
  const transport = config.smtp && config.smtpFrom ? nodemailer.createTransport({
    host: config.smtp, port: config.smtpPort, secure: config.smtpPort === 465,
    requireTLS: config.secure && config.smtpPort !== 465, connectionTimeout: 5000,
    greetingTimeout: 5000, socketTimeout: 8000,
    ...(config.smtpUser ? { auth: { user: config.smtpUser, pass: config.smtpPass } } : {}),
  }) : null
  const mail = async (recipient, subject, body) => {
    if (!transport) return false
    if (config.smtp === 'smtp.resend.com') {
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.smtpPass}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: config.smtpFrom, to: [recipient], subject, text: body }),
          signal: AbortSignal.timeout(10_000),
        })
        if (!response.ok) {
          console.error('Resend API rejected email.', { status: response.status })
          return false
        }
        return true
      } catch (error) {
        console.error('Resend API request failed.', { code: error.code })
        return false
      }
    }
    try { await transport.sendMail({ from: config.smtpFrom, to: recipient, subject, text: body }); return true }
    catch (error) {
      console.error('AIU mail delivery failed.', { code: error.code, responseCode: error.responseCode })
      return false
    }
  }
  const issue = async (user, purpose) => {
    const token = opaque()
    const hours = purpose === 'verify' ? 24 : 1
    await rows(pool, 'INSERT INTO tokens (user_id,purpose,token_digest,expires_at) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(6), INTERVAL ? HOUR))', [user.id, purpose, digest(token), hours])
    return mail(user.email, purpose === 'verify' ? 'Verify your repoaiu account' : 'Reset your repoaiu password', `${config.origin}/${purpose}?token=${token}`)
  }
  const authLimit = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many account attempts. Try again later.' } })
  router.use('/auth', (req, res, next) => req.method === 'POST' ? authLimit(req, res, next) : next())
  router.use(async (req, _res, next) => {
    const raw = req.cookies[cookieName]
    if (raw) {
      let claims
      try { claims = jwt.verify(raw, config.secret, { algorithms: ['HS256'], issuer: 'aiu-archive', audience: 'archive-web' }) } catch { /* expired or invalid cookie */ }
      if (claims?.jti && claims.sub) {
        req.session = claims.jti
        req.user = await one(pool, `SELECT u.id,u.name,u.email,u.role,u.open_to_questions,${studentPlacement} FROM users u
          JOIN tokens t ON t.user_id=u.id ${placementJoins}
          WHERE u.id=? AND t.token_digest=? AND t.purpose='session'
          AND t.used_at IS NULL AND t.expires_at>UTC_TIMESTAMP(6) AND u.verified_at IS NOT NULL AND u.disabled_at IS NULL`, [claims.sub, digest(claims.jti)])
        if (req.user && config.allUsersAdmin) {
          req.user = { ...req.user, account_role: req.user.role, role: 'admin' }
        }
      }
    }
    next()
  })
  router.get('/auth/session', (req, res) => res.json({ user: req.user ?? null, mode: 'archive' }))
  // Only public catalogue labels are sent before sign-in; no accounts or enrolment data.
  router.get('/auth/faculties', async (_req, res) => res.json(
    await rows(pool, 'SELECT id,name FROM faculties WHERE archived_at IS NULL ORDER BY name,id')
  ))
  router.get('/auth/courses', async (_req, res) => res.json(
    await rows(pool, `SELECT c.id,c.code,c.name,c.faculty_id,f.name faculty_name FROM courses c
      JOIN faculties f ON f.id=c.faculty_id WHERE c.archived_at IS NULL AND f.archived_at IS NULL ORDER BY c.name,c.code`)
  ))
  const currentCourse = async (db, course) => {
    const active = await one(db, `SELECT c.id FROM courses c JOIN faculties f ON f.id=c.faculty_id
      WHERE c.id=? AND c.archived_at IS NULL AND f.archived_at IS NULL LOCK IN SHARE MODE`, [course])
    check(active, 400, 'Choose an active course from the list.')
  }
  router.post('/auth/register', async (req, res) => {
    const data = z.object({ email, password, name: text(160) }).parse(req.body)
    const { faculty } = z.object({ faculty: id }).parse(req.body)
    const hash = await bcrypt.hash(data.password, 12)
    await atomic(pool, async db => {
      const active = await one(db, 'SELECT id FROM faculties WHERE id=? AND archived_at IS NULL LOCK IN SHARE MODE', [faculty])
      check(active, 400, 'Choose an active faculty from the list.')
      await rows(db, 'INSERT IGNORE INTO users (name,email,password_hash,faculty_id,verified_at) VALUES (?,?,?, ?,NULL)', [data.name, data.email, hash, faculty])
    })
    const user = await one(pool, 'SELECT id,email,verified_at FROM users WHERE email=? AND disabled_at IS NULL', [data.email])
    if (user && !user.verified_at) await issue(user, 'verify')
    res.status(201).json({ message: 'If the address is eligible, a verification link will arrive by email. You can request another from Resend verification.' })
  })
  router.patch('/auth/course', async (req, res) => {
    check(req.user, 401, 'Sign in with a verified university account.')
    check((req.user.account_role ?? req.user.role) === 'student', 403, 'Course preferences are available to students.')
    const { course } = courseField.parse(req.body)
    await atomic(pool, async db => {
      await currentCourse(db, course)
      await rows(db, "UPDATE users SET course_id=?,faculty_id=NULL WHERE id=? AND role='student'", [course, req.user.id])
    })
    res.json({ message: 'Your course and faculty were updated.' })
  })
  for (const [route, purpose] of [['resend', 'verify'], ['forgot', 'reset']]) {
    router.post(`/auth/${route}`, async (req, res) => {
      const address = email.parse(req.body.email)
      const user = await one(pool, `SELECT id,email FROM users WHERE email=? AND disabled_at IS NULL AND verified_at IS ${purpose === 'verify' ? 'NULL' : 'NOT NULL'}`, [address])
      if (user) await issue(user, purpose)
      res.json({ message: 'If the account is eligible, a link will arrive by email.' })
    })
  }
  for (const purpose of ['verify', 'reset']) {
    router.post(`/auth/${purpose}`, async (req, res) => {
      const token = tokenValue.parse(req.body.token)
      const hash = purpose === 'reset' ? await bcrypt.hash(password.parse(req.body.password), 12) : null
      await atomic(pool, async db => {
        const candidate = await one(db, 'SELECT user_id FROM tokens WHERE token_digest=? AND purpose=?', [digest(token), purpose])
        check(candidate, 400, 'This link is invalid or has expired.')
        await one(db, 'SELECT id FROM users WHERE id=? FOR UPDATE', [candidate.user_id])
        const entry = await one(db, 'SELECT id,user_id FROM tokens WHERE token_digest=? AND purpose=? AND used_at IS NULL AND expires_at>UTC_TIMESTAMP(6) FOR UPDATE', [digest(token), purpose])
        check(entry, 400, 'This link is invalid or has expired.')
        if (purpose === 'verify') await rows(db, 'UPDATE users SET verified_at=COALESCE(verified_at,UTC_TIMESTAMP(6)) WHERE id=? AND disabled_at IS NULL', [entry.user_id])
        else await rows(db, 'UPDATE users SET password_hash=? WHERE id=? AND disabled_at IS NULL', [hash, entry.user_id])
        await rows(db, `UPDATE tokens SET used_at=UTC_TIMESTAMP(6) WHERE user_id=? AND used_at IS NULL AND purpose IN (${purpose === 'verify' ? "'verify'" : "'reset','session'"})`, [entry.user_id])
      })
      res.json({ message: purpose === 'verify' ? 'Email verified. You can now sign in.' : 'Password updated. Sign in with your new password.' })
    })
  }
  router.post('/auth/login', async (req, res) => {
    const data = z.object({ email, password: z.string().max(100) }).parse(req.body)
    const user = await one(pool, `SELECT u.id,u.name,u.email,u.role,u.password_hash,u.verified_at,u.disabled_at,${studentPlacement}
      FROM users u ${placementJoins} WHERE u.email=?`, [data.email])
    const matches = Buffer.byteLength(data.password) <= 72 && await bcrypt.compare(data.password, user?.password_hash ?? dummyHash)
    check(matches && user?.verified_at && !user.disabled_at, 401, 'The credentials are incorrect or the account is unavailable.')
    const jti = opaque()
    await atomic(pool, async db => {
      await rows(db, 'INSERT INTO tokens (user_id,purpose,token_digest,expires_at) VALUES (?,\'session\',?,DATE_ADD(UTC_TIMESTAMP(6), INTERVAL ? SECOND))', [user.id, digest(jti), lifetime])
      await rows(db, 'INSERT INTO sign_ins (user_id) VALUES (?)', [user.id])
    })
    res.cookie(cookieName, jwt.sign({}, config.secret, { jwtid: jti, subject: String(user.id), algorithm: 'HS256', issuer: 'aiu-archive', audience: 'archive-web', expiresIn: lifetime }), { ...cookie, maxAge: lifetime * 1000 })
    res.json({ user: { id: user.id, name: user.name, email: user.email, role: config.allUsersAdmin ? 'admin' : user.role, faculty_id: user.faculty_id, faculty_name: user.faculty_name, course_id: user.course_id, course_name: user.course_name } })
  })
  router.post('/auth/logout', async (req, res) => {
    if (req.session && req.user) await rows(pool, 'UPDATE tokens SET used_at=UTC_TIMESTAMP(6) WHERE token_digest=? AND user_id=? AND purpose=\'session\'', [digest(req.session), req.user.id])
    res.clearCookie(cookieName, cookie).json({ message: 'Signed out.' })
  })
  return mail
}
