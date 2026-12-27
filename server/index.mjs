// Standalone process entrypoint and graceful shutdown.
import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { createApp } from './app.mjs'
import { createArchivePool } from './db/pool.mjs'

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) })

const configSchema = z.object({
  DATABASE_URL: z.string().min(1),
  SERVER_HOST: z.string().default(process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'),
  SERVER_PORT: z.coerce.number().int().min(1).max(65535).default(Number(process.env.PORT) || 3000),
  JWT_SECRET: z.string().min(32),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),
  CLOUDINARY_CLOUD_NAME: z.string().trim().min(1),
  CLOUDINARY_API_KEY: z.string().trim().min(1),
  CLOUDINARY_API_SECRET: z.string().trim().min(1),
  CLIENT_URL: z.url({ protocol: /^https?$/ }),
  ALL_USERS_ADMIN: z.enum(['true', 'false']).default('true').transform(value => value === 'true'),
  ALLOWED_CLIENT_ORIGINS: z.string().default('').transform(value => value.split(',').map(origin => origin.trim()).filter(Boolean)).pipe(z.array(z.url({ protocol: /^https?$/ }))),
  TRUST_PROXY: z.coerce.number().int().min(0).max(3).default(0),
})
const config = configSchema.safeParse(process.env)

if (!config.success) {
  console.error(`Check these settings in .env: ${config.error.issues.map(issue => issue.path.join('.')).join(', ')}`)
  process.exit(1)
}
let pool
try {
  pool = createArchivePool(config.data.DATABASE_URL)
} catch {
  console.error('Use a mysql://archive_app connection URL for the aiu_archive schema.')
  process.exit(1)
}
const clientDir = fileURLToPath(new URL('../dist/', import.meta.url))
const origin = new URL(config.data.CLIENT_URL).origin
const origins = [...new Set([origin, ...config.data.ALLOWED_CLIENT_ORIGINS.map(value => new URL(value).origin)])]
if (process.env.NODE_ENV === 'production' && !origin.startsWith('https://')) {
  console.error('CLIENT_URL must use HTTPS in production.')
  process.exit(1)
}
const server = createApp({ pool, clientDir, archive: {
  secret: config.data.JWT_SECRET, origin,
  origins,
  secure: origin.startsWith('https://'), trustProxy: config.data.TRUST_PROXY,
  smtp: process.env.SMTP_HOST, smtpPort: Number(process.env.SMTP_PORT || 587), smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS, smtpFrom: process.env.SMTP_FROM,
  geminiApiKey: config.data.GEMINI_API_KEY, geminiModel: config.data.GEMINI_MODEL,
  geminiEmbeddingModel: config.data.GEMINI_EMBEDDING_MODEL,
  allUsersAdmin: config.data.ALL_USERS_ADMIN,
  cloudinaryCloudName: config.data.CLOUDINARY_CLOUD_NAME,
  cloudinaryApiKey: config.data.CLOUDINARY_API_KEY,
  cloudinaryApiSecret: config.data.CLOUDINARY_API_SECRET,
} }).listen(config.data.SERVER_PORT, config.data.SERVER_HOST, () => {
  console.log(`AIU Archive listening on ${config.data.SERVER_HOST}:${config.data.SERVER_PORT}; Gemini ${config.data.GEMINI_API_KEY ? 'configured' : 'not configured'}; file storage Cloudinary; origins ${origins.join(', ')}`)
})
let closing = false
const close = () => {
  if (closing) return
  closing = true
  setTimeout(() => process.exit(1), 5000).unref()
  server.close(async () => { await pool.end() })
}
process.on('SIGINT', close)
process.on('SIGTERM', close)
