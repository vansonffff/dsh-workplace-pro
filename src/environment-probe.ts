import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { posix, win32 } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { version as pluginVersion } from '../package.json'
import { ENVIRONMENT_PATH, ENVIRONMENT_TEST_PATH } from './api-paths.ts'
import type { ConnectionRequestGate } from './dirs-http.ts'
import { connectionRejection } from './dirs-http.ts'
import { resolveSystemTimeZone } from './local-time.ts'
import { localhostRequestRejection } from './localhost-trust.ts'
import { ProjectCalendarSync, type CalendarInspection } from './project-calendar-sync.ts'
import { ProjectDidaSync, type DidaInspection } from './project-dida-sync.ts'

const CLIS = [
  { id: 'codex', displayName: 'Codex', providerId: 'codex-runtime', binary: 'codex' },
  { id: 'agy', displayName: 'AGY', providerId: 'agy-runtime', binary: 'agy' },
  { id: 'workbuddy', displayName: 'WorkBuddy', providerId: 'workbuddy-runtime', binary: 'codebuddy' },
] as const
type Cli = typeof CLIS[number]
type PathSource = 'PATH' | 'fallback'
type ReadStatus = 'ok' | 'missing' | 'error'
/** 宿主只暴露按名查找，没有枚举接口；只探测已知 Provider 名。 */
const SUBAGENT_PROVIDERS = ['spawn', 'codex', 'agy', 'workbuddy'] as const
type Provider = { id: string; name?: string }
type ModelProvider = { id: string; name: string; modelCount: number }

export interface CliInspection {
  id: Cli['id']
  displayName: string
  providerId: Cli['providerId']
  binaryNames: string[]
  localStatus: 'found' | 'missing' | 'timeout' | 'error'
  executablePath?: string
  pathSource?: PathSource
  version?: string
  localError?: string
  bridgeStatus: 'registered' | 'unregistered'
  bridgeModelCount: number
  subagentRegistered: boolean
}

export interface EnvironmentSnapshot {
  checkedAt: string
  pluginVersion: string
  platform: { os: NodeJS.Platform; arch: string; nodeVersion: string; timeZone: string }
  dataPathOverridden: boolean
  host: {
    modelStatus: ReadStatus
    modelsAvailable: boolean
    nativeModelCount: number
    providerCount: number
    modelCount: number
    providers: ModelProvider[]
    subagentStatus: ReadStatus
    subagentsAvailable: boolean
    spawnProvider: boolean
    subagentProviders: string[]
  }
  clis: CliInspection[]
  integrations: { dida: DidaInspection; appleCalendar: CalendarInspection }
}

interface ProbeDependencies {
  platform: NodeJS.Platform
  env: Partial<Record<'PATH' | 'PATHEXT' | 'APPDATA' | 'LOCALAPPDATA' | 'DSH_WORKPLACE_PRO_CONFIG' | 'DSH_CODEX_PROJECT_CONFIG', string>>
  home: string
  isExecutable(path: string, requireExecuteBit: boolean): Promise<boolean>
  runVersion(path: string): Promise<{ stdout: string; stderr: string }>
  now(): number
  magpieGatewayEnabled(): boolean
}

export type EnvironmentTestTarget = 'dida' | 'calendar'

export interface EnvironmentTestResult {
  ok: boolean
  target: EnvironmentTestTarget
  message: string
  count?: number
}

const VERSION_TIMEOUT = 2500
const PROBE_BUDGET = 4000
const TEST_TIMEOUT = 10_000
const CACHE_TTL = 30_000
const TIMEOUT = Symbol('probe timeout')

async function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(TIMEOUT), ms)
    })])
  } finally {
    clearTimeout(timer)
  }
}

async function isExecutable(path: string, requireExecuteBit: boolean): Promise<boolean> {
  try {
    if (!(await stat(path)).isFile()) return false
    if (requireExecuteBit) await access(path, constants.X_OK)
    return true
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EACCES' || code === 'EPERM') return false
    throw error
  }
}

