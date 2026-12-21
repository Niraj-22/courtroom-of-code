import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import {
  ACQUITTAL, bodyOf, CHARGES, controlledTrial, DEFENCE, jsonResponse, NO_CHARGES, SEARCH_BOX, stubServer, TIDY, TOKEN, VERDICT,
} from './test-helpers'

vi.mock('./figures/Gavel', () => ({ Gavel: () => null }))

const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const editor = () => screen.getByRole('textbox', { name: 'Code to put on trial' }) as HTMLTextAreaElement

/** Starts a trial of the first sample and returns the handle that feeds the stream. */
async function startTrial() {
  const trial = controlledTrial()
  const server = stubServer({ trial: () => trial.response })
  render(<App />)
  await press(new RegExp(SEARCH_BOX.title))
  await press('Put it on trial')
  return { trial, server }
}

beforeEach(() => sessionStorage.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('starts as an empty court with the cases to pick from', () => {
  render(<App />)
  expect(screen.getByRole('heading', { level: 1, name: 'Put your code on trial.' })).toBeTruthy()
  expect(screen.getAllByRole('button', { name: /search box|login|duplicate finder|tidy helper/i })).toHaveLength(4)
  expect(screen.getByText('0 of 150 lines')).toBeTruthy()
  expect(screen.getByText('Waiting for a case to be put on trial.')).toBeTruthy()
  expect(screen.getByText(/Never paste your employer/)).toBeTruthy()
})

test('picking a case fills the editor and sets its language', async () => {
  render(<App />)
  await press(new RegExp(SEARCH_BOX.title))
  expect(editor().value).toBe(SEARCH_BOX.code)
  expect(screen.getByText('20 of 150 lines')).toBeTruthy()
  await press(/The login/)
  expect((screen.getByLabelText('Language') as HTMLSelectElement).value).toBe('javascript')
})

test('the counter turns into a warning past 150 lines', async () => {
  render(<App />)
  await userEvent.click(editor())
  await userEvent.paste('x\n'.repeat(151))
  expect(screen.getByText('151 of 150 lines').getAttribute('data-over')).not.toBeNull()
})

test('the three speeches appear one at a time as the stream delivers them', async () => {
  const { trial } = await startTrial()
  // The status appears twice on purpose: on the seat, and in the line read out to screen readers.
  expect((await screen.findAllByText('The prosecution is preparing.')).length).toBe(2)
  expect(screen.queryByText(CHARGES.opening)).toBeNull()

  trial.send('charges', CHARGES)
  expect(await screen.findByText(CHARGES.opening)).toBeTruthy()
  expect(screen.getByText('The defence is preparing.')).toBeTruthy()
  expect(screen.getByText('Waits to hear both sides.')).toBeTruthy()

  trial.send('defence', DEFENCE)
  expect(await screen.findByText(DEFENCE.opening)).toBeTruthy()
  expect(screen.getByText('The judge is preparing.')).toBeTruthy()

  trial.send('verdict', VERDICT)
  expect(await screen.findByText('Guilty with fixes')).toBeTruthy()
  expect(screen.getByText(VERDICT.summary)).toBeTruthy()
  trial.send('done', { token: TOKEN })
  trial.close()
  expect(await screen.findByRole('button', { name: 'Share this case' })).toBeTruthy()
})

test('the status line tells a screen reader who is speaking next', async () => {
  const { trial } = await startTrial()
  const live = () => screen.getAllByRole('status').map((s) => s.textContent).join(' ')
  await waitFor(() => expect(live()).toContain('The prosecution is preparing.'))
  trial.send('charges', CHARGES)
  await waitFor(() => expect(live()).toContain('The defence is preparing.'))
  trial.send('defence', DEFENCE)
  trial.send('verdict', VERDICT)
  await waitFor(() => expect(live()).toContain('Verdict: guilty, with fixes.'))
})

test('the editor goes read-only and sends exactly what was typed', async () => {
  const { server, trial } = await startTrial()
  expect(bodyOf(server, '/api/trials')).toEqual({ code: SEARCH_BOX.code, language: 'python' })
  trial.send('charges', CHARGES)
  await screen.findByText(CHARGES.opening)
  expect(screen.queryByRole('textbox', { name: 'Code to put on trial' })).toBeNull()
  expect(screen.getByRole('region', { name: 'The code on trial' })).toBeTruthy()
})

test('charged lines are marked, and a line chip points at its line', async () => {
  const { trial } = await startTrial()
  trial.send('charges', CHARGES)
  await screen.findByText(CHARGES.opening)
  const view = screen.getByRole('region', { name: 'The code on trial' })
  const row14 = view.querySelector('[data-line="14"]')!
  expect(row14.getAttribute('data-state')).toBe('charged')
  expect(row14.getAttribute('data-charge')).toBe('1')
  expect(view.querySelector('[data-line="13"]')!.getAttribute('data-state')).toBeNull()

  expect(row14.hasAttribute('data-pulse')).toBe(false)
  await userEvent.click(screen.getAllByRole('button', { name: 'line 14, show in the code' })[0])
  expect(view.querySelector('[data-line="14"]')!.hasAttribute('data-pulse')).toBe(true)
  expect(view.querySelector('[data-line="20"]')!.hasAttribute('data-pulse')).toBe(false)
})

test('pointing at a charge highlights its line, and leaving clears it', async () => {
  const { trial } = await startTrial()
  trial.send('charges', CHARGES)
  const issue = await screen.findByText(/Debug mode is on for a public host/)
  const view = screen.getByRole('region', { name: 'The code on trial' })
  await userEvent.hover(issue)
  expect(view.querySelector('[data-line="20"]')!.hasAttribute('data-active')).toBe(true)
  await userEvent.unhover(issue)
  expect(view.querySelector('[data-line="20"]')!.hasAttribute('data-active')).toBe(false)
})

test('a conceded charge is marked, and a not guilty ruling turns its line teal', async () => {
  const { trial } = await startTrial()
  trial.send('charges', CHARGES)
  trial.send('defence', DEFENCE)
  trial.send('verdict', VERDICT)
  expect(await screen.findByText('Conceded')).toBeTruthy()
  const view = screen.getByRole('region', { name: 'The code on trial' })
  await waitFor(() => expect(view.querySelector('[data-line="20"]')!.getAttribute('data-state')).toBe('acquitted'))
  expect(view.querySelector('[data-line="14"]')!.getAttribute('data-state')).toBe('charged')
})

test('the verdict shows rulings, the diff and a way to copy the fixed code', async () => {
  const { trial } = await startTrial()
  trial.send('charges', CHARGES)
  trial.send('defence', DEFENCE)
  trial.send('verdict', VERDICT)
  expect(await screen.findByText('Charge 1: guilty')).toBeTruthy()
  expect(screen.getByText('Charge 2: not guilty')).toBeTruthy()
  const diff = screen.getByRole('region', { name: "The judge's changes to the code" })
  expect(within(diff).getByText(/Removed:/)).toBeTruthy()
  expect(within(diff).getByText(/Added:/)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Copy fixed code' })).toBeTruthy()
})

test('a trial with no charges goes straight to a verdict, with no defence', async () => {
  const trial = controlledTrial()
  stubServer({ trial: () => trial.response })
  render(<App />)
  await press(new RegExp(TIDY.title))
  await press('Put it on trial')
  trial.send('charges', NO_CHARGES)
  trial.send('verdict', ACQUITTAL)
  trial.send('done', { token: TOKEN })
  expect(await screen.findByText('Not guilty')).toBeTruthy()
  expect(screen.getByText('No charges, so no defence is needed.')).toBeTruthy()
  expect(screen.getByText('The prosecution brings no charges.')).toBeTruthy()
  expect(screen.queryByText('Copy fixed code')).toBeNull()
})

test('Edit the code takes the trial down and gives the editor back with the same code', async () => {
  const { trial } = await startTrial()
  trial.send('charges', CHARGES)
  await screen.findByText(CHARGES.opening)
  await press('Edit the code')
  expect(editor().value).toBe(SEARCH_BOX.code)
  expect(screen.queryByText(CHARGES.opening)).toBeNull()
  expect(screen.getByText('Waiting for a case to be put on trial.')).toBeTruthy()
})

test('Edit the code while the court is still speaking stops the stream', async () => {
  const { trial, server } = await startTrial()
  const signal = (server.mock.calls[0] as unknown as [string, RequestInit])[1].signal!
  trial.send('charges', CHARGES)
  await screen.findByText(CHARGES.opening)
  await press('Edit the code')
  expect(signal.aborted).toBe(true)
  trial.send('defence', DEFENCE)
  await new Promise((r) => setTimeout(r, 30))
  expect(screen.queryByText(DEFENCE.opening)).toBeNull()
})

test('Try another case empties the editor', async () => {
  const { trial } = await startTrial()
  trial.send('charges', CHARGES)
  trial.send('defence', DEFENCE)
  trial.send('verdict', VERDICT)
  trial.send('done', { token: TOKEN })
  await press('Try another case')
  expect(editor().value).toBe('')
})

test('putting new code on trial while one is running abandons the first', async () => {
  const first = controlledTrial()
  const second = controlledTrial()
  const responses = [first.response, second.response]
  stubServer({ trial: () => responses.shift()! })
  render(<App />)
  await press(new RegExp(SEARCH_BOX.title))
  await press('Put it on trial')
  first.send('charges', { ...CHARGES, opening: 'FIRST' })
  await screen.findByText('FIRST')
  await press('Edit the code')
  await press('Put it on trial')
  second.send('charges', { ...CHARGES, opening: 'SECOND' })
  expect(await screen.findByText('SECOND')).toBeTruthy()
  first.send('defence', { ...DEFENCE, opening: 'STALE' })
  await new Promise((r) => setTimeout(r, 30))
  expect(screen.queryByText('STALE')).toBeNull()
})

// Problems.

test('empty code never reaches the server', async () => {
  const server = stubServer()
  render(<App />)
  await press('Put it on trial')
  expect((await screen.findByRole('alert')).textContent).toBe('Paste some code first.')
  expect(server).not.toHaveBeenCalled()
})

test('code over the limit is refused with the reason, and stays in the editor', async () => {
  const server = stubServer()
  render(<App />)
  await userEvent.click(editor())
  await userEvent.paste('x\n'.repeat(160))
  await press('Put it on trial')
  expect((await screen.findByRole('alert')).textContent).toMatch(/over 150 lines/)
  expect(server).not.toHaveBeenCalled()
  expect(editor().value.length).toBeGreaterThan(300)
})

test('a refusal from the server is shown under the editor', async () => {
  stubServer({ trial: () => jsonResponse(422, { error: { code: 'binary', message: 'That doesn’t look like source code.' } }) })
  render(<App />)
  await press(new RegExp(SEARCH_BOX.title))
  await press('Put it on trial')
  expect((await screen.findByRole('alert')).textContent).toContain('doesn’t look like source code')
  expect(editor().value).toBe(SEARCH_BOX.code)
})

test('a busy court counts down, and Try again unlocks at zero', async () => {
  const replies = [
    () => jsonResponse(429, { error: { code: 'court_busy', message: 'The court is full.', retry_after: 2 } }),
    () => controlledTrial().response,
  ]
  stubServer({ trial: () => replies.shift()!() })
  render(<App />)
  await press(new RegExp(SEARCH_BOX.title))
  await press('Put it on trial')
  expect(await screen.findByText('The court is full.')).toBeTruthy()
  expect(screen.getByText(/You can try again in [12] seconds?\./)).toBeTruthy()
  const retry = screen.getByRole('button', { name: 'Try again' })
  expect(retry.getAttribute('aria-disabled') === 'true' || (retry as HTMLButtonElement).disabled).toBe(true)

  await waitFor(() => expect(screen.getByText('The court is ready.')).toBeTruthy(), { timeout: 4000 })
  const ready = screen.getByRole('button', { name: 'Try again' })
  expect(ready.getAttribute('aria-disabled')).not.toBe('true')
  await userEvent.click(ready)
  expect((await screen.findAllByText('The prosecution is preparing.')).length).toBeGreaterThan(0)
})

test('visitor and site limits explain themselves and offer no instant retry', async () => {
  for (const code of ['visitor_limit', 'site_limit']) {
    stubServer({ trial: () => jsonResponse(429, { error: { code, message: `Message for ${code}` } }) })
    const { unmount } = render(<App />)
    await press(new RegExp(SEARCH_BOX.title))
    await press('Put it on trial')
    expect(await screen.findByText(`Message for ${code}`)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(editor().value).toBe(SEARCH_BOX.code)
    unmount()
  }
})

test('being offline says so and lets the visitor try again', async () => {
  const calls = [() => Promise.reject(new TypeError('Failed to fetch')), () => controlledTrial().response]
  vi.stubGlobal('fetch', vi.fn(async () => calls.shift()!()))
  render(<App />)
  await press(new RegExp(SEARCH_BOX.title))
  await press('Put it on trial')
  expect(await screen.findByText(/can’t be reached/)).toBeTruthy()
  await press('Try again')
  expect((await screen.findAllByText('The prosecution is preparing.')).length).toBeGreaterThan(0)
})

test('an error in the middle keeps what was already said and offers another go', async () => {
  const { trial } = await startTrial()
  trial.send('charges', CHARGES)
  await screen.findByText(CHARGES.opening)
  trial.send('error', { code: 'busy', message: 'The court is fully booked right now.' })
  expect(await screen.findByText('The court is fully booked right now.')).toBeTruthy()
  expect(screen.getByText(CHARGES.opening)).toBeTruthy()
  expect(screen.getByText('What was said before this stays above.')).toBeTruthy()
  expect(screen.getByText('The court did not reach a verdict.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Share this case' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
})

test('a connection that drops before the end is reported, not left hanging', async () => {
  const { trial } = await startTrial()
  trial.send('charges', CHARGES)
  await screen.findByText(CHARGES.opening)
  trial.close()
  expect(await screen.findByText(/connection dropped/)).toBeTruthy()
  expect(screen.getByText(CHARGES.opening)).toBeTruthy()
})

// Sharing.

async function finishedTrial() {
  const run = await startTrial()
  run.trial.send('charges', CHARGES)
  run.trial.send('defence', DEFENCE)
  run.trial.send('verdict', VERDICT)
  run.trial.send('done', { token: TOKEN })
  run.trial.close()
  await press('Share this case')
  return run
}

test('sharing first says exactly what becomes public, and changes nothing until agreed', async () => {
  const { server } = await finishedTrial()
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByText('Make this case public?')).toBeTruthy()
  expect(within(dialog).getByText(/publishes your code and the whole trial/)).toBeTruthy()
  expect(within(dialog).getByText(/can’t be taken back/)).toBeTruthy()
  expect(server.mock.calls.some(([url]) => url === '/api/cases')).toBe(false)
  await userEvent.click(within(dialog).getByRole('button', { name: 'Keep it private' }))
  expect(server.mock.calls.some(([url]) => url === '/api/cases')).toBe(false)
})

test('agreeing publishes the trial with its token and shows the link with ways to send it', async () => {
  const { server } = await finishedTrial()
  await press('Make it public')
  expect(await screen.findByText('https://site.test/c/abc')).toBeTruthy()
  expect(bodyOf(server, '/api/cases')).toEqual({
    code: SEARCH_BOX.code,
    language: 'python',
    charges: CHARGES,
    defence: DEFENCE,
    verdict: VERDICT,
    token: TOKEN,
  })
  const url = encodeURIComponent('https://site.test/c/abc')
  expect(screen.getByRole('link', { name: 'Post on LinkedIn' }).getAttribute('href')).toContain(url)
  expect(screen.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href')).toContain(url)
  expect(screen.getByRole('button', { name: 'Copy link' })).toBeTruthy()
})

test('after sharing, reopening shows the link and never asks to publish again', async () => {
  const { server } = await finishedTrial()
  await press('Make it public')
  await screen.findByText('https://site.test/c/abc')
  await userEvent.keyboard('{Escape}')
  await press('See the share link')
  expect(await screen.findByText('https://site.test/c/abc')).toBeTruthy()
  expect(server.mock.calls.filter(([url]) => url === '/api/cases')).toHaveLength(1)
})

test('a refused share says why, and nothing becomes public', async () => {
  const trial = controlledTrial()
  stubServer({ trial: () => trial.response, share: () => jsonResponse(403, { error: { code: 'bad_token', message: 'Nope.' } }) })
  render(<App />)
  await press(new RegExp(SEARCH_BOX.title))
  await press('Put it on trial')
  trial.send('charges', CHARGES)
  trial.send('defence', DEFENCE)
  trial.send('verdict', VERDICT)
  trial.send('done', { token: TOKEN })
  await press('Share this case')
  await press('Make it public')
  expect((await screen.findByText(/can’t be shared any more/)).getAttribute('role')).toBe('alert')
  expect(screen.queryByText('This case is public')).toBeNull()
  expect(screen.getByRole('button', { name: 'Make it public' })).toBeTruthy()
})

test('a trial that did not finish cannot be shared', async () => {
  const { trial } = await startTrial()
  trial.send('charges', CHARGES)
  trial.send('defence', DEFENCE)
  trial.send('verdict', VERDICT)
  await screen.findByText('Guilty with fixes')
  expect(screen.queryByRole('button', { name: 'Share this case' })).toBeNull()
})
