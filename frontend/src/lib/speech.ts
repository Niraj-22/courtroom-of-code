import type { ChargesData, DefenceData, VerdictData } from './types'
import { bestVoice } from './voice'

export type Role = 'prosecutor' | 'defence' | 'judge'

/** Three voices from one browser: the prosecutor sharp, the defence light, the judge low and slow. */
export const PROFILES: Record<Role, { pitch: number; rate: number }> = {
  prosecutor: { pitch: 0.8, rate: 1.06 },
  defence: { pitch: 1.25, rate: 1 },
  judge: { pitch: 0.55, rate: 0.9 },
}

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export function chargesScript({ opening, charges }: ChargesData): string {
  const list = charges.map((c) => `Charge ${c.number}, line ${c.line}. ${c.issue}`).join(' ')
  return [opening, list].filter(Boolean).join(' ')
}

export function defenceScript({ opening, answers }: DefenceData): string {
  const list = answers.map((a) => `On charge ${a.charge}${a.concede ? ', conceded' : ''}. ${a.argument}`).join(' ')
  return [opening, list].filter(Boolean).join(' ')
}

const VERDICT_WORDS = { not_guilty: 'Not guilty.', guilty: 'Guilty.', guilty_with_fixes: 'Guilty, with fixes.' }

export function verdictScript(v: VerdictData): string {
  return `${VERDICT_WORDS[v.verdict]} ${v.summary}`
}

export function speak(text: string, role: Role): void {
  if (!canSpeak() || !text.trim()) return
  const synth = window.speechSynthesis
  const speech = new SpeechSynthesisUtterance(text)
  const voice = bestVoice(synth.getVoices())
  if (voice) speech.voice = voice
  speech.lang = voice?.lang ?? 'en-US'
  speech.pitch = PROFILES[role].pitch
  speech.rate = PROFILES[role].rate
  synth.speak(speech)
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel()
}
