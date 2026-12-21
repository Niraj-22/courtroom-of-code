import { Button } from '@astryxdesign/core/Button'
import { useCountdown } from '../lib/useCountdown'
import type { State } from '../lib/reducer'
import styles from './notice.module.css'

/** The court turning someone away: too busy, or this visitor or the whole day is used up. */
export function LimitNotice({ limited, onRetry }: { limited: NonNullable<State['limited']>; onRetry: () => void }) {
  const wait = limited.retryAfter ?? 0
  const left = useCountdown(wait)
  const canRetry = limited.code === 'court_busy'
  return (
    <div className={styles.notice} data-kind="limit">
      <p className={styles.message} role="alert">
        {limited.message}
      </p>
      {wait > 0 && (
        <p className={styles.count}>{left > 0 ? `You can try again in ${left} ${left === 1 ? 'second' : 'seconds'}.` : 'The court is ready.'}</p>
      )}
      {canRetry && <Button label="Try again" variant="primary" size="lg" isDisabled={left > 0} onClick={onRetry} />}
      <p className="visually-hidden" role="status">
        {wait > 0 && left === 0 ? 'The court is ready. You can try again.' : ''}
      </p>
    </div>
  )
}

/** A trial that stopped early. What was said before it stopped stays on screen. */
export function FailureNotice({ message, hasProgress, onRetry }: { message: string; hasProgress: boolean; onRetry: () => void }) {
  return (
    <div className={styles.notice} data-kind="error">
      <p className={styles.message} role="alert">
        {message}
      </p>
      {hasProgress && <p className={styles.count}>What was said before this stays above.</p>}
      <Button label="Try again" variant="primary" size="lg" onClick={onRetry} />
    </div>
  )
}
