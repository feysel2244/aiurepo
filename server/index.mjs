// Standalone process entrypoint and graceful shutdown.
import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { createApp } from './app.mjs'
import { createArchivePool } from './db/pool.mjs'

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) })

const configSchema = z.object({
  DATABASE_URL: z.string().min(1),
  SERVER_HOST: z.string().default('127.0.0.1'),
  SERVER_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  JWT_SECRET: z.string().min(32),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),
  FILE_STORAGE_PROVIDER: z.enum(['local', 'cloudinary']).default('local'),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CLIENT_URL: z.url({ protocol: /^https?$/ }),
  ALLOWED_CLIENT_ORIGINS: z.string().default('').transform(value => value.split(',').map(origin => origin.trim()).filter(Boolean)).pipe(z.array(z.url({ protocol: /^https?$/ }))),
  UPLOAD_DIR: z.string().min(1).default('server/uploads'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(3).default(0),
}).superRefine((value, ctx) => {
  if (value.FILE_STORAGE_PROVIDER !== 'cloudinary') return
  for (const key of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
    if (!value[key]?.trim()) ctx.addIssue({ code: 'custom', path: [key], message: 'Required when FILE_STORAGE_PROVIDER=cloudinary' })
  }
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
  secure: origin.startsWith('https://'), trustProxy: config.data.TRUST_PROXY, uploadDir: config.data.UPLOAD_DIR,
  smtp: process.env.SMTP_HOST, smtpPort: Number(process.env.SMTP_PORT || 587), smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS, smtpFrom: process.env.SMTP_FROM,
  geminiApiKey: config.data.GEMINI_API_KEY, geminiModel: config.data.GEMINI_MODEL,
  geminiEmbeddingModel: config.data.GEMINI_EMBEDDING_MODEL,
  storageProvider: config.data.FILE_STORAGE_PROVIDER,
  cloudinaryCloudName: config.data.CLOUDINARY_CLOUD_NAME,
  cloudinaryApiKey: config.data.CLOUDINARY_API_KEY,
  cloudinaryApiSecret: config.data.CLOUDINARY_API_SECRET,
} }).listen(config.data.SERVER_PORT, config.data.SERVER_HOST, () => {
  console.log(`AIU Archive listening on ${config.data.SERVER_HOST}:${config.data.SERVER_PORT}; Gemini ${config.data.GEMINI_API_KEY ? 'configured' : 'not configured'}; storage ${config.data.FILE_STORAGE_PROVIDER}; origins ${origins.join(', ')}`)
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
