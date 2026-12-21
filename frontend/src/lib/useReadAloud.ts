import { useCallback, useEffect, useRef, useState } from 'react'
import type { State } from './reducer'
import { canSpeak, chargesScript, defenceScript, speak, stopSpeaking, verdictScript } from './speech'

const KEY = 'readAloud'

function remembered(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/** Reads each speech aloud as it arrives, if the visitor asked for that. Off by default. */
export function useReadAloud(state: State) {
  const [on, setOn] = useState(remembered)
  const said = useRef({ charges: state.charges, defence: state.defence, verdict: state.verdict })

  const toggle = useCallback((next: boolean) => {
    setOn(next)
    try {
      sessionStorage.setItem(KEY, next ? '1' : '0')
    } catch {
      // Private browsing can refuse storage. The switch still works until a refresh.
    }
    if (!next) stopSpeaking()
  }, [])

  useEffect(() => {
    const before = said.current
    said.current = { charges: state.charges, defence: state.defence, verdict: state.verdict }
    if (!state.charges) return stopSpeaking() // a new trial, or none: nothing left to say
    if (!on) return
    if (state.charges !== before.charges) speak(chargesScript(state.charges), 'prosecutor')
    if (state.defence && state.defence !== before.defence) speak(defenceScript(state.defence), 'defence')
    if (state.verdict && state.verdict !== before.verdict) speak(verdictScript(state.verdict), 'judge')
  }, [state.charges, state.defence, state.verdict, on])

  useEffect(() => stopSpeaking, [])

  return { available: canSpeak(), on, toggle }
}
