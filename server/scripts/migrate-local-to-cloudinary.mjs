// Copy existing archived files to authenticated Cloudinary raw assets; keep local copies.
import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { v2 as cloudinary } from 'cloudinary'
import { createArchivePool } from '../db/pool.mjs'
import { rows } from '../routes/core.mjs'

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) })
const required = ['DATABASE_URL', 'UPLOAD_DIR', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']
const missing = required.filter(key => !process.env[key]?.trim())
if (missing.length) throw new Error(`Set these .env values before migration: ${missing.join(', ')}`)

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
})
const pool = createArchivePool(process.env.DATABASE_URL)
const root = path.resolve(process.env.UPLOAD_DIR)

try {
  const files = await rows(pool, 'SELECT stored_name FROM files ORDER BY id')
  let copied = 0
  for (const file of files) {
    if (!/^[a-f0-9-]{36}\.(pdf|pptx|zip)$/i.test(file.stored_name)) throw new Error('Unexpected stored file name; migration stopped safely.')
    const body = await readFile(path.join(root, file.stored_name))
    const uploaded = await cloudinary.uploader.upload(path.join(root, file.stored_name), {
      resource_type: 'raw', type: 'authenticated', public_id: file.stored_name,
      use_filename: false, unique_filename: false, overwrite: true, timeout: 120_000,
    })
    if (uploaded.public_id !== file.stored_name || Number(uploaded.bytes) !== body.length) {
      throw new Error('Cloudinary size verification failed; local files were kept.')
    }
    copied++
  }
  console.log(`Copied and verified ${copied} files. Local copies remain in place.`)
} finally {
  await pool.end()
}
