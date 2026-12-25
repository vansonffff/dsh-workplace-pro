/**
 * Left Session tab 「工作区」.
 *
 * Registered on `conversation.view`: the product's own tab list beside
 * 对话 / 轨迹 / 上下文 / 编队. `order: 31` puts it immediately after the
 * `dsh-context` fleet tab (`order: 30`).
 *
 * The tab is a real Session View, not a header icon and not a sidebar shortcut:
 * selecting it renders the same workspace overview in the main conversation
 * area. The overview follows the current Session's workspace when it can.
 * @module dsh-workplace-pro/client/workspace-view
 */

import type { ReactNode } from 'react'

import type { ClientSlotsService } from './context.ts'

/** The entry id inside the host's `conversation.view` list. */
export const WORKSPACE_VIEW_ID = 'dsh-workplace-pro.workspace'

/** User-facing tab name. */
export const WORKSPACE_VIEW_LABEL = '工作区'

/** Immediately after dsh-context's 编队 tab, which uses order 30. */
export const WORKSPACE_VIEW_ORDER = 31

/**
 * Register the 「工作区」 tab on the Session's left-hand View row.
 * @param slots - the client slot service.
 * @param render - renders the workspace overview body while this tab is active.
 * @returns the disposer.
 */
export function mountWorkspaceView(
  slots: ClientSlotsService,
  render: (props?: { sessionId?: string }) => ReactNode,
): () => void {
  return slots.inject('conversation.view', () =>
    slots.register<{ sessionId?: string }>({
      name: 'conversation.view',
      id: WORKSPACE_VIEW_ID,
      order: WORKSPACE_VIEW_ORDER,
      label: () => WORKSPACE_VIEW_LABEL,
    }, render))
}
