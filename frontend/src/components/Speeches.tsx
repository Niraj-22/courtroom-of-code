import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import type { Answer, Charge, ChargesData, DefenceData } from '../lib/types'

interface LineProps {
  onActive: (line: number | null) => void
  onJump: (line: number) => void
}

export function LineChip({ line, onJump }: { line: number; onJump: (line: number) => void }) {
  return (
    <button
      type="button"
      onClick={() => onJump(line)}
      aria-label={`line ${line}, show in the code`}
      className="inline-flex items-center rounded-full border border-input bg-white/5 px-2.5 py-0.5 font-mono text-xs text-foreground transition-colors hover:bg-white/15 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
    >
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

function Number({ n, className }: { n: number; className: string }) {
  return (
    <span aria-hidden="true" className={cn('grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ring-1', className)}>
      {n}
    </span>
  )
}

const Opening = ({ children }: { children: string }) => (
  <p className="animate-reveal text-[15px] leading-relaxed text-foreground/90 italic">{children}</p>
)

const ITEM = 'flex gap-3 rounded-xl border border-transparent p-2 -mx-2 transition-colors hover:border-white/10 hover:bg-white/[0.03]'

export function ProsecutionSpeech({ data, ...handlers }: { data: ChargesData } & LineProps) {
  return (
    <>
      <Opening>{data.opening}</Opening>
      {data.charges.length === 0 ? (
        <p className="text-sm text-muted-foreground">The prosecution brings no charges.</p>
      ) : (
        <ol className="grid gap-1">
          {data.charges.map((c: Charge) => (
            <li key={c.number} className={ITEM} {...hover(c.line, handlers.onActive)}>
              <Number n={c.number} className="bg-prosecution/15 text-prosecution ring-prosecution/35" />
              <div className="grid min-w-0 gap-2">
                <p className="leading-snug">
                  <span className="sr-only">Charge {c.number}. </span>
                  {c.issue}
                </p>
                <p className="flex flex-wrap items-center gap-2">
                  <LineChip line={c.line} onJump={handlers.onJump} />
                  <Badge variant={c.severity} data-severity={c.severity}>
                    {c.severity} severity
                  </Badge>
                </p>
                <p className="min-w-0">
                  <code className="block overflow-x-auto rounded-md bg-black/30 px-2.5 py-1.5 font-mono text-xs whitespace-pre text-muted-foreground">
                    {c.quote}
                  </code>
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
      <Opening>{data.opening}</Opening>
      <ol className="grid gap-1">
        {data.answers.map((a: Answer) => {
          const charge = charges[a.charge - 1]
          return (
            <li key={a.charge} className={ITEM} {...(charge ? hover(charge.line, handlers.onActive) : {})}>
              <Number n={a.charge} className="bg-defence/15 text-defence ring-defence/35" />
              <div className="grid min-w-0 gap-2">
                <p className="leading-snug">
                  <span className="sr-only">On charge {a.charge}. </span>
                  {a.argument}
                </p>
                <p className="flex flex-wrap items-center gap-2">
                  {charge && <LineChip line={charge.line} onJump={handlers.onJump} />}
                  {a.concede && <Badge variant="defence">Conceded</Badge>}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </>
  )
}
