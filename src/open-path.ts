/**
 * 用系统默认程序 / 文件管理器打开 — the host-side native action behind the
 * tree's row menu (文件行：用默认程序打开；目录行：用文件管理器打开) and the
 * workspace menu's 打开本地目录 row. Runs as a plugin-owned route
 * (`POST /workplace-pro/api/project/open-directory` — the route NAME is kept for
 * contract compatibility; it now accepts files as well as directories) that
 * hands the path to the OS directly.
 * Deliberately NOT `workspaces.openPath`: that method is the chat-side
 * file-open funnel, and dsh-better-sidebar wraps it to route opens into its
 * sidebar editor — a directory has no meaning there and surfaces as
 * `"<path>" is a directory` in the sidebar. A plugin-owned route keeps the
 * action independent of any other plugin's interception.
 *
 * Validation: the payload must carry an absolute path that exists as a file OR
 * a directory. The spawn is detached and unref'd, and the child's exit code is
 * never consulted (`explorer.exe` reports 1 even on success).
 * @module dsh-workplace-pro/open-path
 */

import { spawn } from 'node:child_process'
import { statSync } from 'node:fs'
import { isAbsolute } from 'node:path'

/** What the target path turned out to be. */
export type PathKind = 'file' | 'directory'

/** The open side effect, injectable for tests. */
export type PathOpenAction = 'open' | 'reveal'
export type PathOpener = (path: string, kind: PathKind, action?: PathOpenAction) => void

/** The command one platform needs to hand a path to its default handler. */
export interface OpenerCommand {
  command: string
  args: string[]
}

/**
 * Which command opens `path` on `platform`. Pure, so the platform matrix is
 * testable without spawning anything.
 *
 * - **macOS**: `open <path>` handles both kinds — a file goes to its default
 *   application, a directory opens in Finder.
 * - **Windows**: a directory goes to `explorer.exe`; a FILE must go through
 *   `cmd /c start "" <path>`, because `explorer.exe <file>` only reveals the
 *   containing folder instead of launching the associated program.
 *
 * @param platform - the platform to build for (`process.platform` in production).
 * @param path - the absolute path to open.
 * @param kind - whether the path is a file or a directory.
 */
export function openerCommand(platform: NodeJS.Platform, path: string, kind: PathKind, action: PathOpenAction = 'open'): OpenerCommand {
  if (platform === 'darwin') return { command: 'open', args: action === 'reveal' ? ['-R', path] : [path] }
  if (platform === 'win32' && action === 'reveal') return { command: 'explorer.exe', args: ['/select,', path] }
  if (platform !== 'win32') throw new Error('opening paths is only supported on Windows and macOS')
  // cmd/start 会再次解析特殊字符；拒绝可触发命令展开的路径。
  if (/[\r\n"&|<>^%!]/.test(path)) throw new Error('path contains unsafe Windows shell characters')
  if (kind === 'directory') return { command: 'explorer.exe', args: [path] }
  // The empty argument is `start`'s window-title slot: without it a quoted path
  // would be consumed as the title.
  return { command: 'cmd', args: ['/c', 'start', '', path] }
}

/** Default opener: hand the path to the OS, detached, never blocking on it. */
export const openWithDefaultHandler: PathOpener = (path, kind, action) => {
  const { command, args } = openerCommand(process.platform, path, kind, action)
  spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref()
}

/**
 * Handle one open request: validate and hand the path to the OS.
 * @param body - the JSON request body (`{ path }`).
 * @param open - the opener (defaults to the OS default handler).
 * @returns the wire result.
 */
export function openPathRequest(
  body: unknown,
  open: PathOpener = openWithDefaultHandler,
  action: PathOpenAction = 'open',
  expected?: PathKind,
): { status: number; body: { ok: true } | { ok: false; error: string } } {
  const candidate = typeof body === 'object' && body !== null
    ? (body as { path?: unknown }).path
    : undefined
  if (typeof candidate !== 'string' || candidate === '') {
    return { status: 400, body: { ok: false, error: 'missing "path"' } }
  }
  if (!isAbsolute(candidate)) {
    return { status: 400, body: { ok: false, error: 'path must be absolute' } }
  }
  let kind: PathKind | undefined
  try {
    const info = statSync(candidate)
    kind = info.isDirectory() ? 'directory' : info.isFile() ? 'file' : undefined
  } catch {
    // Missing or unreadable → the 404 below.
  }
  if (kind === undefined) {
    return { status: 404, body: { ok: false, error: `not an existing file or directory: ${candidate}` } }
  }
  if ((expected && expected !== kind) || (action === 'reveal' && kind !== 'file')) {
    return { status: 400, body: { ok: false, error: '路径类型已变化，请刷新后重试' } }
  }
  if (open === openWithDefaultHandler && process.platform !== 'win32' && process.platform !== 'darwin') {
    return {
      status: 501,
      body: { ok: false, error: 'opening paths is only supported on Windows and macOS' },
    }
  }
  try {
    if (action === 'open') open(candidate, kind)
    else open(candidate, kind, action)
  } catch (error) {
    return { status: 500, body: { ok: false, error: error instanceof Error ? error.message : String(error) } }
  }
  return { status: 200, body: { ok: true } }
}
