import { readEvents, StreamError } from './stream'
import type { ChargesData, DefenceData, TrialEvent, VerdictData } from './types'

export class ApiError extends Error {
  code: string
  status: number
  retryAfter?: number
  constructor(code: string, message: string, status = 0, retryAfter?: number) {
    super(message)
    this.code = code
    this.status = status
    this.retryAfter = retryAfter
  }
}

const KINDS = new Set(['charges', 'defence', 'verdict', 'done', 'error'])

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

async function refusal(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => null)
  const header = Number(response.headers.get('Retry-After'))
  const retryAfter = body?.error?.retry_after ?? body?.retry_after ?? (header > 0 ? header : undefined)
  return new ApiError(
    body?.error?.code ?? 'unavailable',
    body?.error?.message ?? 'Something broke on our side. Try again in a minute.',
    response.status,
    retryAfter,
  )
}

/**
 * Puts code on trial and yields each event as it arrives. Throws ApiError when the court refuses
 * the case, can't be reached, or the stream ends before the trial does. Aborting just stops.
 */
export async function* streamTrial(code: string, language: string, signal?: AbortSignal): AsyncGenerator<TrialEvent> {
  let response: Response
  try {
    response = await fetch('/api/trials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({ code, language }),
      signal,
    })
  } catch (error) {
    if (isAbort(error)) throw error
    throw new ApiError('offline', 'The court can’t be reached. Check your connection and try again.')
  }
  if (!response.ok || !response.body) throw await refusal(response)

  let finished = false
  try {
    for await (const raw of readEvents(response.body)) {
      if (!KINDS.has(raw.event)) continue
      let data: unknown
      try {
        data = JSON.parse(raw.data)
      } catch {
        throw new StreamError('bad_event', 'The court sent something unreadable.')
      }
      const event = { type: raw.event, data } as TrialEvent
      if (event.type === 'done' || event.type === 'error') finished = true
      yield event
    }
  } catch (error) {
    if (isAbort(error)) throw error
    if (error instanceof StreamError) throw new ApiError(error.code, error.message)
    throw new ApiError('closed', 'The connection dropped before the trial ended.')
  }
  if (!finished) throw new ApiError('closed', 'The connection dropped before the trial ended.')
}

export interface SharePayload {
  code: string
  language: string
  charges: ChargesData
  defence: DefenceData | null
  verdict: VerdictData
  token: string
}

/** Makes a finished trial public. There is no undo. */
export async function shareCase(payload: SharePayload, signal?: AbortSignal): Promise<{ id: string; url: string }> {
  let response: Response
  try {
    response = await fetch('/api/cases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })
  } catch (error) {
    if (isAbort(error)) throw error
    throw new ApiError('offline', 'The court can’t be reached. Check your connection and try again.')
  }
  if (!response.ok) throw await refusal(response)
  const body = await response.json().catch(() => null)
  if (!body?.url) throw new ApiError('unavailable', 'Something broke on our side. Try again in a minute.')
  return body
}

export { isAbort }
