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
