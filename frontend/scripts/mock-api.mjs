// A stand-in for the real API, for building the frontend on its own. It follows docs/api.md.
//   node scripts/mock-api.mjs            (port 8002; then run the site with API_URL=http://127.0.0.1:8002)
//
// Which trial you get depends on the code: a sample case gets its own trial, and a marker in the first
// line picks a special case. Or add ?mode=<name> to the request.
//   MOCK:busy    429 court_busy with retry_after 6        MOCK:visitor / MOCK:site   429 limits
//   MOCK:error   the stream fails after the charges       MOCK:clear   a trial with no charges
//   MOCK:empty / MOCK:long / MOCK:binary   422 refusals    MOCK:down   503
//   MOCK:slow    a long wait before the first speech
// Anything else is tried generically: the first real line gets charged.
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const PORT = Number(process.env.PORT ?? 8002)
const GAP = Number(process.env.GAP ?? 600)
const samples = JSON.parse(readFileSync(new URL('../src/samples.json', import.meta.url), 'utf8'))
const today = () => new Date().toISOString().slice(0, 10)
const shared = new Map()

const lineOf = (code, needle) => code.split('\n').findIndex((l) => l.includes(needle)) + 1

const CANNED = {
  'search-box': (code) => ({
    opening: 'Members of the jury, observe a front door left wide open to the database.',
    charges: [
      { line: lineOf(code, 'SELECT id, email'), quote: 'SELECT id, email FROM users', issue: 'The name from the URL is glued into the SQL, so anyone can run their own query.', severity: 'high' },
      { line: lineOf(code, 'debug=True'), quote: 'debug=True', issue: 'Debug mode on a public address hands attackers an interactive console.', severity: 'medium' },
    ],
    defence: { opening: 'My client built a search box, not a vault.', answers: [
      { charge: 1, argument: 'It is an internal tool and the table holds only names and emails.', concede: true },
      { charge: 2, argument: 'Debug mode is a convenience while the app is a prototype.', concede: false },
    ] },
    rulings: [
      { charge: 1, guilty: true, severity: 'high', reason: 'User input reaches the query unchanged. Being internal is no defence.' },
      { charge: 2, guilty: true, severity: 'medium', reason: 'Debug on a public host is an open invitation.' },
    ],
    summary: 'Guilty on both counts. The court orders parameters, and debug off.',
    edits: (code) => [
      { start_line: lineOf(code, 'SELECT id, email'), end_line: lineOf(code, 'SELECT id, email'), replacement: '    cur = db().execute("SELECT id, email FROM users WHERE name = ?", (name,))' },
      { start_line: lineOf(code, 'debug=True'), end_line: lineOf(code, 'debug=True'), replacement: '    app.run(host="127.0.0.1")' },
    ],
  }),
  login: (code) => ({
    opening: 'Behold a guard who keeps the key under the doormat.',
    charges: [
      { line: lineOf(code, 'const SECRET'), quote: 'SECRET = "supersecret123"', issue: 'The signing secret is written into the source, so anyone with the code can forge tokens.', severity: 'high' },
      { line: lineOf(code, 'md5'), quote: 'createHash("md5")', issue: 'MD5 is fast and broken: stolen hashes fall in seconds.', severity: 'high' },
      { line: lineOf(code, 'jwt.sign'), quote: 'jwt.sign({ id: user.id, admin: user.admin }, SECRET)', issue: 'Tokens never expire, so a leaked one works forever.', severity: 'medium' },
    ],
    defence: { opening: 'A prototype, Your Honour, with a very short deadline.', answers: [
      { charge: 1, argument: 'The value is obviously a placeholder.', concede: false },
      { charge: 2, argument: 'MD5 was the example in the tutorial.', concede: true },
      { charge: 3, argument: 'Expiry can be added later.', concede: false },
    ] },
    rulings: [
      { charge: 1, guilty: true, severity: 'high', reason: 'Placeholders have a way of reaching production.' },
      { charge: 2, guilty: true, severity: 'high', reason: 'Conceded, and rightly.' },
      { charge: 3, guilty: false, severity: 'low', reason: 'A real gap, but secondary to the first two.' },
    ],
    summary: 'Guilty on two counts, and the third is let go with a warning.',
    edits: (code) => [
      { start_line: lineOf(code, 'const SECRET'), end_line: lineOf(code, 'const SECRET'), replacement: 'const SECRET = process.env.JWT_SECRET;' },
    ],
  }),
  duplicates: (code) => ({
    opening: 'A function that does in a square what a set does in a line.',
    charges: [
      { line: lineOf(code, 'seen=[]'), quote: 'seen=[]', issue: 'A default list is shared by every call, so results leak between calls.', severity: 'high' },
      { line: lineOf(code, 'for j in range'), quote: 'for j in range(len(emails))', issue: 'Comparing every pair makes this quadratic: ten thousand signups means a hundred million checks.', severity: 'medium' },
    ],
    defence: { opening: 'It works on the list in front of it.', answers: [
      { charge: 1, argument: 'Only a caller who passes nothing is affected, and the parameter is never used.', concede: true },
      { charge: 2, argument: 'Signup lists are small today.', concede: false },
    ] },
    rulings: [
      { charge: 1, guilty: true, severity: 'high', reason: 'A mutable default is a classic trap, used or not.' },
      { charge: 2, guilty: true, severity: 'medium', reason: 'Small today is not small forever.' },
    ],
    summary: 'Guilty. Use a set and drop the stray argument.',
    edits: (code) => [
      { start_line: 1, end_line: lineOf(code, 'return duplicates'), replacement: 'def find_duplicates(emails):\n    seen, duplicates = set(), []\n    for email in emails:\n        if email in seen and email not in duplicates:\n            duplicates.append(email)\n        seen.add(email)\n    return duplicates' },
    ],
  }),
  tidy: () => ({ opening: 'The prosecution has looked hard and found nothing worth the court’s time.', charges: [] }),
}

