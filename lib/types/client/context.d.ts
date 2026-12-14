import type { ComponentType } from 'react';
import type { IconProps } from '@deepseek-ai/dsh-client-ui-primitives/client';
/**
 * Client-half Context for dsh-workplace-pro. The client runtime's Context
 * is a local face: upstream `declare module 'cordis'` augmentations do not
 * reach it, so the plugin declares the services it uses structurally (see
 * DSH-better-sidebar/src/context-types.ts for the full pattern). Only the
 * slices the plugin touches are restated; drift from upstream is contained
 * to this file.
 */
/** One registered workspace row (subset of the wire WorkspaceView). */
export interface ClientWorkspaceView {
    /** The record id (0.2.x through 0.3.0-rc.1 spell it `workspaceId`). */
    workspaceId: string;
    /** Fallback id spelling some host builds use for the same record. */
    id?: string;
    sessionIds?: readonly string[];
    /** Canonical directory path (host-side realpath canon). */
    path: string;
    /** Display title (defaults to the path basename at create). */
    title: string;
}
/**
 * The record id of one workspace row, tolerating both wire spellings.
 *
 * Host routes key their writes on this id (`PUT /dirs { workspaceId, dirs }`);
 * sending `undefined` makes the host reject the body with 400 rather than say
 * which field is missing, so every reader goes through here instead of touching
 * one spelling directly.
 */
export declare function workspaceRecordId(workspace: {
    workspaceId?: string;
    id?: string;
} | undefined): string | undefined;
/** The workspace registry snapshot the dialog reads for record identities. */
export interface ClientWorkspaceListState {
    items: readonly ClientWorkspaceView[];
}
/** The workspaces-service face the client bundle consumes (subset of the real surface). */
export interface ClientWorkspacesService {
    /** The workspace registry feed (record main-workspace identities). */
    list: {
        getSnapshot(): ClientWorkspaceListState;
        subscribe(fn: () => void): () => void;
    };
    /**
     * Register an existing path as a core Workspace (idempotent). Returns the
     * wire `WorkspaceView` — its id field is `workspaceId`.
     */
    create(input: {
        path: string;
    }): Promise<{
        workspaceId: string;
    }>;
}
/**
 * The native right sidebar's two extension faces, restated structurally (like
 * the workspaces slice: upstream augmentations do not reach this bundle).
 *
 * The product owns the column, its tab strip and its lifetime; this plugin
 * contributes a *type* (`ctx.sidebarRightTabs.register`) and a body (a keyed
 * `sidebar.right.pane.tab` slot), and navigates through the controller
 * (`ctx.sidebarRight`). Nothing here is per-tab state — a body receives its tab
 * record through the slot framework.
 *
 * Source of truth: `@deepseek-ai/dsh-client-ui-sidebar-right`'s
 * `tab-registry.d.ts` / `service.d.ts` (0.1.5-rc.1). Only the slices consumed
 * are restated; drift is contained to this file.
 */
