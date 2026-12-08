/**
 * 滴答清单目标清单的真实宿主探针（只读）。
 *
 * 用 Desktop 自带的 Electron 运行：`ELECTRON_RUN_AS_NODE=1`。
 * 挂真实 MCP 客户端连 Magpie hub 的 DSH 面（默认 `…/mcp/magpie/hub/dsh`），再以真实
 * ToolRuntime 装载本插件，走 `GET /workplace-pro/api/project/project-board?didaTargets=1` 读取
 * 滴答清单目标列表。该路由只读，不创建、不修改任何任务。
 *
 * 负向自证：`MAGPIE_HUB_URL` 指到一个不存在的地址时应失败，否则本探针不算有效。
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Readable } = require('node:stream')
const assert = require('node:assert/strict')
if (!process.resourcesPath) throw new Error('请使用 Desktop 自带的 Electron 并设置 ELECTRON_RUN_AS_NODE=1')
const base = path.join(process.resourcesPath, 'app.asar/dsh/node_modules/@deepseek-ai/')
const { Context } = require(base + 'cordis')
const { SystemPrompt } = require(base + 'dsh-system-prompt')
const { ToolRuntime } = require(base + 'dsh-tools')
const { SessionStore } = require(base + 'dsh-session')
const mcp = require(base + 'dsh-mcp-client')
const plugin = require(path.resolve(process.argv[2] ?? path.join(__dirname, '..'), 'lib/index.js'))
const hubUrl = process.env.MAGPIE_HUB_URL ?? 'http://127.0.0.1:3425/mcp/magpie/hub/dsh'
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'workplace-dida-probe-'))
process.env.DSH_CODEX_PROJECT_CONFIG = path.join(temp, 'dirs.db')
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const ctx = new Context()
;(async () => {
  new SystemPrompt(ctx, {})
  const tools = new ToolRuntime(ctx)
  new SessionStore(ctx)
  ctx.plugin(require(base + 'dsh-tool-executor-native'))
  ctx.plugin(mcp, { transport: 'streamable-http', serverName: 'magpie', url: hubUrl, headers: {}, failOnStartupError: true })
  const deadline = Date.now() + 20_000
  while (tools.get('mcp__magpie__call_tool') === undefined) {
    if (Date.now() > deadline) throw new Error(`20s 内没有注册 mcp__magpie__call_tool（${hubUrl}）`)
    await wait(50)
  }
  const routes = new Map()
  ctx.provide('webServer', { register(row) { routes.set(row.path, row); return () => routes.delete(row.path) } })
  ctx.provide('workspaceRegistry', { list: () => [{ id: 'ws', path: temp, sessionIds: ['lead'] }] })
  ctx.provide('approval', {})
  ctx.provide('connection', { requestRejection: () => undefined })
  ctx.provide('profileContext', { home: temp })
  ctx.provide('workingDirectory', { set: async () => temp })
  ctx.provide('llm', { listModels: async () => [], resolveCallConfig: async config => config })
  const agent = { session: { id: 'lead' }, status: 'idle' }
  ctx.provide('sessionController', {
    create: async () => { throw new Error('此探针不创建会话') },
    resolveAgent: async id => (id === 'lead' ? { agent } : undefined),
    prompt: async () => undefined,
  })
  ctx.plugin(plugin, { features: { profile: false, multiProject: true } })
  const pathname = '/workplace-pro/api/project/project-board'
  const routeDeadline = Date.now() + 10_000
  while (routes.get(pathname) === undefined) {
    if (Date.now() > routeDeadline) throw new Error('10s 内没有注册项目总览路由')
    await wait(50)
  }
  const call = async (method, url, body) => {
    const request = Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]), {
      method, url, headers: { host: 'localhost' }, socket: { remoteAddress: '127.0.0.1' },
    })
    let status, result
    await routes.get(pathname).handler(request, { writeHead(value) { status = value }, end(value) { result = JSON.parse(value) } })
    assert.equal(status, 200, JSON.stringify(result))
    return result
  }
  await call('POST', pathname, { action: 'configure', mode: 'single', path: temp, workspaceId: 'ws' })
  const workspace = await call('GET', `${pathname}?workspaceId=ws`)
  const projectId = workspace.folders?.[0]?.projectId
  assert.equal(typeof projectId, 'string', '单项目模式没有返回项目 ID')
  const response = await call('GET', `${pathname}?workspaceId=ws&projectId=${encodeURIComponent(projectId)}&didaTargets=1`)
  const targets = response.targets
  assert.ok(Array.isArray(targets) && targets.length > 0, `没有读到目标清单：${JSON.stringify(targets)}`)
  for (const target of targets) assert.ok(target.id && target.label, `目标缺少标识或名称：${JSON.stringify(target)}`)
  console.log(JSON.stringify({ hubUrl, projectId, targetCount: targets.length, sample: targets.slice(0, 3) }, null, 2))
  console.log('dida targets probe OK')
  process.exit(0)
})().catch(error => { console.error(error); process.exit(1) })
