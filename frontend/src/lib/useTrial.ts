import { useCallback, useEffect, useReducer, useRef } from 'react'
import { ApiError, isAbort, streamTrial } from './api'
import { countLines } from './lines'
import { initial, reducer } from './reducer'
import { MAX_CHARS, MAX_LINES } from './types'

const REJECTED = new Set(['empty', 'binary', 'too_long', 'too_big', 'bad_request'])

/** The trial's state, and the one place that talks to the stream. */
export function useTrial() {
  const [state, dispatch] = useReducer(reducer, initial)
  const running = useRef<AbortController | null>(null)

  const stop = useCallback(() => {
    running.current?.abort()
    running.current = null
  }, [])
  useEffect(() => stop, [stop])

  const start = useCallback(async () => {
    const code = state.code
    const lines = countLines(code)
    if (!code.trim()) return dispatch({ type: 'rejected', error: { code: 'empty', message: 'Paste some code first.' } })
    if (lines > MAX_LINES || code.length > MAX_CHARS)
      return dispatch({
        type: 'rejected',
        error: { code: 'too_long', message: `That's over ${MAX_LINES} lines. Paste the part you want judged.` },
      })

    stop()
    const controller = new AbortController()
    running.current = controller
    dispatch({ type: 'start' })
    try {
      for await (const event of streamTrial(code, state.language, controller.signal)) {
        if (controller.signal.aborted) return
        if (event.type === 'error') dispatch({ type: 'failed', error: event.data })
        else if (event.type === 'done') dispatch({ type: 'done', token: event.data.token })
        else dispatch(event)
      }
    } catch (error) {
      if (isAbort(error) || controller.signal.aborted) return
      const api = error instanceof ApiError ? error : new ApiError('unavailable', 'Something went wrong. Try again.')
      if (REJECTED.has(api.code)) dispatch({ type: 'rejected', error: api })
      else if (api.status === 429) dispatch({ type: 'limited', error: api, retryAfter: api.retryAfter })
      else dispatch({ type: 'failed', error: api })
    } finally {
      if (running.current === controller) running.current = null
    }
  }, [state.code, state.language, stop])

  const reset = useCallback(() => {
    stop()
    dispatch({ type: 'reset' })
  }, [stop])

  const edit = useCallback(
    (code: string) => {
      stop()
      dispatch({ type: 'edit', code })
    },
    [stop],
  )

  return { state, dispatch, start, reset, edit, stop }
}
