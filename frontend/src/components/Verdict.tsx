import { RotateCcw, Share2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { parseDiff, VERDICT_WORDS } from '../lib/diff'
import type { Charge, VerdictData } from '../lib/types'
import { CodeWindow } from './CodeWindow'
import { CopyButton } from './CopyButton'
import { LineChip } from './Speeches'

const STAMP = {
  guilty: 'border-prosecution text-prosecution',
  not_guilty: 'border-defence text-defence',
  guilty_with_fixes: 'border-judge text-judge',
} as const
const SIGN = { add: '+', del: '-', hunk: '', context: ' ' } as const
const ROW = {
  add: 'bg-defence/15 text-defence',
  del: 'bg-prosecution/15 text-prosecution',
  hunk: 'text-white/45',
  context: 'text-white/80',
} as const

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
      <div className="relative py-2">
        <div
          aria-hidden="true"
          className={cn(
            'absolute inset-x-6 top-1/2 h-16 -translate-y-1/2 rounded-full opacity-30 blur-3xl',
            verdict.verdict === 'guilty' && 'bg-prosecution',
            verdict.verdict === 'not_guilty' && 'bg-defence',
            verdict.verdict === 'guilty_with_fixes' && 'bg-judge',
          )}
        />
        <p
          data-verdict={verdict.verdict}
          className={cn('relative w-fit max-w-full animate-stamp rounded-xl border-4 px-5 py-2 font-stamp text-3xl leading-tight tracking-wide text-balance uppercase sm:text-4xl', STAMP[verdict.verdict])}
        >
          {VERDICT_WORDS[verdict.verdict]}
        </p>
      </div>
      <p className="animate-reveal leading-relaxed text-foreground/90">{verdict.summary}</p>

      {verdict.rulings.length > 0 && (
        <ol className="grid gap-3" aria-label="Rulings on each charge">
          {verdict.rulings.map((r) => {
            const charge = charges[r.charge - 1]
            return (
              <li
                key={r.charge}
                data-guilty={r.guilty}
                className="grid gap-1.5 rounded-xl border bg-white/[0.02] p-3"
                onMouseEnter={() => charge && onActive(charge.line)}
                onMouseLeave={() => onActive(null)}
              >
                <p className="flex flex-wrap items-center gap-2">
                  <span className={cn('text-sm font-semibold', r.guilty ? 'text-prosecution' : 'text-defence')} data-guilty={r.guilty}>
                    Charge {r.charge}: {r.guilty ? 'guilty' : 'not guilty'}
                  </span>
                  {charge && <LineChip line={charge.line} onJump={onJump} />}
                  <Badge variant={r.severity} data-severity={r.severity}>
                    {r.severity} severity
                  </Badge>
                </p>
                <p className="text-sm text-muted-foreground">{r.reason}</p>
              </li>
            )
          })}
        </ol>
      )}

      {verdict.diff && verdict.patched_code && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <h4 className="text-sm font-semibold text-muted-foreground">The fix</h4>
          <CodeWindow
            title="fix.diff"
            className="p-2.5 sm:p-4"
            actions={<CopyButton text={verdict.patched_code} label="Copy fixed code" variant="ghost" size="sm" className="text-white/80 hover:text-white" />}
          >
            <div
              className="max-h-80 overflow-auto pb-3 font-mono text-[13px] leading-6 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60"
              role="region"
              aria-label="The judge's changes to the code"
              tabIndex={0}
            >
              <div className="w-max min-w-full">
                {rows.map((row, i) => (
                  <div key={i} data-kind={row.kind} className={cn('grid grid-cols-[2rem_1fr] pr-6 whitespace-pre', ROW[row.kind])}>
                    <span aria-hidden="true" className="text-center select-none">
                      {SIGN[row.kind]}
                    </span>
                    <span>
                      {row.kind === 'add' && <span className="sr-only">Added: </span>}
                      {row.kind === 'del' && <span className="sr-only">Removed: </span>}
                      {row.text || ' '}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CodeWindow>
        </div>
      )}

      <div className="flex flex-wrap gap-3 pt-1">
        {canShare && (
          <Button size="lg" onClick={onShare}>
            <Share2 />
            {isShared ? 'See the share link' : 'Share this case'}
          </Button>
        )}
        <Button size="lg" variant="outline" onClick={onAnother}>
          <RotateCcw />
          Try another case
        </Button>
      </div>
    </>
  )
}
