import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  message: string
}

/** A part that loads on demand can fail to load (a dropped connection). That must not blank the page. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    return this.state.failed ? <p role="alert">{this.props.message}</p> : this.props.children
  }
}
