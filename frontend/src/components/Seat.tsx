import type { ReactNode } from 'react'
import { Landmark, Shield, Siren } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Role } from '../lib/speech'

export type SeatState = 'waiting' | 'preparing' | 'spoken'

const ROLES = {
  prosecutor: { Icon: Siren, text: 'text-prosecution', avatar: 'bg-prosecution/15 text-prosecution ring-prosecution/35', bar: 'bg-prosecution', glow: 'shadow-[0_0_48px_-22px_var(--prosecution)]' },
  defence: { Icon: Shield, text: 'text-defence', avatar: 'bg-defence/15 text-defence ring-defence/35', bar: 'bg-defence', glow: 'shadow-[0_0_48px_-22px_var(--defence)]' },
  judge: { Icon: Landmark, text: 'text-judge', avatar: 'bg-judge/15 text-judge ring-judge/35', bar: 'bg-judge', glow: 'shadow-[0_0_48px_-22px_var(--judge)]' },
} satisfies Record<Role, object>

interface Props {
  role: Role
  title: string
  state: SeatState
  /** Shown while the seat has nothing to say yet. */
  status: string
  children?: ReactNode
  aside?: ReactNode
}

/** One speaker's seat: an avatar and name in their colour, then what they said. */
export function Seat({ role, title, state, status, children, aside }: Props) {
  const { Icon, text, avatar, bar, glow } = ROLES[role]
  return (
    <section
      data-role={role}
      data-state={state}
      aria-labelledby={`seat-${role}`}
      className={cn(
        'relative overflow-hidden rounded-2xl border p-5 transition-all duration-500',
        state === 'waiting' ? 'border-dashed bg-transparent' : 'bg-card',
        state === 'spoken' && glow,
      )}
    >
      {state === 'spoken' && <span aria-hidden="true" className={cn('absolute inset-y-0 left-0 w-1', bar)} />}
      <header className="flex items-center gap-3">
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-full ring-1', avatar)}>
          <Icon className="size-[18px]" />
        </span>
        <h3 id={`seat-${role}`} className={cn('text-base font-semibold', text)}>
          {title}
        </h3>
        {state === 'preparing' && <span aria-hidden="true" className={cn('size-2 animate-pulse rounded-full', bar)} />}
        {aside && <div className="ml-auto">{aside}</div>}
      </header>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3">
        {state === 'spoken' ? (
          children
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{status}</p>
            {state === 'preparing' && (
              <div aria-hidden="true" className="grid gap-2">
                <div className="h-3 w-11/12 animate-pulse rounded bg-white/10" />
                <div className="h-3 w-8/12 animate-pulse rounded bg-white/10" />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
