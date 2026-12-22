import type { ReactNode } from 'react'
import { Highlight, type PrismTheme } from 'prism-react-renderer'

/** The palette of the reference window: pink keywords, yellow strings, green names, blue tags. */
export const syntaxTheme: PrismTheme = {
  plain: { color: '#f8f8f2', backgroundColor: 'transparent' },
  styles: [
    { types: ['keyword', 'selector', 'important', 'atrule'], style: { color: '#ff6b9d' } },
    { types: ['string', 'char', 'attr-value', 'template-string', 'inserted'], style: { color: '#ffe66d' } },
    { types: ['function', 'class-name', 'builtin'], style: { color: '#6ee7b7' } },
    { types: ['tag', 'attr-name', 'namespace'], style: { color: '#38bdf8' } },
    { types: ['comment', 'prolog', 'doctype', 'cdata'], style: { color: '#a39cc0', fontStyle: 'italic' } },
    { types: ['number', 'boolean', 'constant', 'symbol', 'deleted'], style: { color: '#ffb86c' } },
    { types: ['operator', 'punctuation', 'entity', 'url'], style: { color: '#e9e4f7' } },
    { types: ['variable', 'property', 'regex'], style: { color: '#f8f8f2' } },
  ],
}

/** The grammars that ship with the highlighter are limited, so close relatives stand in. */
const GRAMMAR: Record<string, string> = {
  python: 'python', javascript: 'javascript', typescript: 'typescript', go: 'go', rust: 'rust',
  c: 'c', cpp: 'cpp', sql: 'sql', java: 'cpp', csharp: 'cpp', php: 'cpp', ruby: 'python', other: 'plain',
} // fmt: skip

const EXTENSION: Record<string, string> = {
  python: 'py', javascript: 'js', typescript: 'ts', java: 'java', go: 'go', rust: 'rs', c: 'c',
  cpp: 'cpp', csharp: 'cs', php: 'php', ruby: 'rb', sql: 'sql', other: 'txt',
} // fmt: skip

export const fileName = (stem: string, language: string) => `${stem}.${EXTENSION[language] ?? 'txt'}`

/** Highlighted code, one line at a time, so a caller can wrap each line however it needs. */
export function HighlightedLines({
  code,
  language,
  renderLine,
}: {
  code: string
  language: string
  renderLine: (index: number, content: ReactNode) => ReactNode
}) {
  return (
    <Highlight theme={syntaxTheme} code={code} language={GRAMMAR[language] ?? 'plain'}>
      {({ tokens, getTokenProps }) => (
        <>
          {tokens.map((line, i) =>
            renderLine(
              i,
              line.map((token, k) => {
                const { key: _key, ...props } = getTokenProps({ token })
                return <span key={k} {...props} />
              }),
            ),
          )}
        </>
      )}
    </Highlight>
  )
}