function runVersion(path: string): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(path, ['--version'], { timeout: VERSION_TIMEOUT, killSignal: 'SIGKILL', maxBuffer: 64 * 1024, windowsHide: true, shell: false },
      (error, stdout, stderr) => error ? reject(error) : resolve({ stdout, stderr }))
  })
}

function candidates(cli: Cli, { platform, env, home }: ProbeDependencies): Array<{ path: string; pathSource: PathSource }> {
  const windows = platform === 'win32'
  const paths = windows ? win32 : posix
  const extensions = windows
    ? (env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').map(ext => ext.trim()).filter(ext => /^\.[a-z0-9]+$/i.test(ext))
    : ['']
  const from = (dirs: (string | undefined)[], pathSource: PathSource) => dirs
    .filter((dir): dir is string => !!dir && paths.isAbsolute(dir) && (!windows || !dir.startsWith('\\\\')))
    .flatMap(dir => extensions.map(ext => ({ path: paths.join(dir, cli.binary + ext), pathSource })))
  const localBin = home ? posix.join(home, '.local', 'bin') : undefined
  const fallback = windows
    ? [env.APPDATA && win32.join(env.APPDATA, 'npm'), env.LOCALAPPDATA && win32.join(env.LOCALAPPDATA, 'Programs')]
    : [platform === 'darwin' ? '/opt/homebrew/bin' : undefined, '/usr/local/bin', localBin]
  const output = [...from((env.PATH ?? '').split(paths.delimiter), 'PATH'), ...from(fallback, 'fallback')]
  if (platform === 'darwin' && cli.id === 'workbuddy') {
    output.push({ path: '/Applications/WorkBuddy.app/Contents/Resources/app.asar.unpacked/cli/bin/codebuddy', pathSource: 'fallback' })
  }
  return output
}

type LocalInspection = Pick<CliInspection, 'localStatus' | 'executablePath' | 'pathSource' | 'localError' | 'version'>
async function inspectCli(cli: Cli, deps: ProbeDependencies): Promise<LocalInspection> {
  let match: { path: string; pathSource: PathSource } | undefined
  const deadline = Date.now() + PROBE_BUDGET
  try {
    // 留出版本执行的时间，并在路径扫描超时后停止提交新的文件检查。
    const scanDeadline = deadline - VERSION_TIMEOUT
    const requireExecuteBit = deps.platform !== 'win32'
    for (const candidate of candidates(cli, deps)) {
      if (await within(deps.isExecutable(candidate.path, requireExecuteBit), Math.max(0, scanDeadline - Date.now()))) {
        match = candidate
        break
      }
      if (Date.now() >= scanDeadline) throw TIMEOUT
    }
    if (!match) return { localStatus: 'missing' }
    const { path, pathSource } = match
    if (!requireExecuteBit && /\.(cmd|bat)$/i.test(path)) {
      return { localStatus: 'error', executablePath: path, pathSource, localError: '当前无法直接读取 Windows 命令脚本版本' }
    }
    const { stdout, stderr } = await within(deps.runVersion(path), VERSION_TIMEOUT)
    const firstLine = (text: string) => text.split(/\r?\n/).map(line => line.replace(/[\x00-\x1f\x7f-\x9f]/g, '').trim()).find(Boolean)
    // 只返回版本号，避免把 CLI 横幅、环境日志或错误正文送到浏览器。
    const version = (firstLine(stdout) ?? firstLine(stderr))?.match(/\bv?\d+\.\d+(?:\.\d+)+(?:[-+][a-z0-9]+(?:\.[a-z0-9]+)*)?/i)?.[0].slice(0, 80)
    return { localStatus: 'found', executablePath: path, pathSource, version }
  } catch (error) {
    const details = error as (NodeJS.ErrnoException & { killed?: boolean }) | undefined
    const timeout = error === TIMEOUT || details?.killed || details?.code === 'ETIMEDOUT'
    return {
      localStatus: timeout ? 'timeout' : 'error', executablePath: match?.path, pathSource: match?.pathSource,
      localError: timeout ? (match ? '版本检测超时' : '可执行文件检测超时') : '无法读取本机命令状态',
    }
  }
}

async function readModels(ctx: Context): Promise<{ status: ReadStatus; providers: ModelProvider[] }> {
  const controller = ctx.get('modelController') as {
    catalog(): Promise<{ groups: (Provider & { models: { id: string }[] })[]; failures: unknown[] }>
  } | undefined
  const llm = ctx.get('llm') as {
    listProviders?(): Provider[]
    listModels?(id: string): Promise<{ id: string }[]>
  } | undefined
  if (typeof controller?.catalog === 'function') {
    const { groups, failures } = await controller.catalog()
    // The target catalog omits providers without models. Keep those registrations visible.
    const counts = new Map(groups.map(group => [group.id, {
      id: group.id, name: group.name ?? group.id, modelCount: group.models.filter(model => model.id).length,
    }]))
    for (const provider of llm?.listProviders?.() ?? []) {
      if (!counts.has(provider.id)) counts.set(provider.id, { id: provider.id, name: provider.name ?? provider.id, modelCount: 0 })
    }
    return { status: failures.length > 0 ? 'error' : 'ok', providers: [...counts.values()] }
  }
  if (typeof llm?.listProviders !== 'function' || typeof llm.listModels !== 'function') {
    return { status: 'missing', providers: [] }
  }
  const providers = llm.listProviders()
  const results = await Promise.allSettled(providers.map(async provider => ({
    id: provider.id, name: provider.name ?? provider.id,
    modelCount: (await llm.listModels!(provider.id)).filter(model => model.id).length,
  })))
  return {
    status: results.some(result => result.status === 'rejected') ? 'error' : 'ok',
    providers: results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []),
  }
}

