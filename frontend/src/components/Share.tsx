import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ApiError, shareCase, type SharePayload } from '../lib/api'
import { CopyButton } from './CopyButton'

interface Props {
  isOpen: boolean
  onClose: () => void
  payload: SharePayload
  /** Set once this trial has been shared. Reopening shows the link instead of asking again. */
  url: string | null
  onShared: (url: string) => void
}

const SHARE_PROBLEMS: Record<string, string> = {
  bad_token: 'This trial can’t be shared any more. Put the code on trial again, then share the new one.',
}

/** Two steps on purpose: say exactly what becomes public, then agree to it. */
export default function Share({ isOpen, onClose, payload, url, onShared }: Props) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  async function publish() {
    setBusy(true)
    setProblem('')
    try {
      const result = await shareCase(payload)
      onShared(result.url)
    } catch (error) {
      const api = error instanceof ApiError ? error : null
      setProblem((api && SHARE_PROBLEMS[api.code]) ?? api?.message ?? 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const post = url ? encodeURIComponent(url) : ''
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {url ? (
          <>
            <DialogTitle>This case is public</DialogTitle>
            <DialogDescription role="status">Anyone with this link can read the code and the whole trial.</DialogDescription>
            <p className="rounded-lg bg-black/30 px-3 py-2 font-mono text-sm break-all text-judge">{url}</p>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={url} label="Copy link" variant="default" />
              <Button asChild variant="outline">
                <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${post}`} target="_blank" rel="noopener noreferrer">
                  Post on LinkedIn
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href={`https://wa.me/?text=${encodeURIComponent(`My code just stood trial. ${url}`)}`} target="_blank" rel="noopener noreferrer">
                  Send on WhatsApp
                </a>
              </Button>
            </div>
          </>
        ) : (
          <>
            <DialogTitle>Make this case public?</DialogTitle>
            <DialogDescription>
              This publishes your code and the whole trial (the charges, the defence, the verdict and the fix) at a link
              anyone can open. It can’t be taken back.
            </DialogDescription>
            <p className="text-sm text-judge">Never share code you don’t have the right to publish, such as your employer’s.</p>
            {problem && (
              <p className="text-sm font-semibold text-prosecution" role="alert">
                {problem}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="lg" disabled={busy} onClick={publish}>
                {busy ? 'Publishing…' : 'Make it public'}
              </Button>
              <Button size="lg" variant="ghost" onClick={onClose}>
                Keep it private
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
