/**
 * The project resource address codec: `dsh-resource://codex-project/…`.
 *
 * A codex-project resource is one file read through one Session, and the
 * address names both — the same shape the product uses for its own file
 * addresses (`dsh-resource://file/session/<sessionId>/<path>`), with the type
 * segment saying which package owns the read.
 *
 * **The codec is a deliberate mirror of the product's** (`ui-sidebar-files`'
 * `file-address.ts`): segment-wise `encodeURIComponent` with `:` kept literal so
 * a Windows drive letter survives, `/` as the only separator after backslash
 * normalization, and no normalizing of `..`. Mirroring rather than inventing
 * keeps a path spelled in one address spelling readable in both, and keeps this
 * file's behaviour auditable against the product's.
 *
 * The path is **not** an authorization: it is a request. The Session id names
 * whose working directory and shared roots the request is resolved against, and
 * the service refuses anything outside them.
 * @module dsh-workplace-pro/client/resource-address
 */

/** The tab kind of the project file tree (a page type, opened by kind). */
export const PROJECT_KIND_PROJECT = 'codex-project:project'

/**
 * Build the address of a file read through one Session, in the PRODUCT's own
 * scheme (`dsh-resource://file/session/<sessionId>/<path>`).
 *
 * The product's document-preview tab claims this scheme with a `canOpen` that
 * accepts a Session address whose path may be RELATIVE OR ABSOLUTE, and its
 * readers (`remote.workspaceFiles.stat/read/readBytes/readAll/readRelated`) are
 * not root-confined — only directory LISTING is. So a file outside the session
 * workspace is reachable through its own address, and every renderer registered
 * in the product's preview registry (this plugin's neighbours included) is
 * selected by the address's extension.
 * @param sessionId - the Session whose filesystem resolves the path.
 * @param path - the file's absolute path; backslashes are normalized to `/`.
 * @returns the `dsh-resource://file/session/<sessionId>/<path>` address.
 */
/** Component-encode one id or path segment, keeping `:` literal for drive letters. */
export function encodeSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/%3A/gi, ':')
}

/** Encode a `/`-separated path segment by segment. */
export function encodePath(path: string): string {
  return path.split('/').map(encodeSegment).join('/')
}

export function productFileAddress(sessionId: string, path: string): string {
  const normalized = path.replace(/\\/g, '/')
  return `dsh-resource://file/session/${encodeSegment(sessionId)}/${encodePath(normalized)}`
}

