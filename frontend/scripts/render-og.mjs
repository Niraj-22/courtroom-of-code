// Draws the home page's link-preview image. Needs Chrome. Set CHROME_PATH if it isn't in the usual place.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const font = (p) => `data:font/woff2;base64,${readFileSync(file(p)).toString('base64')}`
const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'

const code = [
  ['12', 'def find_user():', ''],
  ['13', '    name = request.args.get("name", "")', ''],
  ['14', '    cur = db().execute("SELECT id, email FROM users WHERE name = \'" + name + "\'")', 'hit'],
  ['15', '    rows = cur.fetchall()', ''],
  ['16', '    return jsonify(rows)', ''],
]
const rows = code
  .map(([n, t, k]) => `<div class="row ${k}"><span class="n">${n}</span><span>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span></div>`)
  .join('')

const html = `<!doctype html><style>
@font-face{font-family:Slab;src:url(${font('public/fonts/alfa-slab-one.woff2')})}
@font-face{font-family:Body;src:url(${font('public/fonts/hanken-grotesk.woff2')});font-weight:100 900}
@font-face{font-family:Mono;src:url(${font('public/fonts/jetbrains-mono.woff2')});font-weight:100 800}
*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:oklch(19% .012 255);color:oklch(93% .012 85);font-family:Body;position:relative;overflow:hidden}
.w{position:absolute;left:64px;top:52px;font:28px Slab;color:oklch(83% .13 85)}
h1{position:absolute;left:64px;top:118px;margin:0;width:620px;font:400 92px/1.02 Slab}
.s{position:absolute;left:64px;bottom:56px;width:560px;font:400 30px/1.35 Body;color:oklch(77% .014 85)}
.code{position:absolute;right:56px;top:84px;width:470px;background:oklch(23.5% .014 255);border:2px solid oklch(35% .016 255);border-radius:10px;padding:14px 0;font:400 17px/36px Mono}
.row{display:grid;grid-template-columns:54px 1fr;white-space:pre;overflow:hidden;color:oklch(77% .014 85)}.n{color:oklch(62% .02 255);text-align:right;padding-right:16px}
.hit{background:oklch(70% .19 25/.2);box-shadow:inset 5px 0 0 oklch(70% .19 25);color:oklch(93% .012 85)}
.stamp{position:absolute;right:70px;top:372px;padding:10px 26px;font:400 58px/1.1 Slab;text-transform:uppercase;color:oklch(83% .13 85);border:7px double oklch(83% .13 85);border-radius:10px;rotate:-6deg;background:oklch(19% .012 255/.9)}
</style><div class=w>Courtroom of Code</div><h1>Put your code on trial.</h1><div class=s>A prosecutor, a defence attorney and a judge argue over its exact lines.</div>
<div class=code>${rows}</div><div class=stamp>Guilty with fixes</div>`

const browser = await puppeteer.launch({ executablePath: chrome, headless: true })
const page = await browser.newPage()
await page.setViewport({ width: 1200, height: 630 })
await page.setContent(html)
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: file('public/og.png') })
await browser.close()
console.log('wrote public/og.png')
