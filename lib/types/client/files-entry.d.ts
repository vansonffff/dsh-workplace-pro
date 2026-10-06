/**
 * The project entry in the native Files tab's header — a `⋯` control beside
 * 刷新 whose dropdown opens the project file tree.
 *
 * Why DOM injection rather than a seat: the product's Files tab owns its header
 * (path + reload) as plain React code with no extension seat, and no slot exists
 * for a tab's own toolbar. The product's file tree is therefore extended the way
 * this plugin already extends the workspace 「…」 menu — an injected host with
 * its own React root, kept in place by a MutationObserver. The header is a
 * React-managed node, so the control is re-inserted whenever a reconcile drops
 * it; the dedup check on `[data-dsh-codex-project-files-entry]` makes that
 * self-healing idempotent.
 *
 * The control's metrics are the native tool button's own (28px circle, 15px
 * glyph, secondary label ink, hover fill), so it reads as part of the header
 * rather than an addition to it. The dropdown is the product's `Menu` primitive,
 * which brings its own positioning, outside-click and Escape handling.
 * @module dsh-workplace-pro/client/files-entry
 */
/** The injected control's identity (idempotent per-header injection). */
export declare const FILES_ENTRY_SELECTOR = "[data-dsh-codex-project-files-entry]";
/**
 * Keep the project entry injected beside the native Files tab's reload button.
 * @param deps.openProjectTab - opens the project tree (bound to the sidebar controller by the caller).
 * @returns the disposer (observer off, React root unmounted).
 */
export declare function mountFilesHeaderEntry(deps: {
    openProjectTab: () => void;
}): () => void;