function readSubagents(ctx: Context) {
  const service = ctx.get('subagents') as { getProvider?(name: string): unknown } | undefined
  if (!service) return { status: 'missing' as const, providers: [], spawn: false }
  if (typeof service.getProvider !== 'function') return { status: 'error' as const, providers: [], spawn: false }
  const getProvider = service.getProvider.bind(service)
  let failed = false
  const providers = SUBAGENT_PROVIDERS.filter(name => {
    try { return getProvider(name) !== undefined } catch { failed = true; return false }
  })
  if (failed) return { status: 'error' as const, providers: [], spawn: false }
  return { status: 'ok' as const, providers: [...providers], spawn: providers.includes('spawn') }
}

export function createEnvironmentProbe(ctx: Context, overrides: Partial<ProbeDependencies> = {}) {
  const deps: ProbeDependencies = {
    platform: process.platform, env: process.env, home: homedir(),
    isExecutable, runVersion, now: Date.now, magpieGatewayEnabled: () => true, ...overrides,
  }
  let cached: { at: number; snapshot: EnvironmentSnapshot } | undefined
  let pending: Promise<EnvironmentSnapshot> | undefined

  async function inspect(): Promise<EnvironmentSnapshot> {
    const models = within(readModels(ctx), PROBE_BUDGET).catch(() => ({ status: 'error' as const, providers: [] }))
    const local = Promise.allSettled(CLIS.map(cli => inspectCli(cli, deps)))
    let subagents: { status: ReadStatus; providers: string[]; spawn: boolean }
    try { subagents = readSubagents(ctx) } catch { subagents = { status: 'error', providers: [], spawn: false } }
    const dida = new ProjectDidaSync(ctx, deps.magpieGatewayEnabled).inspectGlobal()
    const appleCalendar = new ProjectCalendarSync(ctx).inspect(deps.platform)
    const [{ status, providers }, rows] = await Promise.all([models, local])
    const runtimeIds = new Set<string>(CLIS.map(cli => cli.providerId))
    const nativeModelCount = providers.reduce((sum, provider) => sum + (runtimeIds.has(provider.id) ? 0 : provider.modelCount), 0)
    const modelCount = providers.reduce((sum, provider) => sum + provider.modelCount, 0)
    return {
      checkedAt: new Date(deps.now()).toISOString(), pluginVersion,
      platform: { os: deps.platform, arch: process.arch, nodeVersion: process.versions.node, timeZone: resolveSystemTimeZone() },
      dataPathOverridden: !!deps.env.DSH_CODEX_PROJECT_CONFIG,
      host: {
        modelStatus: status, modelsAvailable: modelCount > 0, nativeModelCount,
        providerCount: providers.filter(provider => provider.modelCount > 0).length, modelCount, providers,
        subagentStatus: subagents.status, subagentsAvailable: subagents.status === 'ok',
        spawnProvider: subagents.spawn, subagentProviders: subagents.providers,
      },
      clis: CLIS.map(({ binary, ...cli }, index) => {
        const row = rows[index]
        const bridge = providers.find(provider => provider.id === cli.providerId)
        const probe: LocalInspection = row?.status === 'fulfilled' ? row.value : { localStatus: 'error', localError: '检测失败' }
        return {
          ...cli, ...probe, binaryNames: [binary], bridgeStatus: bridge ? 'registered' : 'unregistered',
          bridgeModelCount: bridge?.modelCount ?? 0, subagentRegistered: subagents.providers.includes(cli.id),
        }
      }),
      integrations: { dida, appleCalendar },
    }
  }

  return (refresh = false): Promise<EnvironmentSnapshot> => {
    if (pending) return pending
    if (!refresh && cached && deps.now() - cached.at < CACHE_TTL) return Promise.resolve(cached.snapshot)
    pending = inspect().then(snapshot => {
      cached = { at: deps.now(), snapshot }
      return snapshot
    }).finally(() => { pending = undefined })
    return pending
  }
}

