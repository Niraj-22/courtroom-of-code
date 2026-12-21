import type { VerdictName } from './types'

export const VERDICT_WORDS: Record<VerdictName, string> = {
  not_guilty: 'Not guilty',
  guilty: 'Guilty',
  guilty_with_fixes: 'Guilty with fixes',
}

export type DiffKind = 'add' | 'del' | 'hunk' | 'context'

/** A unified diff as rows. The file name headers are left out, because there is only one file. */
export function parseDiff(diff: string): { kind: DiffKind; text: string }[] {
  const rows: { kind: DiffKind; text: string }[] = []
  for (const line of diff.split('\n')) {
    if (line.startsWith('---') || line.startsWith('+++')) continue
    if (line.startsWith('@@')) rows.push({ kind: 'hunk', text: line })
    else if (line.startsWith('+')) rows.push({ kind: 'add', text: line.slice(1) })
    else if (line.startsWith('-')) rows.push({ kind: 'del', text: line.slice(1) })
    else if (line.startsWith(' ') || line === '') rows.push({ kind: 'context', text: line.slice(1) })
  }
  return rows
}
