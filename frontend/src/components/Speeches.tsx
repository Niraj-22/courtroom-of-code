import type { Answer, Charge, ChargesData, DefenceData } from '../lib/types'
import styles from './court.module.css'

interface LineProps {
  onActive: (line: number | null) => void
  onJump: (line: number) => void
}

export function LineChip({ line, onJump }: { line: number; onJump: (line: number) => void }) {
  return (
    <button type="button" className={styles.chip} onClick={() => onJump(line)} aria-label={`line ${line}, show in the code`}>
      line {line}
    </button>
  )
}

function hover(line: number, onActive: LineProps['onActive']) {
  return {
    onMouseEnter: () => onActive(line),
    onMouseLeave: () => onActive(null),
    onFocus: () => onActive(line),
    onBlur: () => onActive(null),
  }
}

export function ProsecutionSpeech({ data, ...handlers }: { data: ChargesData } & LineProps) {
  return (
    <>
      <p className={styles.opening}>{data.opening}</p>
      {data.charges.length === 0 ? (
        <p className={styles.note}>The prosecution brings no charges.</p>
      ) : (
        <ol className={styles.list}>
          {data.charges.map((c: Charge) => (
            <li key={c.number} {...hover(c.line, handlers.onActive)}>
              <span className={styles.number} aria-hidden="true">
                {c.number}
              </span>
              <div className={styles.item}>
                <p className={styles.issue}>
                  <span className="visually-hidden">Charge {c.number}. </span>
                  {c.issue}
                </p>
                <p className={styles.meta}>
                  <LineChip line={c.line} onJump={handlers.onJump} />
                  <span className={styles.severity} data-severity={c.severity}>
                    {c.severity} severity
                  </span>
                </p>
                <p className={styles.quote}>
                  <code>{c.quote}</code>
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

export function DefenceSpeech({ data, charges, ...handlers }: { data: DefenceData; charges: Charge[] } & LineProps) {
  return (
    <>
      <p className={styles.opening}>{data.opening}</p>
      <ol className={styles.list}>
        {data.answers.map((a: Answer) => {
          const charge = charges[a.charge - 1]
          return (
            <li key={a.charge} {...(charge ? hover(charge.line, handlers.onActive) : {})}>
              <span className={styles.number} aria-hidden="true">
                {a.charge}
              </span>
              <div className={styles.item}>
                <p className={styles.issue}>
                  <span className="visually-hidden">On charge {a.charge}. </span>
                  {a.argument}
                </p>
                <p className={styles.meta}>
                  {charge && <LineChip line={charge.line} onJump={handlers.onJump} />}
                  {a.concede && <span className={styles.concede}>Conceded</span>}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </>
  )
}
