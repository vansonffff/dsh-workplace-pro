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
import { type ReactNode } from 'react';
/**
 * Wrap a slot body's element in the boundary.
 * @param label - the body's display name, used in the failure text and the log line.
 * @param children - the body's element.
 * @returns the guarded element.
 */
export declare function guarded(label: string, children: ReactNode): ReactNode;
