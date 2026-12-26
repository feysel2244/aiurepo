// Validate uploads in memory and store private raw assets in Cloudinary.
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import path from 'node:path'
import multer from 'multer'
import yauzl from 'yauzl'
import { v2 as cloudinary } from 'cloudinary'
import { check, fail } from '../routes/core.mjs'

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

function extractPdf(buffer) {
  return new Promise((resolve, reject) => {
    const child = spawn('pdftotext', ['-enc', 'UTF-8', '-', '-'], { stdio: ['pipe', 'pipe', 'ignore'] })
    const chunks = []
    let bytes = 0
    let settled = false
    const finish = (error, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (error) reject(error)
      else resolve(value)
    }
    const timer = setTimeout(() => {
      child.kill()
      const error = new Error('PDF text extraction timed out.')
      error.code = 'ETIMEDOUT'
      finish(error)
    }, 8000)
    child.stdout.on('data', chunk => {
      bytes += chunk.length
      if (bytes > 2 * 1024 * 1024) {
        child.kill()
        finish(new Error('PDF text output is too large.'))
      } else chunks.push(chunk)
    })
    child.once('error', error => finish(error))
    child.once('close', code => code === 0 ? finish(null, Buffer.concat(chunks).toString('utf8')) : finish(new Error('PDF text could not be inspected.')))
    child.stdin.on('error', error => finish(error))
    child.stdin.end(buffer)
  })
}

function uploadBuffer(buffer, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error) reject(error)
      else resolve(result)
    })
    stream.end(buffer)
  })
}

const secret = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bgh[pousr]_[A-Za-z0-9]{25,}\b|\b(?:api[_-]?key|secret[_-]?key|password)\s*[:=]\s*["']?[^\s"',;]{12,}/i

export function storeFiles(config) {
  cloudinary.config({
    cloud_name: config.cloudinaryCloudName,
    api_key: config.cloudinaryApiKey,
    api_secret: config.cloudinaryApiSecret,
    secure: true,
  })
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
      let extracted = null
      if (kind === 'pdf') {
        try {
          extracted = await extractPdf(buffer)
          check(!secret.test(extracted), 400, 'Remove private keys, passwords, or access tokens before uploading.')
          extracted = extracted.trim().slice(0, 250_000)
        } catch (error) {
          if (error.archiveStatus) throw error
          if (error.code !== 'ENOENT') fail(400, 'PDF text could not be inspected. Use an unencrypted PDF and try again.')
        }
      }
      if (kind !== 'zip') check(!secret.test(extracted ?? '') && !secret.test(buffer.toString('latin1')), 400, 'Remove private keys, passwords, or access tokens before uploading.')
      const stored = `${randomUUID()}.${kind}`
      await uploadBuffer(buffer, {
        resource_type: 'raw', type: 'authenticated', public_id: stored,
        use_filename: false, unique_filename: false, overwrite: false, timeout: 120_000,
      })
      return { stored, original, kind, extracted, bytes: buffer.length, hash: createHash('sha256').update(buffer).digest() }
    },
    async remove(stored) {
      return cloudinary.uploader.destroy(stored, { resource_type: 'raw', type: 'authenticated', invalidate: true })
    },
    async download(stored, original, res) {
      const format = path.extname(stored).slice(1)
      const url = cloudinary.utils.private_download_url(stored, format, {
        resource_type: 'raw', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 120, attachment: true,
      })
      return res.redirect(302, url)
    },
  }
}
