import { writeFile } from 'node:fs/promises'

const redirects = []
const apiOrigin = (process.env.ARCHIVE_API_ORIGIN || 'https://api-production-243b0d0b.up.railway.app').trim().replace(/\/$/, '')

if (apiOrigin) {
  const url = new URL(apiOrigin)
  if (url.protocol !== 'https:') throw new Error('ARCHIVE_API_ORIGIN must be an HTTPS URL.')
  redirects.push(`/api/* ${url.origin}/api/:splat 200!`)
}

redirects.push('/* /index.html 200')
await writeFile(new URL('../dist/_redirects', import.meta.url), `${redirects.join('\n')}\n`)