/** One guide capsule a type offers on the guide page. */
export interface ClientSidebarGuideEntry {
    /** Ascending position among every registered type's entries. */
    order: number;
    /** The capsule's title, read on every render (a language change needs no re-registration). */
    title: () => string;
    /** One line under the title. */
    description?: () => string;
    /** Glyph drawn before the title; the guide draws its own cube placeholder when absent. */
    icon?: ComponentType<IconProps>;
}
/** One registered tab type: its static face, and nothing else. */
export interface ClientSidebarTabDefinition {
    /** This implementation's identity, unique across every registration; also the key its body registers under. */
    id: string;
    /** Type discriminator: what `openTab` names. */
    kind: string;
    /**
     * Resource-address globs this type recognizes; omit for a page type. A
     * pattern containing `:` matches the whole address.
     */
    patterns?: readonly string[];
    /** Ranking band; defaults to `extension` (a type from outside the product). */
    priority?: 'extension' | 'builtin' | 'fallback';
    /** Veto an address the globs matched. */
    canOpen?: (address: string) => boolean;
    /** The tab chip's initial text, captured into the layout record at open time. */
    title: (address: string) => string;
    /** Entry boxes for the guide page. Omit to stay off it. */
    guide?: readonly ClientSidebarGuideEntry[];
}
/** The tab-type registry (stage one of a tab type's registration). */
export interface ClientSidebarRightTabsService {
    /** Contribute one type for the caller's lifetime. Throws on a duplicate id or an uncoexistent kind. */
    register(definition: ClientSidebarTabDefinition): () => void;
}
/** How a caller wants an address placed. */
export interface ClientSidebarPlacement {
    /** Focus an already-open tab of the same content instead of opening a new one (defaults to true). */
    revealIfOpened?: boolean;
}
/** The navigation controller (`ctx.sidebarRight`). */
export interface ClientSidebarRightService {
    /** 当前原生右栏挂载的普通会话。主面板没有挂载的会话。 */
    readonly mounted?: {
        getSnapshot(): string | undefined;
        subscribe(listener: () => void): () => void;
    };
    /** Open a `dsh-resource://` address; throws when no type claims it. Reveals the column in the same step. */
    openResource(address: string, options?: ClientSidebarPlacement & {
        kind?: string;
        params?: unknown;
    }): void;
    /** Open a page type by kind; throws when nothing registered the kind. */
    openTab(kind: string, options?: ClientSidebarPlacement & {
        params?: unknown;
    }): void;
    /** Whether the column is expanded for the current Session. */
    isExpanded(): boolean;
}
/** One session scope: the session id plus its working directory. */
export interface SidebarTabScope {
    sessionId: string;
    cwd?: string;
}
/** One session row of the client session projection (subset actually consumed). */
export interface ClientSessionSummary {
    displayTitle?: string;
    /** The session's working directory; absent while the projection is cold. */
    cwd?: string;
}
/** The session list snapshot: rows keyed by session id. */
export interface ClientSessionListState {
    byId: Record<string, ClientSessionSummary | undefined>;
}
/**
 * The client runtime context face the tab and the `@` source consume: the
 * conversation service (`get('conversation')`) plus the session registry —
 * both reached lazily so a missing service degrades to a logged no-op, never a
 * crash. The session list carries each session's cwd, which the `@` source
 * needs to resolve the project roots its candidates come from.
 */
export interface ClientRuntimeContext {
    /** Both members are reached through optional chaining by their consumers, so
     *  the plugin's own `Context` satisfies this face without a cast. */
    get?(service: string): unknown;
    sessions?: {
        scope(sessionId: string): unknown;
        list?: {
            getSnapshot(): ClientSessionListState;
        };
    };
}
/** One reference-chip occurrence in the composer draft (clipboard coordinates). */
export interface DraftOccurrence {
    /** Clipboard offset of the chip's clipboard projection. */
    offset: number;
    /** Length of the chip's clipboard projection. */
    length: number;
}
/** The composer draft input face (subset of the conversation service). */
export interface DraftInput {
    input: {
        for(sessionScope: unknown): {
            state: {
                getSnapshot(): {
                    /** Clipboard-text projection of the editor document (chips expanded). */
                    draft: string;
                    /** Reference-chip occurrences, in clipboard coordinates. */
                    occurrences: readonly DraftOccurrence[];
                    /** Input revision (CAS for every slash/input-* edit). */
                    draftRev: number;
                };
            };
            setDraft(text: string): void;
        };
    };
}
/**
 * One inline file-reference chip the plugin injects into the composer. The
 * draft holds one placeholder per chip; the owner supplies the user-facing
 * projections at insert time (label = the chip text, clipboardText = the
 * copy/persistence form), and a registered source's codec serializes `ref`
 * into the model context on submit. `source` must name a registered source.
 */
export interface FileReferenceInsert {
    source: string;
    ref: string;
    label: string;
    clipboardText: string;
    /** Chip glyph: a directory renders as a folder, a file as a file. */
    appearance?: 'file' | 'folder' | 'session';
}
/**
 * A zero-width insertion span in DETECT coordinates (the plane the composer's
 * `slash/input-insert-reference` expects, where each chip counts as one U+FFFC),
 * plus the CAS revision. `start`/`end` are equal (a collapsed span at the true
 * detect end); `draftRev` must be the current input revision or the edit is
 * rejected.
 */
