/**
 * The slot-body error boundary.
 *
 * The slot runtime swallows a body's render exception and leaves the seat
 * empty, so an unguarded body fails as a blank area with nothing in the
 * console pointing at the cause. `guarded()` wraps a body's element in a real
 * class boundary (React only routes render-phase errors to class boundaries —
 * a try/catch around element creation sees nothing) and draws the failure in
 * place, which turns "the panel is empty" into a readable message.
 *
 * The class-component form is required: hooks cannot catch render errors.
 * @module dsh-workplace-pro/client/guarded
 */

import { Component, type ErrorInfo, type ReactNode } from 'react'

/** What the boundary renders in place of a body that threw. */
interface GuardedState {
  error: unknown
}

/** Props: the body's label (diagnostics) and the body itself. */
interface GuardedProps {
  label: string
  children: ReactNode
}

/** Draws `children`, or the failure text when a descendant throws while rendering. */
class Boundary extends Component<GuardedProps, GuardedState> {
  override state: GuardedState = { error: undefined }

  /** Adopt the thrown value so the failed render can be replaced. */
  static getDerivedStateFromError(error: unknown): GuardedState {
    return { error }
  }

  /** Record the component stack: the seat has no other channel to the console. */
  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error(`[dsh-workplace-pro] ${this.props.label} body crashed:`, error, info.componentStack)
  }

  override render(): ReactNode {
    if (this.state.error === undefined) return this.props.children
    const message = this.state.error instanceof Error ? this.state.error.message : String(this.state.error)
    return (
      <div className="dsh-cxp-tab-note" data-dsh-codex-project-crash={this.props.label}>
        {this.props.label}渲染失败：{message}
      </div>
    )
  }
}

/**
 * Wrap a slot body's element in the boundary.
 * @param label - the body's display name, used in the failure text and the log line.
 * @param children - the body's element.
 * @returns the guarded element.
 */
export function guarded(label: string, children: ReactNode): ReactNode {
  return <Boundary label={label}>{children}</Boundary>
}
