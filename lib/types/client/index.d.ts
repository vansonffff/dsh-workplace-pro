/**
 * dsh-workplace-pro client half: injects the 管理工作区 entry into the native
 * workspace 「…」 menu (DOM-level, self-healing), mounts the manage dialog it
 * opens, and contributes the 项目文件夹 file tree to the product's own right
 * sidebar.
 *
 * The right sidebar is the product's: this plugin registers ONE **tab type**
 * (`ctx.sidebarRightTabs`) plus the body that type dispatches to (a keyed
 * `sidebar.right.pane.tab` slot), and navigates through the controller
 * (`ctx.sidebarRight`). Nothing about the column — its chips, panes, docking,
 * persistence or lifetime — belongs to this plugin, which is exactly what the
 * earlier better-sidebar integration had to fake.
 *
 * **Files are not previewed here.** A row opens the file at the product's own
 * `dsh-resource://file/session/<sessionId>/<path>` address, so the product's
 * preview tab owns the reading and dispatches to whichever renderer registered
 * for the extension (dsh-office-preview for .docx, dsh-markdown-editor for .md,
 * the shipped image/PDF/HTML/code viewers for the rest). This plugin's only
 * stake in a file is where it lives and whether it may be written.
 *
 * The type contributes ONE guide capsule, so 项目文件夹 is reachable directly from
 * the column's start page instead of only from inside the native Files tab. This
 * does not move the landing page: the product opens a sole guide entry directly
 * and falls back to the guide chooser for zero or several, and this machine's
 * composition already carries five entries from other plugins. The `⋯` control
 * injected into the Files header stays as the in-context entry point.
 *
 * Failure policy: mounting problems are logged, never thrown — an external
 * plugin must not take the GUI down. Slot bodies are wrapped in an error
 * boundary (`guarded`) because the slot runtime swallows render exceptions.
 * @module dsh-workplace-pro/client
 */
import type { Context } from './context.ts';
/**
 * Services required before mounting. `slots` / `sidebarRightTabs` /
 * `sidebarRight` are the product's composition and right-sidebar services: the
 * project tree is delivered through them, so a composition without them has
 * nowhere to put the tree. Each mount is individually guarded anyway — the
 * plugin degrades (and logs) rather than taking the client down.
 */
export declare const inject: string[];
/**
 * Client plugin body.
 * @param ctx - the client cordis context (workspaces, slots, right sidebar).
 */
export declare function apply(ctx: Context): void;
