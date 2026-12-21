// Astryx ships one stylesheet holding the generated "atomic" classes (.x1qs65gq) of every component.
// After `vite build`, this drops the ones no built script mentions. It only ever removes a rule whose
// selectors are made of atomic classes; the theme, tokens, resets and our own CSS are left alone.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import postcss from 'postcss'

const dir = new URL('../dist/assets/', import.meta.url)
const files = readdirSync(dir)
const used = new Set()
for (const file of [...files.filter((f) => f.endsWith('.js')), '../index.html'])
  for (const word of readFileSync(new URL(file, dir), 'utf8').match(/[\w-]+/g) ?? []) used.add(word)

const ATOMIC = /^x[a-z0-9]{4,9}$/
const atomicClasses = (selector) => [...selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1]).filter((c) => ATOMIC.test(c))
const isUnused = (selector) => {
  const atoms = atomicClasses(selector)
  return atoms.length > 0 && atoms.some((c) => !used.has(c))
}

for (const file of files.filter((f) => f.endsWith('.css'))) {
  const before = readFileSync(new URL(file, dir), 'utf8')
  const root = postcss.parse(before)
  let removed = 0
  root.walkRules((rule) => {
    const keep = rule.selectors.filter((s) => !isUnused(s))
    if (keep.length === rule.selectors.length) return
    removed++
    if (keep.length) rule.selectors = keep
    else rule.remove()
  })
  root.walkAtRules((at) => {
    if (at.nodes && at.nodes.length === 0 && !at.params.includes('layer')) at.remove()
  })
  const after = root.toString()
  writeFileSync(new URL(file, dir), after)
  console.log(`${file}: ${(before.length / 1024).toFixed(0)} KB -> ${(after.length / 1024).toFixed(0)} KB (${removed} rules removed)`)
}
