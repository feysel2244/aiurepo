// Express application: readiness, safe API misses, and the built React client.
import path from 'node:path'
import cookieParser from 'cookie-parser'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import { registerArchiveRoutes } from './routes/archive.mjs'

export function createApp({ pool, clientDir, archive }) {
  const app = express()
  if (archive?.trustProxy) app.set('trust proxy', archive.trustProxy)
  app.disable('x-powered-by')
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
      },
    },
    strictTransportSecurity: process.env.NODE_ENV === 'production' ? undefined : false,
  }))
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use('/api', rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests. Try again shortly.' },
  }), express.json({ limit: '32kb' }), cookieParser())
  app.get('/api/health', async (_req, res) => {
    try {
      // Check the schema and runtime grant without disclosing any rows.
      await pool.query({ sql: 'SELECT id FROM faculties LIMIT 1', timeout: 1500 })
      res.json({ status: 'ready', database: 'reachable' })
    } catch {
      res.status(503).json({ status: 'unavailable', database: 'unreachable' })
    }
  })
  if (archive) registerArchiveRoutes(app, pool, archive, clientDir)
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }))
  app.use(express.static(clientDir, { index: false, dotfiles: 'ignore' }))
  app.get(['/', '/archive-guide', '/about', '/contact', '/terms', '/privacy', '/signin', '/register', '/verify', '/forgot', '/reset', '/search', '/projects/:id', '/upload', '/edit/:id', '/submissions', '/bookmarks', '/reviews', '/authors/:id', '/ideas', '/resources', '/statistics', '/admin', '/help', '/preview', '/collections', '/preview/collections'], (_req, res, next) => {
    res.sendFile(path.join(clientDir, 'index.html'), error => { if (error) next(error) })
  })
  app.use((req, res, next) => {
    if (req.method !== 'GET' || !req.accepts('html') || path.extname(req.path)) return res.sendStatus(404)
    res.status(404).sendFile(path.join(clientDir, 'index.html'), error => { if (error) next(error) })
  })
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error)
    if (error.name === 'ZodError') {
      const fields = Object.fromEntries(error.issues.map(issue => [issue.path.join('.'), issue.message]))
      return res.status(400).json({ error: error.issues[0]?.message ?? 'Check the submitted fields.', fields })
    }
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That entry already exists.' })
    if (error.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'A selected record no longer exists.' })
    if (error.name === 'MulterError') return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Each file must be 25 MB or smaller.' : 'Select one valid file.' })
    if (error.archiveStatus) return res.status(error.archiveStatus).json({ error: error.message })
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' })
    if (error.status === 413) return res.status(413).json({ error: 'Request too large' })
    if (error.status === 404) return res.status(404).json({ error: 'Not found' })
    res.status(500).json({ error: 'Unexpected server error' })
  })
  return app
}