async function findExistingAgent(ctx: Context): Promise<unknown> {
  const sessions = ctx.get('sessions') as {
    list?(): Array<{ id?: string; agent?: unknown }> | Iterable<{ id?: string; agent?: unknown }>
    all?(): Iterable<{ id?: string; agent?: unknown }>
    values?(): Iterable<{ id?: string; agent?: unknown }>
    get?(id: string): { agent?: unknown } | undefined
  } | undefined
  if (!sessions) return undefined
  const items = typeof sessions.list === 'function'
    ? sessions.list()
    : typeof sessions.all === 'function'
      ? sessions.all()
      : typeof sessions.values === 'function'
        ? sessions.values()
        : []
  for (const session of items) {
    if (session?.agent) return session.agent
    if (session?.id && typeof sessions.get === 'function') {
      const full = sessions.get(session.id)
      if (full?.agent) return full.agent
    }
  }
  return undefined
}

async function readJsonBody(request: AsyncIterable<Buffer | string>): Promise<unknown> {
  let raw = ''
  for await (const chunk of request) {
    raw += typeof chunk === 'string' ? chunk : chunk.toString('utf8')
    if (raw.length > 16_384) throw new Error('body too large')
  }
  return raw.trim() ? JSON.parse(raw) : {}
}

/** 按需只读连通测试：滴答清单走 list_projects，日历走 listCalendars，绝不执行写操作。 */
export function createEnvironmentTester(
  ctx: Context,
  options?: { magpieGatewayEnabled?: () => boolean },
) {
  const inFlight = new Map<EnvironmentTestTarget, Promise<EnvironmentTestResult>>()
  const run = async (target: EnvironmentTestTarget): Promise<EnvironmentTestResult> => {
    try {
      if (target === 'calendar') {
        const list = await within(new ProjectCalendarSync(ctx).targets(), TEST_TIMEOUT)
        return {
          ok: true,
          target,
          count: list.length,
          message: `连接正常 · 检测到 ${list.length} 个可写日历`,
        }
      }
      const agent = await findExistingAgent(ctx)
      if (!agent) {
        return {
          ok: false,
          target,
          message: '请先在任意工作区打开一个会话后再测试滴答清单连通性。',
        }
      }
      const list = await within(
        new ProjectDidaSync(ctx, options?.magpieGatewayEnabled).targets(agent as never),
        TEST_TIMEOUT,
      )
      return {
        ok: true,
        target,
        count: list.length,
        message: `连接正常 · 检测到 ${list.length} 个可写清单`,
      }
    } catch (error) {
      if (error === TIMEOUT) {
        return { ok: false, target, message: '连接测试超时（超过 10 秒），请检查服务状态后重试。' }
      }
      const raw = error instanceof Error ? error.message : String(error)
      if (target === 'calendar' && /permission|denied|unauthorized|tcc|授权|权限/i.test(raw)) {
        return {
          ok: false,
          target,
          message: '缺少日历访问权限：请在 macOS「系统设置 → 隐私与安全性 → 日历」允许 DeepSeek Harness 访问。',
        }
      }
      return { ok: false, target, message: raw.trim().slice(0, 200) || '连接测试失败，请稍后重试。' }
    }
  }
  return (target: EnvironmentTestTarget): Promise<EnvironmentTestResult> => {
    const existing = inFlight.get(target)
    if (existing) return existing
    const task = run(target).finally(() => { inFlight.delete(target) })
    inFlight.set(target, task)
    return task
  }
}

