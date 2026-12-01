/**
 * The read-only face this plugin offers its siblings: one workspace's declared
 * additional writable directories.
 *
 * ## Why a service, and not a shared file read
 *
 * The record set lives in this plugin's own SQLite store
 * (`~/.dsh-codex-project/dirs.db`), and the derivation of roots from it is
 * meant to exist once (AGENTS.md "fence 只改一处"). A consumer that opened the
 * database itself would be a second derivation that drifts silently — and would
 * break the day the store moves or `$DSH_CODEX_PROJECT_CONFIG` is set. So the
 * derivation stays here and is published over Cordis: a composition without this
 * plugin has no `workspaceDirs` service at all, and a consumer that treats the
 * service as optional degrades to the single directory its own registry knows.
 *
 * ## Read-only, and deliberately silent about the main directory
 *
 * `dirsFor` answers with the **additional** dirs only. It does not echo the
 * record's own `path`: the workspace registry is the authority for a
 * workspace's main directory, and a second copy here could disagree with it
 * after a workspace is repointed — two answers to one question is exactly the
 * defect this face exists to avoid, not to reproduce.
 *
 * A configured dir that has vanished is reported in `missingDirs` rather than
 * dropped, because "the directory that used to hold the case is gone" is a fact
 * the caller may have to show. Nothing here throws for it.
 * @module dsh-workplace-pro/workspace-dirs
 */

import { existsSync } from 'node:fs'

import type { Context } from '@deepseek-ai/cordis'

import { additionalDirsOf, dirsConfigPath, findProjectLead, loadWorkspaceDirs } from './dirs-config.ts'
import type { AdditionalDirs } from './dirs-config.ts'

/** The service name consumers read (`ctx.workspaceDirs`). */
export const WORKSPACE_DIRS_SERVICE = 'workspaceDirs'

/** What this plugin publishes about a workspace's additional dirs. */
export interface WorkspaceDirsFace {
  /**
   * One workspace's additional dirs, or `undefined` when it has no record.
   *
   * `undefined` and `{ dirs: [] }` are different answers on purpose: "this
   * workspace declared nothing extra" is not the same statement as "this
   * workspace is unknown here", and a caller that collapses them cannot tell a
   * misconfigured workspace from an unconfigured one.
   * @param workspaceId - the workspace to look up.
   * @returns the additional dirs, or undefined when no record exists.
   */
  dirsFor(workspaceId: string): AdditionalDirs | undefined
  projectLeadFor?(sessionId: string): ReturnType<typeof findProjectLead>
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    workspaceDirs: WorkspaceDirsFace
  }
}

/**
 * Publish {@link WorkspaceDirsFace} on the calling fiber.
 *
 * `ctx.provide` ties the registration to the current fiber, so the service is
 * withdrawn with the plugin row and no manual bookkeeping is needed. Called
 * from `apply`, the whole read path is synchronous: the store is SQLite-backed
 * and the consumer may be assembling text that cannot await.
 * @param ctx - the plugin's context.
 */
export function provideWorkspaceDirs(ctx: Context): void {
  ctx.provide(WORKSPACE_DIRS_SERVICE, {
    projectLeadFor: findProjectLead,
    dirsFor(workspaceId: string): AdditionalDirs | undefined {
      if (typeof workspaceId !== 'string' || workspaceId === '') return undefined
      // A read must not bring a store into existence: with no data file there
      // are no records by definition. (`loadWorkspaceDirs` would create the file
      // and its parent rather than answer "none", which is correct for the write
      // paths and wrong for a lookup.)
      if (!existsSync(dirsConfigPath())) return undefined
      const record = loadWorkspaceDirs()[workspaceId]
      if (record === undefined) return undefined
      return additionalDirsOf(record)
    },
  })
}