function generic(code) {
  const lines = code.split('\n')
  const line = lines.findIndex((l) => l.trim()) + 1
  const quote = lines[line - 1].trim().slice(0, 40)
  return {
    opening: 'The prosecution will keep this brief.',
    charges: [{ line, quote, issue: 'This line does more than it admits to.', severity: 'low' }],
    defence: { opening: 'My client pleads good intentions.', answers: [{ charge: 1, argument: 'Every line has its reasons.', concede: false }] },
    rulings: [{ charge: 1, guilty: true, severity: 'low', reason: 'The court is not persuaded.' }],
    summary: 'Guilty, but only just.',
    edits: () => [],
  }
}

function unified(before, after) {
  // Longest common subsequence of lines. The files are tiny, so this is fast enough.
  const n = before.length, m = after.length
  const t = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = before[i] === after[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
  const rows = []
  let i = 0, j = 0
  while (i < n || j < m) {
    if (i < n && j < m && before[i] === after[j]) { rows.push([' ', before[i]]); i++; j++ }
    else if (i < n && (j === m || t[i + 1][j] >= t[i][j + 1])) rows.push(['-', before[i++]])
    else rows.push(['+', after[j++]])
  }
  const ctx = 2
  const keep = rows.map((_, k) => rows.slice(Math.max(0, k - ctx), k + ctx + 1).some((x) => x[0] !== ' '))
  const out = ['--- original', '+++ patched']
  let inHunk = false
  rows.forEach((r, k) => {
    if (!keep[k]) { inHunk = false; return }
    if (!inHunk) { inHunk = true; out.push(`@@ near line ${rows.slice(0, k).filter((x) => x[0] !== '+').length + 1} @@`) }
    out.push(r[0] + r[1])
  })
  return out.join('\n')
}

function applyEdits(code, edits) {
  const lines = code.split('\n')
  for (const e of [...edits].sort((x, y) => y.start_line - x.start_line)) lines.splice(e.start_line - 1, e.end_line - e.start_line + 1, ...e.replacement.split('\n'))
  return lines
}

function plan(code, mode) {
  const sample = samples.find((s) => s.code.trim() === code.trim())
  const base = sample && CANNED[sample.id] ? CANNED[sample.id](code) : generic(code)
  const events = []
  events.push(['charges', { opening: base.opening, charges: base.charges.map((c, i) => ({ number: i + 1, ...c })) }])
  if (!base.charges.length || mode === 'clear') {
    if (mode === 'clear') events[0][1].charges = []
    events.push(['verdict', { summary: 'The court finds nothing to answer. Not guilty.', verdict: 'not_guilty', rulings: [], edits: [], patched_code: null, diff: null }])
    return events
  }
  if (mode === 'error') return [...events, ['error', { code: 'busy', message: 'The court is fully booked right now. Try again in a minute.' }]]
  events.push(['defence', base.defence])
  const edits = base.edits(code)
  const patched = edits.length ? applyEdits(code, edits) : null
  const verdict = base.rulings.some((r) => r.guilty) ? (patched ? 'guilty_with_fixes' : 'guilty') : 'not_guilty'
  events.push(['verdict', {
    summary: base.summary,
    verdict,
    rulings: base.rulings,
    edits,
    patched_code: patched ? patched.join('\n') : null,
    diff: patched ? unified(code.split('\n'), patched) : null,
  }])
  return events
}

const json = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
  res.end(JSON.stringify(body))
}
const readBody = (req) => new Promise((resolve) => {
  let data = ''
  req.on('data', (c) => (data += c))
  req.on('end', () => { try { resolve(JSON.parse(data)) } catch { resolve(null) } })
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const REFUSALS = {
  busy: [429, 'court_busy', 'The court is full. Try again in a few seconds.', 6],
  visitor: [429, 'visitor_limit', 'That is the hour’s cases for you. Come back in the next hour.'],
  site: [429, 'site_limit', 'The court has heard all the day’s cases. It sits again tomorrow.'],
  down: [503, 'unavailable', 'Something broke on our side. Try again in a minute.'],
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)
  if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { status: 'ok' })
  if (req.method === 'GET' && url.pathname === '/api/ready') return json(res, 200, { ai_key: true, signing_secret: true, visitor_ip: true, assets: true, database: true })
  if (req.method === 'GET' && url.pathname.startsWith('/c/')) {
    const found = shared.get(url.pathname.slice(3))
    res.writeHead(found ? 200 : 404, { 'Content-Type': 'text/html' })
    return res.end(`<!doctype html><title>Mock case</title><h1>${found ? 'A shared case (mock page)' : 'No such case'}</h1>`)
  }

  if (req.method === 'POST' && url.pathname === '/api/trials') {
    const body = await readBody(req)
    if (!body || typeof body.code !== 'string') return json(res, 422, { error: { code: 'bad_request', message: 'Paste some code first.' } })
    const code = body.code.replace(/\r\n?/g, '\n').replace(/\n+$/, '')
    const marker = /MOCK:(\w+)/.exec(code.split('\n')[0])?.[1] ?? url.searchParams.get('mode') ?? ''
    if (!code.trim() || marker === 'empty') return json(res, 422, { error: { code: 'empty', message: 'Paste some code first.' } })
    if (marker === 'binary') return json(res, 422, { error: { code: 'binary', message: 'That doesn’t look like source code. Paste text, not a file.' } })
    if (marker === 'long' || code.split('\n').length > 150) return json(res, 422, { error: { code: 'too_long', message: 'That’s over 150 lines. Paste the part you want judged.' } })
    if (REFUSALS[marker]) {
      const [status, errCode, message, retryAfter] = REFUSALS[marker]
      return json(res, status, { error: { code: errCode, message, ...(retryAfter ? { retry_after: retryAfter } : {}) } }, retryAfter ? { 'Retry-After': String(retryAfter) } : {})
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
    let open = true
    req.on('close', () => (open = false))
    if (marker === 'slow') await sleep(4000)
    for (const [event, data] of plan(code, marker)) {
      await sleep(GAP)
      if (!open) return
      res.write(': keep-alive\n\n')
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    }
    if (open && marker !== 'error') res.write(`event: done\ndata: ${JSON.stringify({ token: `${today()}.mocktoken` })}\n\n`)
    return res.end()
  }

  if (req.method === 'POST' && url.pathname === '/api/cases') {
    const body = await readBody(req)
    if (!body || typeof body.code !== 'string' || !body.charges || !body.verdict) return json(res, 422, { error: { code: 'bad_request', message: 'That isn’t a trial.' } })
    if (typeof body.token !== 'string' || !body.token.startsWith(today()) || !body.token.endsWith('.mocktoken'))
      return json(res, 403, { error: { code: 'bad_token', message: 'That trial can’t be shared.' } })
    const id = randomUUID()
    shared.set(id, body)
    return json(res, 200, { id, url: `http://localhost:5174/c/${id}` })
  }
  json(res, 404, { error: { code: 'not_found', message: 'No such page.' } })
})

server.listen(PORT, '127.0.0.1', () => console.log(`Mock court on http://127.0.0.1:${PORT}`))