/** 诊断随插件本身挂卸，两个模块开关只撤销各自的注册。 */
export function mountEnvironmentHttp(
  ctx: Context,
  options?: { magpieGatewayEnabled?: () => boolean },
): void {
  ctx.inject(['connection'] as never, (scoped: Context) => {
    const connection = (scoped as unknown as { connection: ConnectionRequestGate }).connection
    const inspect = createEnvironmentProbe(scoped, { magpieGatewayEnabled: options?.magpieGatewayEnabled ?? (() => true) })
    const testTarget = createEnvironmentTester(scoped, options)
    scoped.effect(() => scoped.webServer.register({
      kind: 'exact', path: ENVIRONMENT_PATH,
      async handler(request, response) {
        const json = (status: number, body: unknown) => {
          response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
          response.end(JSON.stringify(body))
        }
        const rejection = connectionRejection(connection, request) ?? localhostRequestRejection(request)
        if (rejection !== undefined) return json(rejection, { error: rejection === 401 ? 'unauthorized' : 'forbidden' })
        if (request.method !== 'GET') return json(405, { error: 'method not allowed' })
        try {
          const url = new URL(request.url ?? '/', 'http://127.0.0.1')
          json(200, await inspect(url.searchParams.get('refresh') === '1'))
        } catch {
          json(500, { error: '暂时无法读取运行环境状态' })
        }
      },
    }), `dsh-workplace-pro: ${ENVIRONMENT_PATH}`)

    scoped.effect(() => scoped.webServer.register({
      kind: 'exact', path: ENVIRONMENT_TEST_PATH,
      async handler(request, response) {
        const json = (status: number, body: unknown) => {
          response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
          response.end(JSON.stringify(body))
        }
        const rejection = connectionRejection(connection, request) ?? localhostRequestRejection(request)
        if (rejection !== undefined) return json(rejection, { error: rejection === 401 ? 'unauthorized' : 'forbidden' })
        if (request.method !== 'POST') return json(405, { error: 'method not allowed' })
        try {
          const body = await readJsonBody(request as unknown as AsyncIterable<Buffer | string>) as { target?: unknown }
          if (body?.target !== 'dida' && body?.target !== 'calendar') {
            return json(400, { error: 'invalid target' })
          }
          json(200, await testTarget(body.target))
        } catch {
          json(400, { error: '请求格式不正确' })
        }
      },
    }), `dsh-workplace-pro: ${ENVIRONMENT_TEST_PATH}`)
  })
}
