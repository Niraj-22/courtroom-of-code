/** Browsers default to their oldest voice. Most also carry a much better one. */

const RANKS: [RegExp, number][] = [
  [/natural|neural/i, 100], // Edge
  [/premium|enhanced|siri/i, 80], // Apple, when the owner has downloaded them
  [/^google uk english male/i, 65], // Chrome
  [/^google/i, 60],
  [/samantha|daniel|aaron|evan|karen|moira/i, 40], // Apple's standard voices
  [/david|zira|mark|espeak/i, -20], // the robots
  [/bad news|good news|zarvox|trinoids|albert|bahh|bells|boing|bubbles|cellos|jester|organ|whisper|wobble|superstar|fred|ralph|junior|kathy/i, -60],
]

function rank(voice: SpeechSynthesisVoice): number {
  return RANKS.reduce((sum, [pattern, points]) => sum + (pattern.test(voice.name) ? points : 0), voice.default ? 1 : 0)
}

export function bestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  return voices.filter((v) => /^en\b/i.test(v.lang)).sort((a, b) => rank(b) - rank(a))[0]
}
