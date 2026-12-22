import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Props {
  text: string
  label: string
  variant?: 'default' | 'secondary' | 'outline' | 'ghost'
  size?: 'default' | 'sm' | 'lg'
  className?: string
}

export function CopyButton({ text, label, variant = 'outline', size = 'default', className }: Props) {
  const [result, setResult] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setResult('Copied')
    } catch {
      setResult('Select the text to copy it')
    }
    setTimeout(() => setResult(''), 2000)
  }
  return (
    <Button type="button" variant={variant} size={size} className={className} onClick={copy}>
      {result === 'Copied' ? <Check /> : <Copy />}
      {result || label}
    </Button>
  )
}
