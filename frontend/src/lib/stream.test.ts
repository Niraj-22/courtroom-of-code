import { expect, test } from 'vitest'
import { readEvents, type RawEvent } from './stream'

const encoder = new TextEncoder()

function bodyOf(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk)
      controller.close()
    },
  })
}

async function collect(chunks: Uint8Array[]): Promise<RawEvent[]> {
  const out: RawEvent[] = []
  for await (const event of readEvents(bodyOf(chunks))) out.push(event)
  return out
}

const text = (s: string) => [encoder.encode(s)]

const STREAM =
  ': keep-alive\n\n' +
  'event: charges\ndata: {"opening":"Hear ye","charges":[]}\n\n' +
  'event: verdict\ndata: {"summary":"Café closed, naïve code ✓"}\n\n' +
  'event: done\ndata: {"token":"t"}\n\n'

const EXPECTED: RawEvent[] = [
  { event: 'charges', data: '{"opening":"Hear ye","charges":[]}' },
  { event: 'verdict', data: '{"summary":"Café closed, naïve code ✓"}' },
  { event: 'done', data: '{"token":"t"}' },
]

test('reads whole events from one chunk', async () => {
  expect(await collect(text(STREAM))).toEqual(EXPECTED)
})

test('gives the same events however the bytes are split, one split at a time', async () => {
  const bytes = encoder.encode(STREAM)
  for (let cut = 1; cut < bytes.length; cut++) {
    expect(await collect([bytes.slice(0, cut), bytes.slice(cut)])).toEqual(EXPECTED)
  }
})

test('gives the same events when every byte arrives alone, which splits multi-byte characters', async () => {
  const bytes = encoder.encode(STREAM)
  expect(await collect(Array.from(bytes, (b) => Uint8Array.of(b)))).toEqual(EXPECTED)
})

test('handles CRLF line endings, including a split between the CR and the LF', async () => {
  const crlf = STREAM.replaceAll('\n', '\r\n')
  const bytes = encoder.encode(crlf)
  expect(await collect([bytes])).toEqual(EXPECTED)
  for (let cut = 1; cut < bytes.length; cut++)
    expect(await collect([bytes.slice(0, cut), bytes.slice(cut)])).toEqual(EXPECTED)
})

test('ignores comments and unknown fields, and joins multi-line data', async () => {
  const events = await collect(text('id: 7\nretry: 100\nevent: x\ndata: one\ndata: two\n\n: hi\n\n'))
  expect(events).toEqual([{ event: 'x', data: 'one\ntwo' }])
})

test('an event with no event name is a message, and a space after the colon is optional', async () => {
  expect(await collect(text('data:a\n\ndata: b\n\n'))).toEqual([
    { event: 'message', data: 'a' },
    { event: 'message', data: 'b' },
  ])
})

test('the last event counts even without its closing blank line', async () => {
  expect(await collect(text('event: done\ndata: {}'))).toEqual([{ event: 'done', data: '{}' }])
})

test('events with no data are skipped', async () => {
  expect(await collect(text('event: nothing\n\n'))).toEqual([])
})

test('an empty stream gives no events and does not hang', async () => {
  expect(await collect([])).toEqual([])
})

test('an event waits until its blank line arrives', async () => {
  const seen: string[] = []
  let release!: () => void
  const gate = new Promise<void>((r) => (release = r))
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(encoder.encode('event: a\ndata: 1\n\n'))
      await gate
      controller.enqueue(encoder.encode('event: b\ndata: 2\n\n'))
      controller.close()
    },
  })
  const reading = (async () => {
    for await (const event of readEvents(body)) seen.push(event.event)
  })()
  await new Promise((r) => setTimeout(r, 20))
  expect(seen).toEqual(['a'])
  release()
  await reading
  expect(seen).toEqual(['a', 'b'])
})
