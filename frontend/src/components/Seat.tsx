import type { ReactNode } from 'react'
import type { Role } from '../lib/speech'
import styles from './court.module.css'

export type SeatState = 'waiting' | 'preparing' | 'spoken'

interface Props {
  role: Role
  title: string
  state: SeatState
  /** Shown while the seat has nothing to say yet. */
  status: string
  children?: ReactNode
  aside?: ReactNode
}

/** One speaker's seat: a name plate in their colour, then what they said. */
export function Seat({ role, title, state, status, children, aside }: Props) {
  return (
    <section className={styles.seat} data-role={role} data-state={state} aria-labelledby={`seat-${role}`}>
      <header className={styles.plate}>
        <h3 id={`seat-${role}`}>{title}</h3>
        {aside}
      </header>
      <div className={styles.speech}>{state === 'spoken' ? children : <p className={styles.waiting}>{status}</p>}</div>
    </section>
  )
}
