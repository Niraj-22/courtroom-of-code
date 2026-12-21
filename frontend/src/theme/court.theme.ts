import { defineTheme } from '@astryxdesign/core/theme'

// The colours themselves live in tokens.css.

/** Night court. It only draws dark. */
export const colorModes = ['dark']

const ground = 'var(--ground)'
const raised = 'var(--raised)'
const raised2 = 'var(--raised-2)'
const line = 'var(--line)'
const rail = 'var(--rail)'
const ink = 'var(--ink)'
const dim = 'var(--dim)'
const brass = 'var(--judge)'
const onParty = 'var(--on-party)'
const red = 'var(--prosecutor)'
const green = 'var(--add)'

export const courtTheme = defineTheme({
  name: 'court',
  typography: {
    scale: { base: 16, ratio: 1.2 },
    body: { family: 'Hanken Grotesk Variable', fallbacks: 'ui-sans-serif, sans-serif' },
    heading: { family: 'Alfa Slab One', fallbacks: 'Georgia, serif', weight: '400' },
  },
  radius: { base: 4, multiplier: 1 },
  tokens: {
    '--color-background-body': ground,
    '--color-background-surface': raised,
    '--color-background-card': raised,
    '--color-background-popover': raised2,
    '--color-background-muted': raised2,
    '--color-neutral': raised2,
    '--color-track': ground,
    '--color-text-primary': ink,
    '--color-text-secondary': dim,
    '--color-text-disabled': rail,
    '--color-text-accent': brass,
    '--color-text-error': red,
    '--color-text-success': green,
    '--color-icon-primary': ink,
    '--color-icon-secondary': dim,
    '--color-icon-accent': brass,
    '--color-icon-error': red,
    '--color-icon-success': green,
    '--color-accent': brass,
    '--color-accent-muted': raised2,
    '--color-on-accent': onParty,
    '--color-border': line,
    '--color-border-emphasized': rail,
    '--color-border-control': rail,
    '--color-border-error': red,
    '--color-border-success': green,
    '--color-error': red,
    '--color-on-error': onParty,
    '--color-success': green,
    '--color-on-success': onParty,
    '--focus-outline-color': brass,
    '--size-element-md': '46px',
    '--size-element-lg': '54px',
  },
  components: {
    button: {
      base: { fontWeight: '650' },
      'size:lg': { paddingInline: '24px' },
      'size:md': { paddingInline: '20px' },
    },
  },
})
