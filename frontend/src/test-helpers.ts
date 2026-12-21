import { vi } from 'vitest'
import samples from './samples.json'
import type { ChargesData, DefenceData, VerdictData } from './lib/types'

const encoder = new TextEncoder()

export const SEARCH_BOX = samples[0]
export const TIDY = samples[3]

export const CHARGES: ChargesData = {
  opening: 'Members of the jury, behold this query.',
  charges: [
    { number: 1, line: 14, quote: 'SELECT id, email FROM users', issue: 'User input is glued into the SQL.', severity: 'high' },
    { number: 2, line: 20, quote: 'debug=True', issue: 'Debug mode is on for a public host.', severity: 'medium' },
  ],
}
export const DEFENCE: DefenceData = {
  opening: 'My client built a search box, not a vault.',
  answers: [
    { charge: 1, argument: 'It is an internal tool.', concede: true },
    { charge: 2, argument: 'A prototype convenience.', concede: false },
  ],
}
export const VERDICT: VerdictData = {
  summary: 'Guilty on both counts. Parameterise it.',
  verdict: 'guilty_with_fixes',
  rulings: [
    { charge: 1, guilty: true, severity: 'high', reason: 'Input reaches the query.' },
    { charge: 2, guilty: false, severity: 'low', reason: 'Minor on its own.' },
  ],
  edits: [{ start_line: 14, end_line: 14, replacement: '    cur = db().execute("... = ?", (name,))' }],
  patched_code: 'patched code here',
  diff: ['--- original', '+++ patched', '@@ -14,1 +14,1 @@', '-    cur = old()', '+    cur = db().execute("... = ?", (name,))'].join('\n'),
}
export const NO_CHARGES: ChargesData = { opening: 'Nothing to see.', charges: [] }
export const ACQUITTAL: VerdictData = { summary: 'Nothing to answer. Not guilty.', verdict: 'not_guilty', rulings: [], edits: [], patched_code: null, diff: null }
export const TOKEN = '2026-12-21.testtoken'

/** A trial whose events arrive when the test says so, so each state can be looked at. */
export function controlledTrial() {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) })
  return {
    response: new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    send: (event: string, data: unknown) =>
      controller.enqueue(encoder.encode(`: keep-alive\n\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`)),
    close: () => controller.close(),
  }
}

export const jsonResponse = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

/** Answers /api/trials with `trial` and /api/cases with `share`, and records what was asked. */
export function stubServer({ trial, share }: { trial?: () => Response | Promise<Response>; share?: () => Response } = {}) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/trials') {
      if (!trial) throw new Error('no trial stubbed')
      return trial()
    }
    if (url === '/api/cases') return share ? share() : jsonResponse(200, { id: 'abc', url: 'https://site.test/c/abc' })
    throw new Error(`unexpected request ${url}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** The JSON body of the nth request to a path. */
export function bodyOf(fetchMock: ReturnType<typeof stubServer>, path: string, n = 0) {
  const call = fetchMock.mock.calls.filter(([url]) => url === path)[n] as unknown as [string, RequestInit]
  return JSON.parse(call[1].body as string)
}
