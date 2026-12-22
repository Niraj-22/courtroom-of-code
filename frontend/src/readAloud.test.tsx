import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { PROFILES } from './lib/speech'
import { CHARGES, controlledTrial, DEFENCE, SEARCH_BOX, stubServer, TOKEN, VERDICT } from './test-helpers'

vi.mock('./figures/Gavel', () => ({ Gavel: () => null }))

class Utterance {
  text: string
  pitch = 1
  rate = 1
  lang = ''
  voice: unknown = null
  constructor(text: string) {
    this.text = text
  }
}

let synth: { speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn>; getVoices: () => unknown[] }
const spoken = () => synth.speak.mock.calls.map(([u]) => u as Utterance)

beforeEach(() => {
  sessionStorage.clear()
  synth = { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [] }
  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function trialOf() {
  const trial = controlledTrial()
  stubServer({ trial: () => trial.response })
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(SEARCH_BOX.title) }))
  await userEvent.click(screen.getByRole('button', { name: 'Put it on trial' }))
  return trial
}

test('the switch is off by default, and a trial stays silent', async () => {
  render(<App />)
  const toggle = screen.getByRole('switch', { name: 'Read aloud' }) as HTMLInputElement
  expect(toggle.getAttribute('aria-checked')).toBe('false')
  const trial = await trialOf()
  trial.send('charges', CHARGES)
  await screen.findByText(CHARGES.opening)
  expect(synth.speak).not.toHaveBeenCalled()
})

test('with it on, each speech is read in its own voice as it arrives', async () => {
  render(<App />)
  await userEvent.click(screen.getByRole('switch', { name: 'Read aloud' }))
  const trial = await trialOf()

  trial.send('charges', CHARGES)
  await screen.findByText(CHARGES.opening)
  trial.send('defence', DEFENCE)
  await screen.findByText(DEFENCE.opening)
  trial.send('verdict', VERDICT)
  await screen.findByText('Guilty with fixes')

  const [prosecutor, defence, judge] = spoken()
  expect(spoken()).toHaveLength(3)
  expect(prosecutor.text).toContain(CHARGES.opening)
  expect(prosecutor.text).toContain('Charge 1, line 14')
  expect(defence.text).toContain('conceded')
  expect(judge.text).toContain('Guilty, with fixes.')
  expect([prosecutor.pitch, defence.pitch, judge.pitch]).toEqual([PROFILES.prosecutor.pitch, PROFILES.defence.pitch, PROFILES.judge.pitch])
  expect(new Set([prosecutor.pitch, defence.pitch, judge.pitch]).size).toBe(3)
})

test('the choice is remembered for the tab', async () => {
  const first = render(<App />)
  await userEvent.click(screen.getByRole('switch', { name: 'Read aloud' }))
  first.unmount()
  render(<App />)
  expect(screen.getByRole('switch', { name: 'Read aloud' }).getAttribute('aria-checked')).toBe('true')
})

test('turning it off, or starting a new trial, stops what is being said', async () => {
  render(<App />)
  const toggle = screen.getByRole('switch', { name: 'Read aloud' })
  await userEvent.click(toggle)
  const trial = await trialOf()
  trial.send('charges', CHARGES)
  await screen.findByText(CHARGES.opening)
  synth.cancel.mockClear()
  await userEvent.click(toggle)
  expect(synth.cancel).toHaveBeenCalled()

  await userEvent.click(toggle)
  synth.cancel.mockClear()
  await userEvent.click(screen.getByRole('button', { name: 'Edit the code' }))
  expect(synth.cancel).toHaveBeenCalled()
})

test('without speech support the switch is simply not offered', () => {
  vi.stubGlobal('speechSynthesis', undefined)
  delete (window as unknown as Record<string, unknown>).speechSynthesis
  render(<App />)
  expect(screen.queryByRole('switch', { name: 'Read aloud' })).toBeNull()
})

test('a finished trial that was never read aloud stays quiet when the switch is turned on later', async () => {
  render(<App />)
  const trial = await trialOf()
  trial.send('charges', CHARGES)
  trial.send('defence', DEFENCE)
  trial.send('verdict', VERDICT)
  trial.send('done', { token: TOKEN })
  await screen.findByText('Guilty with fixes')
  await userEvent.click(screen.getByRole('switch', { name: 'Read aloud' }))
  expect(synth.speak).not.toHaveBeenCalled()
})
