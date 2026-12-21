import { useEffect, useRef } from 'react'
import type { Charge, Ruling } from '../lib/types'
import styles from './code.module.css'

export interface Pulse {
  line: number
  nonce: number
}

interface Props {
  lines: string[]
  charges: Charge[]
  rulings: Ruling[]
  /** The line of the charge being read or hovered. */
  active: number | null
  pulse: Pulse | null
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** The code on trial, read-only. Charged lines wear the colour of whoever charged them. */
export function CodeView({ lines, charges, rulings, active, pulse }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const charged = new Map(charges.map((c) => [c.line, c]))
  const acquitted = new Set(
    rulings.filter((r) => !r.guilty).flatMap((r) => (charges[r.charge - 1] ? [charges[r.charge - 1].line] : [])),
  )

  useEffect(() => {
    const box = scroller.current
    const row = pulse && box?.querySelector<HTMLElement>(`[data-line="${pulse.line}"]`)
    if (!box || !row) return
    const behavior = reducedMotion() ? 'auto' : 'smooth'
    box.scrollTo?.({ top: row.offsetTop - box.clientHeight / 3, behavior })
    // On a phone the code is above the court, so bring it into view too.
    box.scrollIntoView?.({ block: 'nearest', behavior })
  }, [pulse])

  return (
    <div className={styles.frame}>
      <div className={`${styles.scroller} ${styles.plain}`} ref={scroller} tabIndex={0} role="region" aria-label="The code on trial">
        <div className={styles.view}>
          {lines.map((text, i) => {
            const n = i + 1
            const charge = charged.get(n)
            const state = charge ? (acquitted.has(n) ? 'acquitted' : 'charged') : undefined
            const pulsing = pulse?.line === n
            return (
              <div
                key={pulsing ? `${n}-${pulse.nonce}` : n}
                data-line={n}
                data-state={state}
                data-active={active === n || undefined}
                data-pulse={pulsing || undefined}
                data-charge={charge?.number}
                className={styles.row}
              >
                <span className={styles.badge} aria-hidden="true">
                  {charge?.number}
                </span>
                <span className={styles.number} aria-hidden="true">
                  {n}
                </span>
                <span className={styles.text}>{text || ' '}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
