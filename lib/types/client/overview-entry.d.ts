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
import { type ReactNode } from 'react';
import type { ClientWorkspaceView, ClientWorkspacesService, ClientSlotsService } from './context.ts';
/** The entry's cell id inside the header utilities list. */
export declare const OVERVIEW_ENTRY_ID = "dsh-workplace-pro.overview";
/** Shown when the Session belongs to no registry workspace. */
export declare const OVERVIEW_UNRESOLVED = "\u8BE5\u4F1A\u8BDD\u672A\u5F52\u5C5E\u4EFB\u4F55\u5DE5\u4F5C\u533A";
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
export declare function workspaceForSession(items: readonly ClientWorkspaceView[], sessionId: string | undefined): ClientWorkspaceView | undefined;
/** Props passed to the entry through the registration's `inject` factory. */
export interface OverviewEntryProps {
    sessionId?: string;
    workspaces: ClientWorkspacesService['list'];
    openOverview?: (workspaceId: string, path: string) => void;
}
/**
 * The entry: one 28px icon button beside the View row.
 *
 * Clicking it opens 工作区总览 preselected on this Session's workspace. When the
 * Session has no workspace (or the overview half is not mounted) it says why
 * instead of doing nothing: a header button that swallows clicks reads as a
 * broken menu bar.
 */
export declare function OverviewEntry(props: OverviewEntryProps): ReactNode;
/**
 * Register the entry on the Session header utilities list.
 * @param slots - the client slot service.
 * @param deps.workspaces - the workspace registry feed (declared in `inject`).
 * @param deps.openOverview - the mounted overview's `show`, absent when the half is off.
 * @returns the disposer.
 */
export declare function mountSessionOverviewEntry(slots: ClientSlotsService, deps: {
    workspaces: ClientWorkspacesService['list'];
    openOverview?: (workspaceId: string, path: string) => void;
}): () => void;
