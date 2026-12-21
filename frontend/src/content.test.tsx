import { readFileSync } from 'node:fs'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { ACQUITTAL, CHARGES, controlledTrial, DEFENCE, SEARCH_BOX, stubServer, TOKEN, VERDICT } from './test-helpers'

vi.mock('./figures/Gavel', () => ({ Gavel: () => null }))

// The site says "a third-party AI" and never names a provider or a model.
const NAMES = /groq|openai|gpt|orpheus|llama|qwen|anthropic|claude|gemini|mistral|deepseek|huggingface/i

beforeEach(() => sessionStorage.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('no screen of the app names an AI provider or model', async () => {
  const trial = controlledTrial()
  stubServer({ trial: () => trial.response })
  render(<App />)
  const seen: string[] = [document.body.textContent ?? '']

  await userEvent.click(await screen.findByRole('button', { name: new RegExp(SEARCH_BOX.title) }))
  await userEvent.click(screen.getByRole('button', { name: 'Put it on trial' }))
  trial.send('charges', CHARGES)
  await screen.findByText(CHARGES.opening)
  seen.push(document.body.textContent ?? '')
  trial.send('defence', DEFENCE)
  trial.send('verdict', VERDICT)
  trial.send('done', { token: TOKEN })
  await userEvent.click(await screen.findByRole('button', { name: 'Share this case' }))
  seen.push((await screen.findByRole('dialog')).textContent ?? '')
  await userEvent.click(screen.getByRole('button', { name: 'Make it public' }))
  await screen.findByText('https://site.test/c/abc')
  seen.push(document.body.textContent ?? '')

  for (const text of seen) expect(text).not.toMatch(NAMES)
  expect(seen.join(' ')).toMatch(/third-party AI/)
})

test('the error and limit messages never name a provider either', async () => {
  const trial = controlledTrial()
  stubServer({ trial: () => trial.response })
  render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(SEARCH_BOX.title) }))
  await userEvent.click(screen.getByRole('button', { name: 'Put it on trial' }))
  trial.send('charges', { opening: 'x', charges: [] })
  trial.send('verdict', ACQUITTAL)
  await screen.findByText('Not guilty')
  expect(document.body.textContent).not.toMatch(NAMES)
})

test('the page shell, its tags and the sample cases name no provider', () => {
  for (const file of ['index.html', 'src/samples.json']) {
    expect(readFileSync(file, 'utf8'), file).not.toMatch(NAMES)
  }
})

test('the page declares a title, description, canonical address and social preview', () => {
  const html = readFileSync('index.html', 'utf8')
  expect(html).toMatch(/<title>[^<]{10,}<\/title>/)
  expect(html).toMatch(/name="description" *\n? *content="[^"]{60,}"/)
  expect(html).toContain('rel="canonical" href="%SITE_URL%/"')
  for (const tag of ['og:title', 'og:description', 'og:image', 'twitter:card'])
    expect(html, tag).toContain(tag)
  expect(html).toContain('application/ld+json')
})
