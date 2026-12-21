/** Reads a text/event-stream body. EventSource can't POST, so the app reads the stream itself. */

export interface RawEvent {
  event: string
  data: string
}

export class StreamError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

/** One block of lines (the text between blank lines) as an event, or null for comments and empties. */
function parseBlock(block: string): RawEvent | null {
  let event = 'message'
  const data: string[] = []
  for (const line of block.split('\n')) {
    if (!line || line.startsWith(':')) continue
    const colon = line.indexOf(':')
    const field = colon === -1 ? line : line.slice(0, colon)
    const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '')
    if (field === 'event') event = value
    else if (field === 'data') data.push(value)
  }
  return data.length ? { event, data: data.join('\n') } : null
}

/**
 * Yields events as they complete. Chunks may split anywhere: inside a line, inside a UTF-8
 * character, or between the \r and \n of a line ending.
 */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<RawEvent> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      // A trailing \r may be the first half of \r\n, so it waits for the next chunk.
      const held = !done && buffer.endsWith('\r') ? '\r' : ''
      buffer = buffer.slice(0, buffer.length - held.length).replace(/\r\n?/g, '\n')
      let end: number
      while ((end = buffer.indexOf('\n\n')) !== -1) {
        const event = parseBlock(buffer.slice(0, end))
        buffer = buffer.slice(end + 2)
        if (event) yield event
      }
      buffer += held
      if (done) {
        const last = parseBlock(buffer)
        if (last) yield last
        return
      }
    }
  } finally {
    reader.releaseLock()
  }
}
