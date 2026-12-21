import type { ChargesData, DefenceData, VerdictData } from './types'

export type Phase = 'idle' | 'starting' | 'streaming' | 'done' | 'error' | 'limited'

export interface Problem {
  code: string
  message: string
}

export interface State {
  phase: Phase
  code: string
  language: string
  /** What was actually put on trial. The editor may change after the trial starts, but not during it. */
  tried: string
  charges: ChargesData | null
  defence: DefenceData | null
  verdict: VerdictData | null
  token: string | null
  /** A problem with the code itself, shown under the editor. */
  inputError: Problem | null
  /** Why the trial stopped early. Whatever arrived before it stays on screen. */
  error: Problem | null
  limited: (Problem & { retryAfter?: number }) | null
}

export type Action =
  | { type: 'edit'; code: string }
  | { type: 'language'; language: string }
  | { type: 'sample'; code: string; language: string }
  | { type: 'start' }
  | { type: 'charges'; data: ChargesData }
  | { type: 'defence'; data: DefenceData }
  | { type: 'verdict'; data: VerdictData }
  | { type: 'done'; token: string }
  | { type: 'failed'; error: Problem }
  | { type: 'rejected'; error: Problem }
  | { type: 'limited'; error: Problem; retryAfter?: number }
  | { type: 'reset' }

const empty = {
  charges: null,
  defence: null,
  verdict: null,
  token: null,
  error: null,
  limited: null,
  inputError: null,
}

export const initial: State = { phase: 'idle', code: '', language: 'python', tried: '', ...empty }

/** True while a trial is on screen or under way, so the editor is read-only. */
export const isOnTrial = (s: State) => ['starting', 'streaming', 'done', 'error'].includes(s.phase)

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'edit':
      // Editing after a trial is "Edit the code": the old trial no longer describes the code.
      return { ...state, ...empty, phase: 'idle', code: action.code, tried: '' }
    case 'language':
      return { ...state, language: action.language, inputError: null }
    case 'sample':
      return { ...state, ...empty, phase: 'idle', code: action.code, language: action.language, tried: '' }
    case 'start':
      return { ...state, ...empty, phase: 'starting', tried: state.code }
    case 'charges':
      return { ...state, phase: 'streaming', charges: action.data }
    case 'defence':
      return { ...state, phase: 'streaming', defence: action.data }
    case 'verdict':
      return { ...state, phase: 'streaming', verdict: action.data }
    case 'done':
      return { ...state, phase: 'done', token: action.token }
    case 'failed':
      return { ...state, phase: 'error', error: { code: action.error.code, message: action.error.message } }
    case 'rejected':
      // The code was refused before any court sat, so the visitor is back at the editor.
      return { ...state, ...empty, phase: 'idle', tried: '', inputError: { code: action.error.code, message: action.error.message } }
    case 'limited':
      // Copied field by field: an Error's message doesn't survive being spread into a new object.
      return {
        ...state,
        ...empty,
        phase: 'limited',
        limited: { code: action.error.code, message: action.error.message, retryAfter: action.retryAfter },
      }
    case 'reset':
      return { ...state, ...empty, phase: 'idle', tried: '' }
  }
}
