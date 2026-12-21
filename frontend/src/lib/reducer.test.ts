import { expect, test } from 'vitest'
import { initial, isOnTrial, reducer, type Action, type State } from './reducer'
import type { ChargesData, DefenceData, VerdictData } from './types'

const charges: ChargesData = { opening: 'o', charges: [] }
const defence: DefenceData = { opening: 'd', answers: [] }
const verdict: VerdictData = { summary: 's', verdict: 'guilty', rulings: [], edits: [], patched_code: null, diff: null }

const run = (...actions: Action[]): State => actions.reduce(reducer, initial)
const withCode = run({ type: 'edit', code: 'x = 1' })

test('starts idle and empty', () => {
  expect(initial.phase).toBe('idle')
  expect(isOnTrial(initial)).toBe(false)
})

test('a trial moves idle, starting, streaming, done, keeping every speech', () => {
  let s = reducer(withCode, { type: 'start' })
  expect(s.phase).toBe('starting')
  expect(s.tried).toBe('x = 1')
  s = reducer(s, { type: 'charges', data: charges })
  expect(s.phase).toBe('streaming')
  s = reducer(s, { type: 'defence', data: defence })
  s = reducer(s, { type: 'verdict', data: verdict })
  s = reducer(s, { type: 'done', token: 'tok' })
  expect(s).toMatchObject({ phase: 'done', token: 'tok', charges, defence, verdict })
  expect(isOnTrial(s)).toBe(true)
})

test('starting again clears the last trial', () => {
  const finished = run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'charges', data: charges }, { type: 'done', token: 't' })
  const again = reducer(finished, { type: 'start' })
  expect(again).toMatchObject({ phase: 'starting', charges: null, token: null })
})

test('a failure midway keeps what was already said', () => {
  const s = run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'charges', data: charges }, { type: 'failed', error: { code: 'busy', message: 'm' } })
  expect(s).toMatchObject({ phase: 'error', charges, error: { code: 'busy' } })
  expect(isOnTrial(s)).toBe(true)
})

test('refused code sends the visitor back to the editor with a message', () => {
  const s = run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'rejected', error: { code: 'too_long', message: 'long' } })
  expect(s).toMatchObject({ phase: 'idle', inputError: { code: 'too_long' }, code: 'a' })
  expect(isOnTrial(s)).toBe(false)
})

test('a limit keeps the code and shows when to come back', () => {
  const s = run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'limited', error: { code: 'court_busy', message: 'm' }, retryAfter: 23 })
  expect(s).toMatchObject({ phase: 'limited', code: 'a', limited: { code: 'court_busy', retryAfter: 23 } })
  expect(isOnTrial(s)).toBe(false)
})

test('a refusal keeps its message even when it arrives as a real Error', () => {
  const error = Object.assign(new Error('The court is full.'), { code: 'court_busy', status: 429, retryAfter: 5 })
  const limited = run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'limited', error, retryAfter: 5 })
  expect(limited.limited).toEqual({ code: 'court_busy', message: 'The court is full.', retryAfter: 5 })
  const failed = run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'failed', error })
  expect(failed.error).toEqual({ code: 'court_busy', message: 'The court is full.' })
  const rejected = run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'rejected', error })
  expect(rejected.inputError).toEqual({ code: 'court_busy', message: 'The court is full.' })
})

test('editing after a trial discards it, because it no longer describes the code', () => {
  const finished = run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'charges', data: charges }, { type: 'done', token: 't' })
  expect(reducer(finished, { type: 'edit', code: 'ab' })).toMatchObject({ phase: 'idle', charges: null, token: null, code: 'ab' })
})

test('loading a sample sets the code and language and clears the trial', () => {
  const s = run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'sample', code: 'let x', language: 'javascript' })
  expect(s).toMatchObject({ phase: 'idle', code: 'let x', language: 'javascript', charges: null })
})

test('changing the language leaves the trial alone', () => {
  const s = run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'charges', data: charges }, { type: 'language', language: 'go' })
  expect(s.charges).toBe(charges)
  expect(s.language).toBe('go')
})

test('reset returns to the editor and keeps the code', () => {
  expect(run({ type: 'edit', code: 'a' }, { type: 'start' }, { type: 'reset' })).toMatchObject({ phase: 'idle', code: 'a' })
})
