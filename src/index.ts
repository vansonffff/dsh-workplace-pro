/**
 * dsh-workplace-pro host half: the merged Workspace plugin.
 *
 * Two halves behind one loader row, each switchable at runtime through the
 * volatile `features` row config (no fiber remount — `loader/volatile-update`
 * carries the change into the running plugin, and the halves mount/withdraw
 * their seams on the diff):
 *
 * - **profile** (the former dsh-workspace-profile): Workspace Composition —
 *   Profile/Perspective prompt sections, native Workspace Skill catalog, the
 *   `workspace_subagent` tool, `/agent` `/perspective` commands, and the
 *   Typert remote the manage dialog reads. Its settings store and remote
 *   service are ALWAYS-ON so the stored configuration survives the switch.
 * - **multiProject** (the former dsh-multi-project): additional writable
 *   directories — `/workplace-pro/api/project` routes, the `add_dir` tool, the
 *   `/adddir` command, the sandbox seam, the fs write grant, the context
 *   reminder, and the read-only `workspaceDirs` service.
 *
 * Registration order preserves the two-row past: the profile half's Agent
 * hooks mount before the multi-root half's, matching the hook order the
 * composition had when these were two plugin rows.
 *
 * Everything outside a recorded workspace (or a record with no dirs) keeps
 * the core sandbox behavior bit-identical (see `src/seam.ts`).
 */
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import type { WorkspaceRegistryFace } from './dirs-store.ts'
import { mountEnvironmentHttp } from './environment-probe.ts'
import { mountMultiProjectHost } from './multi-project-host.ts'
import { mountProfileHost } from './profile/index.js'

/** Plugin identity for cordis.yml rows. */
export const name = 'dsh-workplace-pro'

/**
 * Services this row reads directly: the webserver route surface, the workspace
 * registry, and the approval seam. `tools` is deliberately NOT here — the
 * tool runtime is acquired through `ctx.inject(['tools'], …)` below, so a
 * composition without a tool runtime still gets the routes, the seam and the
 * fs patch instead of a permanently refused context (see AGENTS.md "工具与服务").
 */
export const inject = ['webServer', 'sessions', 'workspaceRegistry', 'approval']

/**
 * Row configuration.
 *
 * - `enabled` — the whole-plugin switch; off withdraws both halves while the
 *   stored configuration stays put. Non-volatile: flipping it remounts the
 *   plugin fiber.
 * - `features.profile` / `features.multiProject` — the per-half switches.
 *   VOLATILE on purpose: a volatile edit commits into the running fiber and
 *   fires `loader/volatile-update` instead of remounting it, so the plugin
 *   settings switches take effect without a restart. The dsh-settings write
 *   face (`mutate`) only accepts volatile paths, which is the same reason.
 * - `document` — the Workspace Composition policy document (volatile),
 *   inherited from dsh-workspace-profile. The settings namespace is the row
 *   id (`workplace-pro`); the install migration carries the old row's
 *   document over.
 */
export const Config = Schema.object({
  /** Whether the plugin activates at all. */
  enabled: Schema.boolean().default(true),
  /** Per-half runtime switches (volatile: applied live, no remount). */
  features: Schema.object({
    /** Workspace Composition: prompt sections, workspace skill listing, subagent tool/commands, dialog tabs 2-4. */
    profile: Schema.boolean().default(true).description('工作区配置：启用 Profile、视角、技能策略与子智能体。停用后保留已保存的配置。').volatile(),
    /** Multi-root sharing: routes, add_dir, /adddir, seam, fs grant, reminder, 目录 tab. */
    multiProject: Schema.boolean().default(true).description('多目录：启用附加目录、项目文件夹与多根目录授权。停用后保留目录配置。').volatile(),
    /** Magpie MCP gateway channel for Dida sync (volatile, default on). */
    magpieGateway: Schema.boolean().default(true).description('启用 Magpie MCP 网关通道：未检测到直连滴答 MCP 时通过 Magpie 网关转发。').volatile(),
  }),
  /** Workspace policy document (volatile), served through dsh-settings. */
  document: Schema.any().hidden().volatile(),
})

