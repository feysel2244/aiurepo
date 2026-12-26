// Private file validation. Never execute an upload or extract an archive to disk.
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import multer from 'multer'
import yauzl from 'yauzl'
import { v2 as cloudinary } from 'cloudinary'
import { check, fail } from '../routes/core.mjs'

const run = promisify(execFile)
const parser = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1, fields: 6, fieldSize: 4096, parts: 8 } }).single('file')
let active = 0
export function receive(req, res, next) {
  check(active < 4, 503, 'Uploads are busy. Try again shortly.')
  active++
  let released = false
  const release = () => { if (!released) { released = true; active-- } }
  res.once('finish', release)
  res.once('close', release)
  parser(req, res, next)
}
function hasPresentation(buffer) {
  // Inspect only ZIP directory names to distinguish a PPTX package from an ordinary ZIP.
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, autoClose: true }, (error, zip) => {
      if (error) return reject(error)
      let manifest = false, slides = false
      zip.on('error', reject)
      zip.on('end', () => resolve(manifest && slides))
      zip.on('entry', entry => {
        manifest ||= entry.fileName === '[Content_Types].xml'
        slides ||= entry.fileName === 'ppt/presentation.xml'
        zip.readEntry()
      })
      zip.readEntry()
    })
  })
}

const secret = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bgh[pousr]_[A-Za-z0-9]{25,}\b|\b(?:api[_-]?key|secret[_-]?key|password)\s*[:=]\s*["']?[^\s"',;]{12,}/i

export function storeFiles(config, clientDir) {
  const root = path.resolve(config.uploadDir)
  const remote = config.storageProvider === 'cloudinary'
  if (remote) cloudinary.config({
    cloud_name: config.cloudinaryCloudName,
    api_key: config.cloudinaryApiKey,
    api_secret: config.cloudinaryApiSecret,
    secure: true,
  })
  const publicRoots = [path.resolve(clientDir), path.resolve('public')]
  check(!publicRoots.some(dir => root === dir || root.startsWith(`${dir}${path.sep}`)), 500, 'Upload directory must be private.')
  return {
    async save(upload) {
      check(upload?.buffer?.length, 400, 'Select a nonempty file.')
      const original = upload.originalname.replace(/[\\/\x00-\x1f\x7f]/g, '_').slice(0, 240)
      const kind = path.extname(original).slice(1).toLowerCase()
      const buffer = upload.buffer
      const zip = buffer.length >= 4 && ['504b0304', '504b0506'].includes(buffer.subarray(0, 4).toString('hex'))
      const valid = kind === 'pdf' ? buffer.subarray(0, 5).toString() === '%PDF-' : ['zip', 'pptx'].includes(kind) && zip
      check(valid, 400, 'Only valid PDF, PPTX and ZIP files are allowed.')
      if (kind === 'pptx') check(await hasPresentation(buffer).catch(() => false), 400, 'The file is not a valid PPTX presentation.')
      await mkdir(root, { recursive: true, mode: 0o700 })
      const stored = `${randomUUID()}.${kind}`
      const pathname = path.join(root, stored)
      await writeFile(pathname, buffer, { flag: 'wx', mode: 0o600 })
      try {
        let extracted = null
        if (kind === 'pdf') {
          try {
            const { stdout } = await run('pdftotext', ['-enc', 'UTF-8', pathname, '-'], { timeout: 8000, maxBuffer: 2 * 1024 * 1024 })
            check(!secret.test(stdout), 400, 'Remove private keys, passwords, or access tokens before uploading.')
            extracted = stdout.trim().slice(0, 250_000)
          } catch (error) {
            if (error.archiveStatus) throw error
            if (error.code !== 'ENOENT') fail(400, 'PDF text could not be inspected. Use an unencrypted PDF and try again.')
          }
        }
        if (kind !== 'zip') check(!secret.test(extracted ?? '') && !secret.test(buffer.toString('latin1')), 400, 'Remove private keys, passwords, or access tokens before uploading.')
        if (remote) {
          await cloudinary.uploader.upload(pathname, {
            resource_type: 'raw', type: 'authenticated', public_id: stored,
            use_filename: false, unique_filename: false, overwrite: false, timeout: 120_000,
          })
          await unlink(pathname).catch(() => {})
        }
        return { stored, original, kind, extracted, bytes: buffer.length, hash: createHash('sha256').update(buffer).digest() }
      } catch (error) { await unlink(pathname).catch(() => {}); throw error }
    },
    async remove(stored) {
      if (remote) return cloudinary.uploader.destroy(stored, { resource_type: 'raw', type: 'authenticated', invalidate: true })
      return unlink(path.join(root, stored))
    },
    async download(stored, original, res, next) {
      if (!remote) return res.download(path.join(root, stored), original, error => { if (error && next) next(error) })
      const format = path.extname(stored).slice(1)
      const url = cloudinary.utils.private_download_url(stored, format, {
        resource_type: 'raw', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 120, attachment: true,
      })
      return res.redirect(302, url)
    },
  }
}
