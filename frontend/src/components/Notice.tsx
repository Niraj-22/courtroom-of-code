import { Clock, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCountdown } from '../lib/useCountdown'
import type { State } from '../lib/reducer'

const FRAME =
  'grid gap-3 rounded-2xl border p-5 data-[kind=error]:border-prosecution/40 data-[kind=error]:bg-prosecution/10 data-[kind=limit]:border-judge/40 data-[kind=limit]:bg-judge/10'

/** The court turning someone away: too busy, or this visitor or the whole day is used up. */
export function LimitNotice({ limited, onRetry }: { limited: NonNullable<State['limited']>; onRetry: () => void }) {
  const wait = limited.retryAfter ?? 0
  const left = useCountdown(wait)
  const canRetry = limited.code === 'court_busy'
  return (
    <div className={FRAME} data-kind="limit">
      <p className="flex items-start gap-2 font-semibold text-judge" role="alert">
        <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {limited.message}
      </p>
      {wait > 0 && (
        <p className="text-sm text-muted-foreground">
          {left > 0 ? `You can try again in ${left} ${left === 1 ? 'second' : 'seconds'}.` : 'The court is ready.'}
        </p>
      )}
      {canRetry && (
        <Button size="lg" className="w-fit" disabled={left > 0} onClick={onRetry}>
          Try again
        </Button>
      )}
      <p className="sr-only" role="status">
        {wait > 0 && left === 0 ? 'The court is ready. You can try again.' : ''}
      </p>
    </div>
  )
}

/** A trial that stopped early. What was said before it stopped stays on screen. */
export function FailureNotice({ message, hasProgress, onRetry }: { message: string; hasProgress: boolean; onRetry: () => void }) {
  return (
    <div className={FRAME} data-kind="error">
      <p className="flex items-start gap-2 font-semibold text-prosecution" role="alert">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {message}
      </p>
      {hasProgress && <p className="text-sm text-muted-foreground">What was said before this stays above.</p>}
      <Button size="lg" className="w-fit" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}
