export type Severity = 'low' | 'medium' | 'high'
export type VerdictName = 'not_guilty' | 'guilty' | 'guilty_with_fixes'

export const LANGUAGES = [
  ['python', 'Python'],
  ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'],
  ['java', 'Java'],
  ['go', 'Go'],
  ['rust', 'Rust'],
  ['c', 'C'],
  ['cpp', 'C++'],
  ['csharp', 'C#'],
  ['php', 'PHP'],
  ['ruby', 'Ruby'],
  ['sql', 'SQL'],
  ['other', 'Other'],
] as const

export const MAX_LINES = 150
export const MAX_CHARS = 8000

export interface Charge {
  number: number
  line: number
  quote: string
  issue: string
  severity: Severity
}
export interface ChargesData {
  opening: string
  /** What the court judged the code as, when it is not what the visitor chose. */
  language?: string
  charges: Charge[]
}

export interface Answer {
  charge: number
  argument: string
  concede: boolean
}
export interface DefenceData {
  opening: string
  answers: Answer[]
}

export interface Ruling {
  charge: number
  guilty: boolean
  severity: Severity
  reason: string
}
export interface Edit {
  start_line: number
  end_line: number
  replacement: string
}
export interface VerdictData {
  summary: string
  verdict: VerdictName
  rulings: Ruling[]
  edits: Edit[]
  patched_code: string | null
  diff: string | null
}

export type TrialEvent =
  | { type: 'charges'; data: ChargesData }
  | { type: 'defence'; data: DefenceData }
  | { type: 'verdict'; data: VerdictData }
  | { type: 'done'; data: { token: string } }
  | { type: 'error'; data: { code: string; message: string } }

export interface Sample {
  id: string
  title: string
  language: string
  blurb: string
  code: string
}
