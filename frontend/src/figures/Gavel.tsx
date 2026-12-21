import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { figure, HL, type GavelHandle } from './gavel.generated'

export interface GavelRef {
  /** Bring the gavel down on the block, as when a verdict is read. */
  strike: () => void
}

export function Gavel({ className, ref }: { className?: string; ref?: Ref<GavelRef> }) {
  const stage = useRef<HTMLDivElement>(null)
  const handle = useRef<GavelHandle>(null)

  useEffect(() => {
    const host = stage.current!
    HL.inject(document)
    const svg = HL.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true' }, host)
    const gavel = figure.mount({ stage: host, svg, read: { textContent: null } }, figure.range[1])
    handle.current = gavel
    return () => {
      gavel.destroy()
      svg.remove()
      handle.current = null
    }
  }, [])

  useImperativeHandle(ref, () => ({ strike: () => handle.current?.strike() }), [])

  return <div ref={stage} data-hairline="gavel" aria-hidden="true" className={className} />
}
