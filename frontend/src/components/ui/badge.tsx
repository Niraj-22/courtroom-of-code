import type * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold',
  {
    variants: {
      variant: {
        default: 'border-input bg-white/5 text-foreground',
        high: 'border-prosecution/40 bg-prosecution/15 text-prosecution',
        medium: 'border-judge/40 bg-judge/15 text-judge',
        low: 'border-input bg-white/5 text-muted-foreground',
        defence: 'border-defence/40 bg-defence/15 text-defence',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

function Badge({ className, variant, ...props }: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge }
