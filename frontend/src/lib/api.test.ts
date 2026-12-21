import { afterEach, expect, test, vi } from 'vitest'
import { ApiError, shareCase, streamTrial } from './api'
import type { TrialEvent } from './types'

const encoder = new TextEncoder()

function sse(...events: [string, unknown][]): string {
  return events.map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`).join('')
}

function streamOf(text: string, { split = 0 } = {}): Response {
  const bytes = encoder.encode(text)
  const chunks = split ? [bytes.slice(0, split), bytes.slice(split)] : [bytes]
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk)
      controller.close()
    },
  })
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

const fetchReturns = (...responses: (Response | Error)[]) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      const next = responses.shift()!
      if (next instanceof Error) throw next
      return next
    }),
  )

async function run(code = 'x = 1'): Promise<TrialEvent[]> {
  const out: TrialEvent[] = []
  for await (const event of streamTrial(code, 'python')) out.push(event)
  return out
}

afterEach(() => vi.unstubAllGlobals())

const CHARGES = { opening: 'o', charges: [] }
const DONE = { token: '2026-12-21.abc' }

test('posts the code and language, and yields each event as it comes', async () => {
  fetchReturns(streamOf(sse(['charges', CHARGES], ['done', DONE])))
  expect(await run('print(1)')).toEqual([
    { type: 'charges', data: CHARGES },
    { type: 'done', data: DONE },
  ])
  const [url, init] = vi.mocked(fetch).mock.calls[0]
  expect(url).toBe('/api/trials')
  expect(JSON.parse(init!.body as string)).toEqual({ code: 'print(1)', language: 'python' })
})

test('copes with the stream split anywhere, even inside a character', async () => {
  const text = sse(['charges', { opening: 'café ✓', charges: [] }], ['done', DONE])
  for (const split of [3, 20, text.indexOf('é') + 1, text.length - 4]) {
    fetchReturns(streamOf(text, { split }))
    expect((await run()).map((e) => e.type)).toEqual(['charges', 'done'])
  }
})

test('ignores events it does not know, and keep-alive comments', async () => {
  fetchReturns(streamOf(`: keep-alive\n\nevent: surprise\ndata: {}\n\n${sse(['done', DONE])}`))
  expect((await run()).map((e) => e.type)).toEqual(['done'])
})

test('an error event ends the stream cleanly, so nothing is thrown', async () => {
  fetchReturns(streamOf(sse(['charges', CHARGES], ['error', { code: 'busy', message: 'm' }])))
  const events = await run()
  expect(events.map((e) => e.type)).toEqual(['charges', 'error'])
})

test('refusals come back as errors with their code and message', async () => {
  fetchReturns(json(422, { error: { code: 'too_long', message: 'Too long.' } }))
  await expect(run()).rejects.toMatchObject({ code: 'too_long', message: 'Too long.', status: 422 })
})

test('a busy court says how long to wait, from the body or the header', async () => {
  fetchReturns(json(429, { error: { code: 'court_busy', message: 'm', retry_after: 23 } }))
  await expect(run()).rejects.toMatchObject({ code: 'court_busy', status: 429, retryAfter: 23 })
  fetchReturns(json(429, { error: { code: 'court_busy', message: 'm' } }, { 'Retry-After': '9' }))
  await expect(run()).rejects.toMatchObject({ retryAfter: 9 })
})

test('a crash page instead of JSON is still a readable message', async () => {
  fetchReturns(new Response('<html>Server Error</html>', { status: 500 }))
  const error = await run().catch((e) => e)
  expect(error).toBeInstanceOf(ApiError)
  expect(error.message).not.toMatch(/JSON|html/i)
})

test('being offline is its own error', async () => {
  fetchReturns(new TypeError('Failed to fetch'))
  await expect(run()).rejects.toMatchObject({ code: 'offline' })
})

test('a stream that ends before done or error is an error, and what arrived was already yielded', async () => {
  fetchReturns(streamOf(sse(['charges', CHARGES])))
  const seen: string[] = []
  const error = await (async () => {
    try {
      for await (const event of streamTrial('x', 'python')) seen.push(event.type)
    } catch (e) {
      return e
    }
  })()
  expect(seen).toEqual(['charges'])
  expect(error).toMatchObject({ code: 'closed' })
})

test('an event with unreadable data is an error', async () => {
  fetchReturns(streamOf('event: charges\ndata: {not json\n\n'))
  await expect(run()).rejects.toMatchObject({ code: 'bad_event' })
})

test('aborting stops quietly with an AbortError, not an API error', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new DOMException('stop', 'AbortError'))))
  await expect(run()).rejects.toMatchObject({ name: 'AbortError' })
})

test('sharing posts the trial and returns the link', async () => {
  fetchReturns(json(200, { id: 'abc', url: 'https://site/c/abc' }))
  const payload = { code: 'x', language: 'python', charges: CHARGES, defence: null, verdict: {} as never, token: 't' }
  expect(await shareCase(payload)).toEqual({ id: 'abc', url: 'https://site/c/abc' })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/cases')
})

test('a refused share explains why', async () => {
  fetchReturns(json(403, { error: { code: 'bad_token', message: 'No.' } }))
  await expect(shareCase({} as never)).rejects.toMatchObject({ code: 'bad_token', status: 403 })
})
