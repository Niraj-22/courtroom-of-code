// Drives the app (run the mock API and the dev server first) and saves a screenshot of every state.
//   node scripts/screenshots.mjs <output folder> [url] [d|m|s]   d = desktop, m = phone, s = small phone
import { mkdirSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
const OUT = process.argv[2]
mkdirSync(OUT, { recursive: true })
const URL = process.argv[3] ?? 'http://localhost:5174/'
const only = process.argv[4]
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sizes = [['d', 1280, 800, false], ['m', 390, 844, true], ['s', 320, 640, true]].filter(([n]) => !only || only.includes(n))
for (const [n, w, h, mobile] of sizes) {
  const p = await b.newPage(); const bad = []
  p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => m.type() === 'error' && bad.push(m.text()))
  await p.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 })
  const press = (t) => p.evaluate((t) => { const el = [...document.querySelectorAll('button, a')].find((x) => x.textContent.trim().startsWith(t)); if (!el) throw new Error('no button ' + t); el.click() }, t)
  const text = (t, ms = 15000) => p.waitForFunction((t) => document.body.innerText.includes(t), { timeout: ms, polling: 40 }, t)
  const shot = (name, full = true) => p.screenshot({ path: `${OUT}/${n}-${name}.png`, fullPage: full })
  const fresh = async () => { await p.goto(URL, { waitUntil: 'networkidle0' }); await p.evaluate(() => sessionStorage.clear()); await wait(300) }

  await fresh(); await shot('1-idle', false); await shot('1-idle-full')
  await press('The search box'); await wait(200); await shot('2-sample-loaded')
  await press('Put it on trial'); await text('The defence is preparing'); await shot('3-midstream')
  await text('Copy fixed code'); await wait(900); await shot('4-verdict')
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /line \d+/.test(x.textContent)).click()); await wait(500); await shot('5-chip-pulse', false)
  await press('Share this case'); await wait(700); await shot('6-share-confirm', false)
  await press('Make it public'); await text('This case is public'); await wait(300); await shot('7-share-done', false)
  await p.keyboard.press('Escape'); await wait(300)

  await fresh(); await press('The tidy helper'); await press('Put it on trial'); await text('Not guilty', 20000); await wait(900); await shot('8-acquittal')

  await fresh(); await p.click('textarea'); await p.keyboard.type('# MOCK:busy\nx = 1'); await press('Put it on trial'); await text('You can try again in'); await shot('9-busy')

  await fresh(); await p.click('textarea'); await p.keyboard.type('# MOCK:error\nx = 1'); await press('Put it on trial'); await text('fully booked'); await wait(500); await shot('10-error-midstream')
  console.log(n, 'page errors:', bad.length ? bad : 'none', '| scrollWidth', await p.evaluate(() => document.documentElement.scrollWidth), 'of', w)
  await p.close()
}
await b.close()