/** Structural mirror of the workspace registry (see dirs-store.ts). */
declare module '@deepseek-ai/cordis' {
  interface Context {
    workspaceRegistry: WorkspaceRegistryFace
  }
}


/** The volatile feature flags, with "absent means on" semantics. */
interface FeatureFlags {
  profile: boolean
  multiProject: boolean
  magpieGateway: boolean
}

/**
 * Read a possibly-volatile config leaf. Volatile fields resolve to a ref
 * object (`{ get() }`, wired to the fiber's config store so `get()` keeps
 * answering the CURRENT value after a volatile commit); plain fields are
 * returned as they are.
 */
function volatileLeaf<T>(field: any, fallback: T): T {
  const value = field !== null && typeof field === 'object' && typeof field.get === 'function'
    ? field.get()
    : field
  return value === undefined || value === null ? fallback : value
}

/** Read the flags from the row config (defaults on; volatile refs unwrapped live). */
function featuresOfConfig(config: any): FeatureFlags {
  return {
    profile: volatileLeaf<boolean>(config?.features?.profile, true) !== false,
    multiProject: volatileLeaf<boolean>(config?.features?.multiProject, true) !== false,
    magpieGateway: volatileLeaf<boolean>(config?.features?.magpieGateway, true) !== false,
  }
}

/**
 * Plugin body: mount the always-on profile host, then apply the feature
 * flags — initially from the row config, later from `loader/volatile-update`
 * (the dsh-settings write face commits volatile edits into the running fiber
 * and emits that event).
 *
 * The flags are read through the volatile refs of the resolved config: a
 * volatile commit writes through the ref, so `get()` keeps answering the
 * current value and the handler never needs a second source.
 * @param ctx - the host cordis context.
 * @param config - the row configuration (validated against {@link Config}).
 */
export function apply(ctx: Context, config?: any): void {
  if (config?.enabled === false) {
    ctx.logger.info('dsh-workplace-pro: disabled by configuration')
    return
  }

  // Absolute package root for the profile texts: this entry bundles to
  // lib/index.js, so the package root is one level up. Passed in because the
  // profile half's own import.meta.url fallback no longer sits next to
  // `profiles/` after bundling.
  const packageRoot = fileURLToPath(new URL('..', import.meta.url))

  const magpieGatewayEnabled = () => featuresOfConfig(config).magpieGateway
  mountEnvironmentHttp(ctx, { magpieGatewayEnabled })
  const profile = mountProfileHost(ctx, config ?? {}, { packageRoot })
  const multi = mountMultiProjectHost(ctx, { magpieGatewayEnabled })

  const active = featuresOfConfig(config)
  // The profile half's Agent hooks mount first, matching the hook order of
  // the two-row past (workspace-profile's row preceded multi-project's).
  profile.setActive(active.profile)
  multi.setActive(active.multiProject)

  // 静态 inject 使 apply 运行在依赖子 fiber；Loader 的更新事件仅投递到
  // 外层配置 fiber。使用全局监听并以 config 身份筛选，避免子 fiber 漏收，
  // 也避免响应其他插件的配置更新。
  ctx.on('loader/volatile-update' as never, (function (this: any) {
    if (this?.fiber?.config !== undefined && this.fiber.config !== config) return
    const next = featuresOfConfig(config)
    if (next.profile === active.profile && next.multiProject === active.multiProject) return
    if (next.profile !== active.profile) profile.setActive(next.profile)
    if (next.multiProject !== active.multiProject) multi.setActive(next.multiProject)
    ctx.logger.info(
      `dsh-workplace-pro: features now profile=${next.profile ? 'on' : 'off'} multiProject=${next.multiProject ? 'on' : 'off'}`,
    )
    active.profile = next.profile
    active.multiProject = next.multiProject
  }) as never, { global: true })

  ctx.logger.info('dsh-workplace-pro: activated')
}
