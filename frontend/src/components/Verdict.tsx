import { Button } from '@astryxdesign/core/Button'
import type { Charge, VerdictData } from '../lib/types'
import { CopyButton } from './CopyButton'
import { parseDiff, VERDICT_WORDS } from '../lib/diff'
import { LineChip } from './Speeches'
import styles from './court.module.css'

const SIGN = { add: '+', del: '-', hunk: '', context: ' ' } as const

interface Props {
  verdict: VerdictData
  charges: Charge[]
  onActive: (line: number | null) => void
  onJump: (line: number) => void
  canShare: boolean
  isShared: boolean
  onShare: () => void
  onAnother: () => void
}

export default function Verdict({ verdict, charges, onActive, onJump, canShare, isShared, onShare, onAnother }: Props) {
  const rows = verdict.diff ? parseDiff(verdict.diff) : []
  return (
    <>
      <p className={styles.stamp} data-verdict={verdict.verdict}>
        {VERDICT_WORDS[verdict.verdict]}
      </p>
      <p className={styles.summary}>{verdict.summary}</p>

      {verdict.rulings.length > 0 && (
        <ol className={styles.rulings} aria-label="Rulings on each charge">
          {verdict.rulings.map((r) => {
            const charge = charges[r.charge - 1]
            return (
              <li
                key={r.charge}
                data-guilty={r.guilty}
                onMouseEnter={() => charge && onActive(charge.line)}
                onMouseLeave={() => onActive(null)}
              >
                <p className={styles.ruling}>
                  <span className={styles.outcome} data-guilty={r.guilty}>
                    Charge {r.charge}: {r.guilty ? 'guilty' : 'not guilty'}
                  </span>
                  {charge && <LineChip line={charge.line} onJump={onJump} />}
                  <span className={styles.severity} data-severity={r.severity}>
                    {r.severity} severity
                  </span>
                </p>
                <p className={styles.reason}>{r.reason}</p>
              </li>
            )
          })}
        </ol>
      )}

      {verdict.diff && verdict.patched_code && (
        <div className={styles.fix}>
          <div className={styles.fixHead}>
            <h4>The fix</h4>
            <CopyButton text={verdict.patched_code} label="Copy fixed code" variant="secondary" />
          </div>
          <div className={styles.diff} role="region" aria-label="The judge's changes to the code" tabIndex={0}>
            {rows.map((row, i) => (
              <div key={i} className={styles.diffRow} data-kind={row.kind}>
                <span className={styles.sign} aria-hidden="true">
                  {SIGN[row.kind]}
                </span>
                <span className={styles.diffText}>
                  {row.kind === 'add' && <span className="visually-hidden">Added: </span>}
                  {row.kind === 'del' && <span className="visually-hidden">Removed: </span>}
                  {row.text || ' '}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={styles.actions}>
        {canShare && (
          <Button label={isShared ? 'See the share link' : 'Share this case'} variant="primary" size="lg" onClick={onShare} />
        )}
        <Button label="Try another case" variant="secondary" size="lg" onClick={onAnother} />
      </div>
    </>
  )
}
