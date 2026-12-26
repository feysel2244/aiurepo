// Gemini AI for draft suggestions and published-metadata embeddings.
// Never send uploads or account fields to Gemini.
export function geminiAI(config) {
  const key = config.geminiApiKey
  const chatModel = config.geminiModel || 'gemini-3.5-flash-lite'
  const embeddingModel = config.geminiEmbeddingModel || 'gemini-embedding-001'
  const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models'

  async function request(model, method, body) {
    if (!key) return null
    try {
      const response = await fetch(`${endpoint}/${encodeURIComponent(model)}:${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      })
      return response.ok ? await response.json() : null
    } catch {
      return null
    }
  }

  return {
    async vector(input, taskType = 'RETRIEVAL_QUERY') {
      const result = await request(embeddingModel, 'embedContent', {
        content: { parts: [{ text: input.slice(0, 5000) }] },
        taskType,
        outputDimensionality: 768,
      })
      const vector = result?.embedding?.values
      return Array.isArray(vector) && vector.length && vector.every(Number.isFinite) ? vector : null
    },
    async suggestions(prompt) {
      const result = await request(chatModel, 'generateContent', {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 300, temperature: 0.2 },
      })
      const text = result?.candidates?.[0]?.content?.parts?.map(part => part.text ?? '').join('')
      try { return JSON.parse(text ?? '') } catch { return null }
    },
  }
}

export function cosine(a, b) {
  if (!Array.isArray(b) || a.length !== b.length || !b.every(Number.isFinite)) return 0
  let dot = 0, aa = 0, bb = 0
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2 }
  return aa && bb ? dot / Math.sqrt(aa * bb) : 0
}
