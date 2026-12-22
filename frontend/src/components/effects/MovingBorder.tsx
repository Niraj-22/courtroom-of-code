import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** After Aceternity's Moving Border: a light that travels round the edge of the main action. */
export function MovingBorder({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('relative inline-flex overflow-hidden rounded-xl p-[1.5px]', className)}>
      <span
        aria-hidden="true"
        className="absolute inset-[-120%] animate-border-spin"
        style={{ background: 'conic-gradient(from 0deg, transparent 0 62%, oklch(0.8 0.17 300) 82%, oklch(0.85 0.14 85) 92%, transparent 100%)' }}
      />
      <span className="relative inline-flex rounded-[10px] bg-background">{children}</span>
    </span>
  )
}
