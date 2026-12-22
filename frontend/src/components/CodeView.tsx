import { useEffect, useRef } from 'react'
import type { Charge, Ruling } from '../lib/types'
import { CodeWindow } from './CodeWindow'
import { fileName, HighlightedLines } from './Highlighted'

export interface Pulse {
  line: number
  nonce: number
}

interface Props {
  lines: string[]
  language: string
  charges: Charge[]
  rulings: Ruling[]
  /** The line of the charge being read or hovered. */
  active: number | null
  pulse: Pulse | null
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** The code on trial, read-only. Charged lines wear the colour of whoever charged them. */
export function CodeView({ lines, language, charges, rulings, active, pulse }: Props) {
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
    <CodeWindow title={fileName('evidence', language)}>
      <div
        ref={scroller}
        tabIndex={0}
        role="region"
        aria-label="The code on trial"
        className="max-h-[32rem] overflow-auto pb-4 font-mono text-[13px] leading-6 [tab-size:4] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60"
      >
        <div className="w-max min-w-full">
          <HighlightedLines
            code={lines.join('\n')}
            language={language}
            renderLine={(i, content) => {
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
                  className="flex border-l-2 border-transparent pl-2 data-[active]:brightness-125 data-[pulse]:animate-row-pulse data-[state=acquitted]:border-defence data-[state=charged]:border-prosecution data-[state=acquitted]:bg-defence/12 data-[state=charged]:bg-prosecution/15"
                >
                  <span aria-hidden="true" className="mr-1 grid w-6 shrink-0 place-items-center">
                    {charge && (
                      <span className="grid size-[18px] place-items-center rounded-full bg-prosecution text-[10px] font-bold text-black data-[acquitted]:bg-defence" data-acquitted={state === 'acquitted' || undefined}>
                        {charge.number}
                      </span>
                    )}
                  </span>
                  <span aria-hidden="true" className="w-8 shrink-0 pr-4 text-right text-white/40 tabular-nums select-none">
                    {n}
                  </span>
                  <span className="pr-8 whitespace-pre">{content}</span>
                </div>
              )
            }}
          />
        </div>
      </div>
    </CodeWindow>
  )
}
