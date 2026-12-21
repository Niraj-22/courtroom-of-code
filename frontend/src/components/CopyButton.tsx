import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'

interface Props {
  text: string
  label: string
  variant?: 'primary' | 'secondary' | 'ghost'
  className?: string
}

export function CopyButton({ text, label, variant = 'secondary', className }: Props) {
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
  return <Button label={result || label} variant={variant} onClick={copy} className={className} />
}
