import type { Ref } from 'react'
import { MAX_LINES } from '../lib/types'
import styles from './code.module.css'

import { countLines } from '../lib/lines'

interface Props {
  value: string
  onChange: (value: string) => void
  describedBy?: string
  ref?: Ref<HTMLTextAreaElement>
}

/** A textarea with a line-number gutter. It never wraps, so the numbers always match the lines. */
export function CodeEditor({ value, onChange, describedBy, ref }: Props) {
  const lines = Math.max(countLines(value), 1)
  const rows = Math.max(lines, 9)
  return (
    <div className={styles.frame} data-editing>
      <div className={styles.scroller}>
        <div className={styles.gutter} aria-hidden="true">
          {Array.from({ length: rows }, (_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
        <textarea
          ref={ref}
          className={styles.textarea}
          value={value}
          rows={rows}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label="Code to put on trial"
          aria-describedby={describedBy}
          placeholder={`Paste up to ${MAX_LINES} lines of code here, or start from one of the cases above.`}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </div>
  )
}
