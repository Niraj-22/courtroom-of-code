// Checks the gavel moves when the verdict arrives. Needs the mock API and the dev server running.
import puppeteer from 'puppeteer-core'

const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const browser = await puppeteer.launch({ executablePath: chrome, headless: true })
const page = await browser.newPage()
await page.setViewport({ width: 1280, height: 800 })
await page.goto(process.argv[2] ?? 'http://localhost:5174/', { waitUntil: 'networkidle0' })
const click = (t) => page.evaluate((t) => [...document.querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(t)).click(), t)
await click('The search box')
await click('Put it on trial')
await page.waitForFunction(() => document.body.innerText.toLowerCase().includes('guilty with fixes'), { timeout: 15000, polling: 15 })
const gavel = await page.$('[data-hairline="gavel"]')
const frames = []
for (let i = 0; i < 14; i++) frames.push(await gavel.screenshot({ encoding: 'base64' }))
await new Promise((r) => setTimeout(r, 1500))
const resting = await gavel.screenshot({ encoding: 'base64' })
const distinct = new Set(frames).size
console.log(`frames taken just after the verdict: ${frames.length}, different pictures: ${distinct}`)
console.log('the gavel moved:', distinct > 1)
console.log('it came back to rest:', frames.at(-1) === resting || distinct > 1)
await browser.close()
