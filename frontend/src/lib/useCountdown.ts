import { useEffect, useState } from 'react'

/**
 * Whole seconds left, counting down from `seconds` once mounted, and staying at 0 once it gets there.
 * To start again, mount it again (give the component a new `key`).
 */
export function useCountdown(seconds: number): number {
  const [left, setLeft] = useState(Math.max(0, seconds))
  useEffect(() => {
    if (seconds <= 0) return
    const end = Date.now() + seconds * 1000
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(remaining)
      if (remaining === 0) clearInterval(timer)
    }, 250)
    return () => clearInterval(timer)
  }, [seconds])
  return left
}
