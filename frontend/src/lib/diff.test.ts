import { expect, test } from 'vitest'
import { parseDiff, VERDICT_WORDS } from './diff'

const DIFF = ['--- original', '+++ patched', '@@ -12,3 +12,3 @@', ' def f():', '-    old()', '+    new()', ' ', '+tail'].join('\n')

test('splits a unified diff into rows and drops the file headers', () => {
  expect(parseDiff(DIFF)).toEqual([
    { kind: 'hunk', text: '@@ -12,3 +12,3 @@' },
    { kind: 'context', text: 'def f():' },
    { kind: 'del', text: '    old()' },
    { kind: 'add', text: '    new()' },
    { kind: 'context', text: '' },
    { kind: 'add', text: 'tail' },
  ])
})

test('a line that is itself a dash or a plus in the code is still a change, not a header', () => {
  expect(parseDiff('-x = 1\n+x = 2')).toEqual([
    { kind: 'del', text: 'x = 1' },
    { kind: 'add', text: 'x = 2' },
  ])
})

test('every verdict has words', () => {
  expect(VERDICT_WORDS).toEqual({ not_guilty: 'Not guilty', guilty: 'Guilty', guilty_with_fixes: 'Guilty with fixes' })
})
