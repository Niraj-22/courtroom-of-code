import { cn } from '@/lib/utils'

/** After Aceternity's Spotlight: a slow violet beam from the top of the page, behind everything. */
export function Spotlight({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-x-0 top-0 h-[34rem] overflow-hidden', className)}>
      <div
        className="absolute top-[-14rem] left-1/2 h-[36rem] w-[64rem] animate-spotlight"
        style={{ background: 'radial-gradient(closest-side, oklch(0.62 0.22 295 / 0.38), transparent)' }}
      />
      <div
        className="absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]"
        style={{ backgroundImage: 'radial-gradient(oklch(1 0 0 / 0.16) 1px, transparent 1px)', backgroundSize: '22px 22px' }}
      />
    </div>
  )
}
