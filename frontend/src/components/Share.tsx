import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { ApiError, shareCase, type SharePayload } from '../lib/api'
import { CopyButton } from './CopyButton'
import styles from './share.module.css'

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
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onClose()} width={460} padding={6}>
      {url ? (
        <div className={styles.body}>
          <DialogHeader title="This case is public" onOpenChange={(open) => !open && onClose()} />
          <p role="status">Anyone with this link can read the code and the whole trial.</p>
          <p className={styles.link}>{url}</p>
          <div className={styles.actions}>
            <CopyButton text={url} label="Copy link" variant="primary" />
            <Button
              label="Post on LinkedIn"
              variant="secondary"
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${post}`}
              target="_blank"
              rel="noopener noreferrer"
            />
            <Button
              label="Send on WhatsApp"
              variant="secondary"
              href={`https://wa.me/?text=${encodeURIComponent(`My code just stood trial. ${url}`)}`}
              target="_blank"
              rel="noopener noreferrer"
            />
          </div>
        </div>
      ) : (
        <div className={styles.body}>
          <DialogHeader title="Make this case public?" onOpenChange={(open) => !open && onClose()} />
          <p>
            This publishes your code and the whole trial (the charges, the defence, the verdict and the fix) at a link
            anyone can open. It can’t be taken back.
          </p>
          <p className={styles.warn}>Never share code you don’t have the right to publish, such as your employer’s.</p>
          {problem && (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
          <div className={styles.actions}>
            <Button label="Make it public" variant="primary" size="lg" isLoading={busy} onClick={publish} />
            <Button label="Keep it private" variant="ghost" size="lg" onClick={onClose} />
          </div>
        </div>
      )}
    </Dialog>
  )
}
