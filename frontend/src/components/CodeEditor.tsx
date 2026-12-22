import { useRef, type Ref, type UIEvent } from 'react'
import { countLines } from '../lib/lines'
import { MAX_LINES } from '../lib/types'
import { CodeWindow } from './CodeWindow'
import { fileName, HighlightedLines } from './Highlighted'

interface Props {
  value: string
  onChange: (value: string) => void
  language: string
  describedBy?: string
  ref?: Ref<HTMLTextAreaElement>
}

/**
 * A textarea laid over a highlighted copy of its own text. The textarea does the editing and the
 * scrolling; the copy underneath follows it, so the code is coloured while it is typed.
 * It never wraps, so the line numbers always match the lines.
 */
export function CodeEditor({ value, onChange, language, describedBy, ref }: Props) {
  const layer = useRef<HTMLDivElement>(null)
  const follow = (event: UIEvent<HTMLTextAreaElement>) => {
    const box = event.currentTarget
    if (layer.current) layer.current.style.transform = `translate(${-box.scrollLeft}px, ${-box.scrollTop}px)`
  }
  const shown = value || (countLines(value) === 0 ? ' ' : value)
  return (
    <CodeWindow title={fileName('untitled', language)}>
      <div className="relative h-[26rem] font-mono text-[16px] leading-6 [tab-size:4] sm:text-[13px]">
        <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
          <div ref={layer} className="w-max min-w-full py-3 will-change-transform">
            <HighlightedLines
              code={shown}
              language={language}
              renderLine={(i, content) => (
                <div key={i} className="flex">
                  <span className="w-12 shrink-0 pr-4 text-right text-white/40 tabular-nums select-none">{i + 1}</span>
                  <span className="pr-8 whitespace-pre">{content}</span>
                </div>
              )}
            />
          </div>
        </div>
        <textarea
          ref={ref}
          value={value}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label="Code to put on trial"
          aria-describedby={describedBy}
          placeholder={`Paste up to ${MAX_LINES} lines of code here, or start from one of the cases above.`}
          onChange={(event) => onChange(event.target.value)}
          onScroll={follow}
          className="absolute inset-0 size-full resize-none overflow-auto bg-transparent py-3 pr-8 pl-12 whitespace-pre text-transparent caret-white outline-none selection:bg-white/25 placeholder:text-white/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60"
        />
      </div>
    </CodeWindow>
  )
}
