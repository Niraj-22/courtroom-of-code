import type { Ref } from 'react'
import { Pencil, Scale } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import samples from '../samples.json'
import { isOnTrial, type State } from '../lib/reducer'
import { LANGUAGES, MAX_LINES, type Sample } from '../lib/types'
import { countLines } from '../lib/lines'
import { MovingBorder } from './effects/MovingBorder'
import { CodeEditor } from './CodeEditor'
import { CodeView, type Pulse } from './CodeView'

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
  const nameOf = (id: string) => LANGUAGES.find(([key]) => key === id)?.[1] ?? id
  const judged = state.charges?.language ?? state.language
  const language = nameOf(judged)
  const relabelled = judged !== state.language

  return (
    <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4" aria-labelledby="evidence-heading">
      <h2 id="evidence-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold">
        The evidence
      </h2>

      {!onTrial && (
        <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Sample cases">
          {SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              aria-pressed={state.code === sample.code}
              onClick={() => onSample(sample)}
              className="grid gap-0.5 rounded-xl border bg-card px-3.5 py-3 text-left transition-colors outline-none hover:border-white/25 hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/60 aria-pressed:border-accent/70 aria-pressed:bg-accent/10"
            >
              <span className="text-sm font-semibold">{sample.title}</span>
              <span className="text-xs leading-snug text-muted-foreground">{sample.blurb}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        {onTrial ? (
          <p className="text-muted-foreground">
            Language: <strong className="font-semibold text-foreground">{language}</strong>
            {relabelled && ` (you chose ${nameOf(state.language)})`}
          </p>
        ) : (
          <label className="flex items-center gap-2 text-muted-foreground">
            Language
            <select
              value={state.language}
              onChange={(event) => onLanguage(event.target.value)}
              className="h-9 rounded-lg border border-input bg-card px-2.5 text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
            >
              {LANGUAGES.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className={cn('tabular-nums', tooLong ? 'font-semibold text-prosecution' : 'text-muted-foreground')} data-over={tooLong || undefined}>
          {count} of {MAX_LINES} lines
        </p>
      </div>

      {onTrial ? (
        <CodeView lines={lines} language={judged} charges={state.charges?.charges ?? []} rulings={state.verdict?.rulings ?? []} active={activeLine} pulse={pulse} />
      ) : (
        <CodeEditor value={state.code} onChange={onCode} language={state.language} describedBy={problem ? 'code-problem' : 'code-privacy'} ref={editorRef} />
      )}

      {problem && !onTrial && (
        <p id="code-problem" className="text-sm font-semibold text-prosecution" role="alert">
          {problem.message}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {onTrial ? (
          <Button size="lg" variant="outline" onClick={onEdit}>
            <Pencil />
            Edit the code
          </Button>
        ) : (
          <MovingBorder>
            <Button size="lg" onClick={onStart}>
              <Scale />
              Put it on trial
            </Button>
          </MovingBorder>
        )}
      </div>

      <p id="code-privacy" className="max-w-prose text-sm leading-relaxed text-muted-foreground">
        Never paste your employer’s or anyone’s private code. It is sent to a third-party AI, and nothing is stored unless
        you choose to share the case.
      </p>
    </section>
  )
}
