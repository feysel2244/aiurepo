// Backfill embeddings for published metadata only; safe to rerun.
import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import { createArchivePool } from '../db/pool.mjs'
import { rows } from '../routes/core.mjs'
import { geminiAI } from '../services/ai.mjs'

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) })
const pool = createArchivePool(process.env.DATABASE_URL)
const ai = geminiAI({ geminiApiKey:process.env.GEMINI_API_KEY, geminiEmbeddingModel:process.env.GEMINI_EMBEDDING_MODEL })
try {
  let cursor = '0', stored = 0
  while (true) {
    const list = await rows(pool, "SELECT id,title,summary FROM projects WHERE status='published' AND id>? ORDER BY id LIMIT 50", [cursor])
    if (!list.length) break
    for (const item of list) {
      const vector = await ai.vector(`${item.title}\n${item.summary}`, 'RETRIEVAL_DOCUMENT')
      if (!vector) throw new Error('Gemini embedding request failed. No unpublished projects were sent.')
      const value = JSON.stringify(vector)
      await rows(pool, `INSERT INTO embeddings (project_id,model,vector)
        SELECT id,?,? FROM projects WHERE id=? AND status='published'
        ON DUPLICATE KEY UPDATE vector=?`, [process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001', value, item.id, value])
      cursor = item.id
      stored++
    }
  }
  console.log(`Processed ${stored} published projects.`)
} finally { await pool.end() }
