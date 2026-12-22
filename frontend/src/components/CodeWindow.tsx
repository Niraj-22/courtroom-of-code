import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  title: string
  children: ReactNode
  /** Controls in the title bar, such as a copy button. */
  actions?: ReactNode
  className?: string
}

/** A code window on a gradient backdrop, in the manner of a code screenshot. */
export function CodeWindow({ title, children, actions, className }: Props) {
  return (
    <div className={cn('rounded-3xl bg-gradient-to-br from-violet-400 via-purple-300 to-fuchsia-200 p-3 sm:p-6', className)}>
      <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#2b2535]/95 shadow-[0_30px_60px_-20px_rgba(45,10,90,0.7)] ring-1 ring-black/10">
        <div className="relative flex h-11 items-center px-4">
          <div className="flex gap-2" aria-hidden="true">
            <i className="size-3 rounded-full bg-white/20" />
            <i className="size-3 rounded-full bg-white/20" />
            <i className="size-3 rounded-full bg-white/20" />
          </div>
          <span
            className={cn(
              'truncate text-xs text-white/55',
              actions ? 'ml-4 min-w-0 flex-1' : 'pointer-events-none absolute inset-x-16 text-center',
            )}
          >
            {title}
          </span>
          {actions && <div className="relative ml-auto shrink-0">{actions}</div>}
        </div>
        {children}
      </div>
    </div>
  )
}
