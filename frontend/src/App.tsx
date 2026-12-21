import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Switch } from '@astryxdesign/core/Switch'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Evidence } from './components/Evidence'
import type { Pulse } from './components/CodeView'
import { FailureNotice, LimitNotice } from './components/Notice'
import { Seat, type SeatState } from './components/Seat'
import { DefenceSpeech, ProsecutionSpeech } from './components/Speeches'
import type { GavelRef } from './figures/Gavel'
import type { SharePayload } from './lib/api'
import { useReadAloud } from './lib/useReadAloud'
import { useTrial } from './lib/useTrial'
import type { Sample } from './lib/types'
import styles from './app.module.css'

// The verdict, its diff, the share dialog and the gavel are only needed once a trial gets going.
const loadVerdict = () => import('./components/Verdict')
const Verdict = lazy(loadVerdict)
const Share = lazy(() => import('./components/Share'))
const Gavel = lazy(() => import('./figures/Gavel').then((m) => ({ default: m.Gavel })))

const WORDS = { not_guilty: 'not guilty', guilty: 'guilty', guilty_with_fixes: 'guilty, with fixes' }

export default function App() {
  const { state, dispatch, start, reset, edit } = useTrial()
  const readAloud = useReadAloud(state)
  const [active, setActive] = useState<number | null>(null)
  const [pulse, setPulse] = useState<Pulse | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [shared, setShared] = useState<{ token: string; url: string } | null>(null)
  const gavel = useRef<GavelRef>(null)
  const courtHeading = useRef<HTMLHeadingElement>(null)
  const evidenceHeading = useRef<HTMLHeadingElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const phase = useRef(state.phase)

  // Move focus to whichever part the visitor just handed over to.
  useEffect(() => {
    const before = phase.current
    phase.current = state.phase
    if (before === state.phase) return
    if (state.phase === 'starting') courtHeading.current?.focus()
    else if (state.phase === 'idle' && before !== 'idle') editor.current?.focus()
  }, [state.phase])

  // The gavel comes down when the verdict does. Its chunk is fetched in advance.
  useEffect(() => {
    if (state.verdict) gavel.current?.strike()
  }, [state.verdict])
  useEffect(() => {
    if (state.charges) void loadVerdict()
  }, [state.charges])

  const jump = useCallback((line: number) => {
    setActive(line)
    setPulse({ line, nonce: Date.now() })
  }, [])

  // A new trial, or going back to the editor, leaves nothing highlighted.
  const clearMarks = () => {
    setActive(null)
    setPulse(null)
  }
  const begin = () => {
    clearMarks()
    void start()
  }
  const editCode = (code: string) => {
    clearMarks()
    edit(code)
  }
  const backToEditor = () => {
    clearMarks()
    reset()
  }
  const chooseSample = (sample: Sample) => {
    clearMarks()
    dispatch({ type: 'sample', code: sample.code, language: sample.language })
  }
  const another = () => {
    clearMarks()
    reset()
    edit('')
    evidenceHeading.current?.focus()
  }

  const { charges, defence, verdict } = state
  const streaming = state.phase === 'starting' || state.phase === 'streaming'
  const failed = state.phase === 'error'
  const noCharges = !!charges && charges.charges.length === 0

  const prosecutor: SeatState = charges ? 'spoken' : state.phase === 'starting' ? 'preparing' : 'waiting'
  const advocate: SeatState = defence ? 'spoken' : charges && !noCharges && streaming ? 'preparing' : 'waiting'
  const judge: SeatState = verdict ? 'spoken' : (defence || noCharges) && streaming ? 'preparing' : 'waiting'

  const announce = verdict
    ? `Verdict: ${WORDS[verdict.verdict]}.`
    : failed
      ? '' // the failure notice is an alert of its own
      : judge === 'preparing'
        ? `${defence ? 'The defence has spoken. ' : 'The prosecution brought no charges. '}The judge is preparing.`
        : advocate === 'preparing'
          ? 'The prosecution has spoken. The defence is preparing.'
          : prosecutor === 'preparing'
            ? 'The prosecution is preparing.'
            : ''

  const canShare = state.phase === 'done' && !!state.token && !!verdict && !!charges
  const payload: SharePayload | null = canShare
    ? {
        code: state.tried,
        language: state.language,
        charges: charges!,
        defence,
        verdict: verdict!,
        token: state.token!,
      }
    : null
  const sharedUrl = shared && shared.token === state.token ? shared.url : null

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <p className={styles.wordmark}>Courtroom of Code</p>
      </header>

      <div className={styles.intro}>
        <h1>Put your code on trial.</h1>
        <p>A prosecutor, a defence attorney and a judge argue over its exact lines. Then comes the verdict and a fix.</p>
      </div>

      <main className={styles.grid}>
        <Evidence
          state={state}
          activeLine={active}
          pulse={pulse}
          headingRef={evidenceHeading}
          editorRef={editor}
          onCode={editCode}
          onLanguage={(language) => dispatch({ type: 'language', language })}
          onSample={chooseSample}
          onStart={begin}
          onEdit={backToEditor}
        />

        <section className={styles.court} aria-labelledby="court-heading">
          <div className={styles.courtHead}>
            <h2 id="court-heading" ref={courtHeading} tabIndex={-1}>
              The court
            </h2>
            {readAloud.available && (
              <Switch label="Read aloud" value={readAloud.on} onChange={(on) => readAloud.toggle(on)} />
            )}
          </div>

          <p className="visually-hidden" role="status">
            {announce}
          </p>

          <Seat
            role="prosecutor"
            title="Prosecution"
            state={prosecutor}
            status={prosecutor === 'preparing' ? 'The prosecution is preparing.' : 'Waiting for a case to be put on trial.'}
          >
            {charges && <ProsecutionSpeech data={charges} onActive={setActive} onJump={jump} />}
          </Seat>

          <Seat
            role="defence"
            title="Defence"
            state={advocate}
            status={
              advocate === 'preparing'
                ? 'The defence is preparing.'
                : noCharges
                  ? 'No charges, so no defence is needed.'
                  : 'Waits for the prosecution.'
            }
          >
            {defence && charges && (
              <DefenceSpeech data={defence} charges={charges.charges} onActive={setActive} onJump={jump} />
            )}
          </Seat>

          <Seat
            role="judge"
            title="Judge"
            state={judge}
            status={
              judge === 'preparing'
                ? 'The judge is preparing.'
                : failed
                  ? 'The court did not reach a verdict.'
                  : 'Waits to hear both sides.'
            }
            aside={
              <div className={styles.gavel} aria-hidden="true">
                <Suspense fallback={null}>
                  <Gavel ref={gavel} className={styles.gavelFigure} />
                </Suspense>
              </div>
            }
          >
            {verdict && charges && (
              <ErrorBoundary message="The verdict couldn’t load. Reload the page and try again.">
                <Suspense fallback={<p>The judge is writing it up.</p>}>
                  <Verdict
                    verdict={verdict}
                    charges={charges.charges}
                    onActive={setActive}
                    onJump={jump}
                    canShare={canShare}
                    isShared={!!sharedUrl}
                    onShare={() => setShareOpen(true)}
                    onAnother={another}
                  />
                </Suspense>
              </ErrorBoundary>
            )}
          </Seat>

          {state.limited && <LimitNotice key={`${state.limited.code}-${state.limited.retryAfter}`} limited={state.limited} onRetry={begin} />}
          {failed && state.error && (
            <FailureNotice message={state.error.message} hasProgress={!!charges} onRetry={begin} />
          )}
        </section>
      </main>

      {payload && (
        <ErrorBoundary message="The share window couldn’t load. Reload the page and try again.">
          <Suspense fallback={null}>
            <Share
              isOpen={shareOpen}
              onClose={() => setShareOpen(false)}
              payload={payload}
              url={sharedUrl}
              onShared={(url) => setShared({ token: payload.token, url })}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      <footer className={styles.footer}>
        <p>
          Built by{' '}
          <a href="https://niraj-chordia.vercel.app/" target="_blank" rel="noopener noreferrer">
            Niraj Chordia
          </a>
        </p>
      </footer>
    </div>
  )
}
