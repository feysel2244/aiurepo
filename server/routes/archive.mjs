// Top-level archive router. Protected routes run after session and same-origin checks.
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { authRoutes } from './auth.mjs'
import { check } from './core.mjs'
import { projectRoutes } from './projects.mjs'
import { discoveryRoutes } from './discovery.mjs'
import { communityRoutes } from './community.mjs'
import { managementRoutes } from './management.mjs'
import { storeFiles } from '../services/files.mjs'
import { geminiAI } from '../services/ai.mjs'

export function registerArchiveRoutes(app, pool, config) {
  const router = express.Router()
  const store = storeFiles(config)
  const ai = geminiAI(config)
  router.get('/public/catalog', async (_req, res, next) => {
    try {
      const [faculties, courses] = await Promise.all([
        pool.query('SELECT id,code,name FROM faculties WHERE archived_at IS NULL ORDER BY name'),
        pool.query('SELECT c.id,c.faculty_id,c.code,c.name FROM courses c JOIN faculties f ON f.id=c.faculty_id WHERE c.archived_at IS NULL AND f.archived_at IS NULL ORDER BY c.name'),
      ])
      res.set('Cache-Control', 'public, max-age=300').json({ faculties: faculties[0], courses: courses[0] })
    } catch (error) { next(error) }
  })
  router.use((req, _res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.get('origin')
      const allowedOrigin = !origin || (config.origins ?? [config.origin]).includes(origin)
      check(allowedOrigin && req.get('sec-fetch-site') !== 'cross-site', 403, 'Request origin not allowed.')
      if (req.cookies['__Host-aiu'] || req.cookies['aiu-dev']) check(origin && (config.origins ?? [config.origin]).includes(origin), 403, 'Request origin not allowed.')
    }
    next()
  })
  const mail = authRoutes(router, pool, config)
  router.use((req, _res, next) => { check(req.user, 401, 'Sign in with a verified university account.'); next() })
  const fileLimit = rateLimit({ windowMs: 60_000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many uploads. Try again shortly.' } })
  const deps = { pool, store, ai, config, mail, fileLimit }
  discoveryRoutes(router, deps)
  projectRoutes(router, deps)
  communityRoutes(router, deps)
  managementRoutes(router, deps)
  app.use('/api', router)
}