export interface FileReferenceSpan {
    /** Detect offset of the insertion point (must equal `end`). */
    start: number;
    /** Detect offset of the insertion point (must equal `start`). */
    end: number;
    /** Input revision (CAS). */
    draftRev: number;
}
/** The client input-trigger service face (subset actually consumed). */
export interface ClientInputTriggerService {
    registerSource(source: unknown): () => void;
}
/** One slot registration: the seat's name, the dispatch key, and the business share. */
export interface ClientSlotRegistration {
    /** The seat's name (`sidebar.right.pane.tab` here). */
    name: string;
    /** The dispatch key — for a tab body, the tab type's `id`. */
    key?: string;
    id?: string;
    order?: number;
    label?: () => string;
    children?: Record<string, {
        kind: 'single';
        scope: 'session';
    }>;
    /** Locale namespace handed to the body as `t`. */
    locale?: string;
    /** The business-share factory; its return value is spread into the body's props. */
    inject?: (...args: never[]) => Record<string, unknown>;
}
/**
 * The slot registry face (subset consumed). Declaring a seat is claiming it:
 * `inject` defers registration until the parent that declares the seat has
 * mounted it, which is the supported way to register into a child seat
 * (`sidebar.right.tab.document` in a later phase).
 */
export interface ClientSlotsService {
    /** Register a body into a declared seat for the caller's lifetime. */
    register<P>(options: ClientSlotRegistration, component: (props: P) => unknown): () => void;
    /** Run the registration once `name` is declared, and tear it down with the returned disposer. */
    inject(name: string, callback: () => unknown): () => void;
}
/** The client cordis context for this plugin. */
export interface Context {
    workspaces: ClientWorkspacesService;
    /** The input-trigger roster, present only when that plugin is installed. */
    inputTriggers?: ClientInputTriggerService;
    /** The slot registry (the product's composition seats). */
    slots: ClientSlotsService;
    /** The right sidebar's tab-type registry. */
    sidebarRightTabs: ClientSidebarRightTabsService;
    /** The right sidebar's navigation controller. */
    sidebarRight: ClientSidebarRightService;
    /** Register a fiber teardown callback (cordis Context face). */
    effect(callback: () => void | (() => void), name?: string): void;
    /** Read a service from the reflect store without inject requirement (cordis Context face). */
    get(name: string): unknown;
}
/**
 * Live information a tab body reads through the framework-bound `useTabInfo`
 * hook. The tab record's `contentId` IS the address the tab was opened at, which
 * is how a resource body learns which file it is showing.
 */
export interface ClientSidebarTabInfo {
    /** Expansion and presentation of the column holding this tab. */
    sidebar: {
        expanded: boolean;
        fullscreen: boolean;
    };
    /** The pane holding this tab. */
    panel: {
        id: string;
    };
    /** The tab record. */
    tab: {
        id: string;
        kind: string;
        /** The address this tab was opened at (a page tab's is composed by the product). */
        contentId: string;
        title: string;
        /** Docked bodies need an expanded column and an active tab; floating tabs stay visible. */
        visible: boolean;
        /** Aborted only when the record disappears or the plugin unloads — never on hide or session switch. */
        signal: AbortSignal;
        /** Actions bound to this tab's own Session. */
        actions: {
            openResource(address: string, options?: ClientSidebarPlacement & {
                params?: unknown;
            }): void;
            openTab(kind: string, options?: ClientSidebarPlacement & {
                params?: unknown;
            }): void;
            close(): void;
        };
    };
}
/**
 * The framework-injected standard kit every Session-scoped tab body receives,
 * alongside its own business share (the `inject` factory's return).
 */
export interface SidebarTabStandardProps {
    /** The Session this body is mounted for. */
    sessionId: string;
    /** Read the tab's live record. */
    useTabInfo: () => ClientSidebarTabInfo;
    /** Read the Session projection (the working directory lives at `byId[sessionId].cwd`). */
    useSessions: <T>(selector: (state: ClientSessionListState) => T) => T;
}
