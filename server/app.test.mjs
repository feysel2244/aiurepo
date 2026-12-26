// HTTP smoke test using a stub pool; the README covers real MySQL verification.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { createApp } from './app.mjs'
import { createArchivePool } from './db/pool.mjs'
import jwt from 'jsonwebtoken'
import { storeFiles } from './services/files.mjs'

test('serves the SPA and distinguishes readiness from unknown API routes', async t => {
  let reachable = true
  const pool = { async query({ sql }) {
    assert.match(sql, /FROM faculties/)
    if (!reachable) throw new Error('Internal connection details')
  } }
  const clientDir = fileURLToPath(new URL('../dist/', import.meta.url))
  const server = createApp({ clientDir, pool }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = `http://127.0.0.1:${server.address().port}`

  const health = await fetch(`${url}/api/health`)
  assert.equal(health.status, 200)
  assert.equal(health.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await health.json(), { status: 'ready', database: 'reachable' })

  reachable = false
  const unavailable = await fetch(`${url}/api/health`)
  assert.equal(unavailable.status, 503)
  assert.deepEqual(await unavailable.json(), { status: 'unavailable', database: 'unreachable' })
  assert.equal((await fetch(`${url}/api/projects`)).status, 404)
  assert.equal((await fetch(`${url}/does-not-exist`, { headers: { accept: 'text/html' } })).status, 404)
  assert.match(await (await fetch(`${url}/archive-guide`)).text(), /<title>repoaiu<\/title>/)
  for (const route of ['/collections?group=faculty&q=computing', '/preview/collections?group=course&faculty=computing', '/about', '/contact', '/terms', '/privacy']) {
    const page = await fetch(`${url}${route}`)
    assert.equal(page.status, 200, route)
    assert.match(await page.text(), /<title>repoaiu<\/title>/)
  }
})

test('rejects database administrator and root URLs', () => {
  for (const user of ['root', 'archive_admin', 'archive_reporting']) {
    assert.throws(() => createArchivePool(`mysql://${user}:test@localhost/aiu_archive`), /archive_app/)
  }
})

test('keyword search keeps faculty and course scopes on published results and counts', async t => {
  const secret = 'test-only-session-secret-that-is-not-used-for-deployment'
  const token = jwt.sign({}, secret, { jwtid:'session-id', subject:'12', algorithm:'HS256', issuer:'aiu-archive', audience:'archive-web' })
  const scopedQueries = []
  const pool = { async execute(sql, params) {
    if (sql.includes('JOIN tokens')) return [[{ id:'12', role:'student' }]]
    scopedQueries.push({ sql, params })
    return sql.includes('COUNT(*) total') ? [[{ total:1 }]] : [[{ id:'7', title:'Library discovery', summary:'A sample project' }]]
  } }
  const archive = { domain:'archive.test', origin:'http://localhost:3000', secret, secure:false, uploadDir:'server/uploads' }
  const clientDir = fileURLToPath(new URL('../dist/', import.meta.url))
  const server = createApp({ pool, clientDir, archive }).listen(0, '127.0.0.1')
  await once(server,'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))

  for (const [kind, column] of [['faculty','fa.id'], ['course','p.course_id']]) {
    scopedQueries.length = 0
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/projects?${kind}=23&q=library`, { headers:{ cookie:`aiu-dev=${token}` } })
    assert.equal(res.status, 200)
    assert.equal((await res.json()).total, 1)
    assert.equal(scopedQueries.length, 2)
    for (const { sql, params } of scopedQueries) {
      assert.ok(sql.includes(`${column}=?`))
      assert.ok(sql.includes("p.status='published'"))
      assert.ok(sql.includes('LOCATE(?,c.code)'))
      assert.ok(sql.includes('LOCATE(?,fa.name)'))
      assert.equal((sql.match(/\?/g) ?? []).length, params.length)
      assert.ok(params.includes('23'))
    }
  }
})

test('rejects outside registration and checks session, origin, project, file, and review permissions', async t => {
  const origin = 'http://localhost:3000'
  const secret = 'test-only-session-secret-that-is-not-used-for-deployment'
  const token = jwt.sign({}, secret, { jwtid:'session-id', subject:'12', algorithm:'HS256', issuer:'aiu-archive', audience:'archive-web' })
  let role = 'student'
  let calls = 0
  const pool = { async execute(sql) {
    calls++
    if (sql.includes('JOIN tokens')) return [[{ id:'12',role }]]
    if (sql.includes('SELECT * FROM projects')) return [[{ id:'7',owner_id:'3',status:'pending' }]]
    if (sql.includes('SELECT id FROM project_authors')) return [[{ id:'17' }]]
    if (sql.includes('FROM files f')) return [[{ id:'7',owner_id:'3',status:'published',visible:0 }]]
    throw new Error('Unexpected query')
  } }
  const archive = { domain:'archive.test', origin, secret, secure:false, uploadDir:'server/uploads' }
  const clientDir = fileURLToPath(new URL('../dist/', import.meta.url))
  const server = createApp({ pool, clientDir, archive }).listen(0, '127.0.0.1')
  await once(server,'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}/api`
  const post = (route, body, headers = {}) => fetch(base+route, { method:'POST', headers:{ 'Content-Type':'application/json',...headers }, body:JSON.stringify(body) })
  assert.equal((await post('/auth/register',{ name:'Fixture',email:'name@outside.test',password:'long test password' })).status,400)
  assert.equal(calls,0)
  assert.equal((await fetch(base+'/projects/7')).status,401)
  const cookie = `aiu-dev=${token}`
  assert.equal((await post('/projects/7/submit',{}, { cookie,origin:'https://outside.test' })).status,403)
  assert.equal((await fetch(base+'/projects/7',{ headers:{ cookie } })).status,404)
  assert.equal((await fetch(base+'/files/7',{ headers:{ cookie } })).status,404)
  role = 'reviewer'
  const checks = Object.fromEntries(['complete','consent','privacy','citations','release','safety'].map(field => [field,true]))
  // A coauthor cannot open the case; flags use the same guard as decisions.
  assert.equal((await fetch(base+'/reviews/7/flags',{ headers:{ cookie } })).status,404)
  assert.equal((await post('/reviews/7',{ decision:'approve',checklist:{ ...checks,safety:false } },{ cookie,origin })).status,400)
})

test('registration stores an active faculty without requiring a course or personalizing suggestions', async t => {
  const origin = 'http://localhost:3000'
  const secret = 'test-only-session-secret-that-is-not-used-for-deployment'
  const token = jwt.sign({}, secret, { jwtid:'session-id', subject:'12', algorithm:'HS256', issuer:'aiu-archive', audience:'archive-web' })
  const headers = { cookie:`aiu-dev=${token}`, origin, 'Content-Type':'application/json' }
  const orderedQueries = []
  const writes = []
  const db = {
    async execute(sql, params) {
      if (sql.includes('JOIN tokens')) {
        assert.match(sql, /COALESCE\(c\.faculty_id,u\.faculty_id\)/)
        return [[{ id:'12', role:'student', course_id:'45',course_name:'Databases', faculty_id:'23', faculty_name:'Computing' }]]
      }
      if (sql.includes('SELECT id,name FROM faculties')) {
        assert.match(sql, /WHERE archived_at IS NULL/)
        return [[{ id:'23',name:'Computing' }]]
      }
      if (sql.includes('FROM faculties') && sql.includes('LOCK IN SHARE MODE')) {
        assert.match(sql, /archived_at IS NULL/)
        return [params[0] === '23' ? [{ id:'23' }] : []]
      }
      if (sql.includes('LOCK IN SHARE MODE')) return [params[0] === '45' ? [{ id:'45' }] : []]
      if (sql.includes('INTO users') || sql.startsWith('UPDATE users')) { writes.push({ sql, params }); return [{ affectedRows:1 }] }
      if (sql.includes('SELECT id,email FROM users')) return [[]] // No email is dispatched by the mock.
      if (sql.includes('LOCATE(')) {
        orderedQueries.push({ sql, params })
        return sql.includes('p.title value') ? [[{ id:'9',value:'Library board' }, { id:'8',value:'Library survey' }]] : [[]]
      }
      throw new Error('Unexpected test query')
    },
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
  }
  const pool = { execute: db.execute, getConnection: async () => db }
  const archive = { domain:'archive.test',origin,secret,secure:false,uploadDir:'server/uploads',smtp:'127.0.0.1',smtpPort:1025,smtpFrom:'archive@archive.test' }
  const clientDir = fileURLToPath(new URL('../dist/', import.meta.url))
  const server = createApp({ pool, clientDir, archive }).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}/api`

  const options = await fetch(`${base}/auth/faculties`)
  assert.deepEqual(await options.json(), [{ id:'23',name:'Computing' }])
  const register = faculty => fetch(`${base}/auth/register`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ name:'Fixture', email:'student@archive.test', password:'example test password',faculty }) })
  assert.equal((await register(undefined)).status, 400)
  assert.equal((await register('99')).status, 400)
  assert.equal(writes.length, 0)
  assert.equal((await register('23')).status, 201)
  assert.equal(writes[0].params[3], '23')
  assert.match(writes[0].sql, /faculty_id/)
  assert.doesNotMatch(writes[0].sql, /course_id/)
  const update = await fetch(`${base}/auth/course`, { method:'PATCH', headers, body:JSON.stringify({ course:'45' }) })
  assert.equal(update.status, 200)
  assert.deepEqual(writes[1].params, ['45','12'])
  const session = await fetch(`${base}/auth/session`, { headers })
  assert.equal((await session.json()).user.faculty_name, 'Computing')
  const response = await fetch(`${base}/suggestions?q=library`, { headers })
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).titles.map(item => item.id), ['9','8'])
  assert.equal(orderedQueries.length, 4)
  for (const { sql, params } of orderedQueries) {
    assert.ok(params.every(value => value === 'library'))
    assert.equal((sql.match(/\?/g) ?? []).length, params.length)
    assert.doesNotMatch(sql, /preferred|WHERE[^]*faculty_id\s*=\s*\?/i)
  }
})

test('blocks unsupported and mismatched file types before any scan or write', async () => {
  const store = storeFiles({ uploadDir:'server/uploads' }, fileURLToPath(new URL('../dist/', import.meta.url)))
  await assert.rejects(store.save({ originalname:'test.exe',buffer:Buffer.from('%PDF-') }), /Only valid/)
  await assert.rejects(store.save({ originalname:'test.pdf',buffer:Buffer.from('not a PDF') }), /Only valid/)
})
