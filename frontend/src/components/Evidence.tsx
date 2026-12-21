import type { Ref } from 'react'
import { Button } from '@astryxdesign/core/Button'
import samples from '../samples.json'
import { isOnTrial, type State } from '../lib/reducer'
import { LANGUAGES, MAX_LINES, type Sample } from '../lib/types'
import { countLines } from '../lib/lines'
import { CodeEditor } from './CodeEditor'
import { CodeView, type Pulse } from './CodeView'
import styles from './evidence.module.css'

const SAMPLES = samples as Sample[]

interface Props {
  state: State
  activeLine: number | null
  pulse: Pulse | null
  headingRef: Ref<HTMLHeadingElement>
  editorRef: Ref<HTMLTextAreaElement>
  onCode: (code: string) => void
  onLanguage: (language: string) => void
  onSample: (sample: Sample) => void
  onStart: () => void
  onEdit: () => void
}

export function Evidence({ state, activeLine, pulse, headingRef, editorRef, onCode, onLanguage, onSample, onStart, onEdit }: Props) {
  const onTrial = isOnTrial(state)
  const count = countLines(onTrial ? state.tried : state.code)
  const tooLong = count > MAX_LINES
  const problem = state.inputError
  const lines = state.tried.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/\n+$/, '').split('\n')
  const language = LANGUAGES.find(([id]) => id === state.language)?.[1] ?? state.language

  return (
    <section className={styles.evidence} aria-labelledby="evidence-heading">
      <h2 id="evidence-heading" ref={headingRef} tabIndex={-1}>
        The evidence
      </h2>

      {!onTrial && (
        <div className={styles.samples} role="group" aria-label="Sample cases">
          {SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className={styles.sample}
              aria-pressed={state.code === sample.code}
              onClick={() => onSample(sample)}
            >
              <span className={styles.sampleTitle}>{sample.title}</span>
              <span className={styles.sampleBlurb}>{sample.blurb}</span>
            </button>
          ))}
        </div>
      )}

      <div className={styles.controls}>
        {onTrial ? (
          <p className={styles.language}>
            Language: <strong>{language}</strong>
          </p>
        ) : (
          <label className={styles.language}>
            Language
            <select value={state.language} onChange={(event) => onLanguage(event.target.value)}>
              {LANGUAGES.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className={styles.count} data-over={tooLong || undefined}>
          {count} of {MAX_LINES} lines
        </p>
      </div>

      {onTrial ? (
        <CodeView lines={lines} charges={state.charges?.charges ?? []} rulings={state.verdict?.rulings ?? []} active={activeLine} pulse={pulse} />
      ) : (
        <CodeEditor value={state.code} onChange={onCode} describedBy={problem ? 'code-problem' : 'code-privacy'} ref={editorRef} />
      )}

      {problem && !onTrial && (
        <p id="code-problem" className={styles.problem} role="alert">
          {problem.message}
        </p>
      )}

      <div className={styles.actions}>
        {onTrial ? (
          <Button label="Edit the code" variant="secondary" size="lg" onClick={onEdit} />
        ) : (
          <Button label="Put it on trial" variant="primary" size="lg" onClick={onStart} />
        )}
      </div>

      <p id="code-privacy" className={styles.privacy}>
        Never paste your employer’s or anyone’s private code. It is sent to a third-party AI, and nothing is stored unless
        you choose to share the case.
      </p>
    </section>
  )
}
