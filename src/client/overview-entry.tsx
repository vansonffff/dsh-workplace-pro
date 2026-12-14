/**
 * Session-header 「工作区总览」 entry.
 *
 * The product's View row already opens a View *of the Session*; this entry opens
 * the workspace that Session belongs to, so it sits beside it in the Session
 * header and needs no picker of its own: the Session id the slot hands the entry
 * is the only input, and the workspace registry's `sessionIds` is the mapping.
 *
 * Registered on `conversation.session.header.utilities`, a `scope: 'session'`
 * list. DSH 0.3.0's owner props for this seat intentionally contain no values;
 * the `sessionId` reaches an entry through the slot registration's `inject`
 * factory. Declaring this on the View row's More menu instead would have meant
 * guessing that slot's row protocol, which publishes no session id.
 * @module dsh-workplace-pro/client/overview-entry
 */

import { createElement, useState, type ReactNode } from 'react'
import { IconWorkspaceTreeOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'

import type { ClientWorkspaceView, ClientWorkspacesService, ClientSlotsService } from './context.ts'

/** The entry's cell id inside the header utilities list. */
export const OVERVIEW_ENTRY_ID = 'dsh-workplace-pro.overview'

/** Shown when the Session belongs to no registry workspace. */
export const OVERVIEW_UNRESOLVED = '该会话未归属任何工作区'

/**
 * The workspace one Session belongs to.
 *
 * `workspaces.list`'s snapshot is the only public face that carries the relation
 * (`sessionIds`); the same field is what the overview itself reads when it has to
 * fall back to the Session on screen.
 * @param items - the client workspace registry snapshot items.
 * @param sessionId - the Session the header row belongs to.
 * @returns the owning workspace, or `undefined` when this Session has none.
 */
export function workspaceForSession(
  items: readonly ClientWorkspaceView[],
  sessionId: string | undefined,
): ClientWorkspaceView | undefined {
  if (typeof sessionId !== 'string' || sessionId === '') return undefined
  return items.find(item => item.sessionIds?.includes(sessionId))
}

/** Props passed to the entry through the registration's `inject` factory. */
export interface OverviewEntryProps {
  sessionId?: string
  workspaces: ClientWorkspacesService['list']
  openOverview?: (workspaceId: string, path: string) => void
}

/**
 * The entry: one 28px icon button beside the View row.
 *
 * Clicking it opens 工作区总览 preselected on this Session's workspace. When the
 * Session has no workspace (or the overview half is not mounted) it says why
 * instead of doing nothing: a header button that swallows clicks reads as a
 * broken menu bar.
 */
export function OverviewEntry(props: OverviewEntryProps): ReactNode {
  const { sessionId, workspaces, openOverview } = props
  const [hint, setHint] = useState<string | undefined>(undefined)
  const open = (): void => {
    const workspace = workspaceForSession(workspaces.getSnapshot().items, sessionId)
    if (workspace === undefined || typeof openOverview !== 'function') {
      setHint(OVERVIEW_UNRESOLVED)
      return
    }
    setHint(undefined)
    openOverview(workspace.workspaceId, workspace.path)
  }
  return createElement('span', { className: 'dsh-wp-overview-entry' },
    createElement('button', {
      type: 'button',
      className: 'dsh-wp-files-tool',
      'data-dsh-workplace-overview-entry': '',
      title: '工作区总览',
      'aria-label': '工作区总览',
      onClick: open,
    }, createElement(IconWorkspaceTreeOutlineRegular)),
    hint === undefined
      ? null
      : createElement('span', { role: 'status', className: 'dsh-wp-overview-entry-hint' }, hint),
  )
}

/**
 * Register the entry on the Session header utilities list.
 * @param slots - the client slot service.
 * @param deps.workspaces - the workspace registry feed (declared in `inject`).
 * @param deps.openOverview - the mounted overview's `show`, absent when the half is off.
 * @returns the disposer.
 */
export function mountSessionOverviewEntry(
  slots: ClientSlotsService,
  deps: {
    workspaces: ClientWorkspacesService['list']
    openOverview?: (workspaceId: string, path: string) => void
  },
): () => void {
  return slots.inject('conversation.session.header.utilities', () =>
    slots.register<OverviewEntryProps>({
      name: 'conversation.session.header.utilities',
      id: OVERVIEW_ENTRY_ID,
      order: 10,
      label: () => '工作区总览',
      // The host contract: list seats pass no owner-specific props; the
      // session id is delivered only to this factory and spread into the
      // entry component. Reading `props.sessionId` off owner props was always
      // undefined in Desktop 0.3.0, so the entry could never resolve.
      inject: (sessionId: string) => ({
        sessionId,
        workspaces: deps.workspaces,
        openOverview: deps.openOverview,
      }),
    }, props => createElement(OverviewEntry, props)))
}
