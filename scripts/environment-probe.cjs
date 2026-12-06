/**
 * 插件设置页常驻环境诊断的真实宿主探针（只读）。
 *
 * 用 Desktop 自带的 Electron 运行：`ELECTRON_RUN_AS_NODE=1`。
 * 以真实 Cordis 上下文装载本插件，**同时关闭两个功能模块**，验证
 * `GET /workplace-pro/api/environment` 仍然注册且返回 200 —— 这正是
 * 「关闭『项目工作台与多目录编排』后设置页仍能体检」的既有事实。
 * 全程只读：不建会话、不写工作区、不调用外部服务。
 *
 * 负向自证：对 8164796 一类旧构建运行时应报「常驻诊断路由未注册」并以非零码退出，
 * 否则本探针不算有效。
 */
const path = require('node:path')
if (!process.resourcesPath) throw new Error('请使用 Desktop 自带的 Electron 并设置 ELECTRON_RUN_AS_NODE=1')
const base = path.join(process.resourcesPath, 'app.asar/dsh/node_modules/@deepseek-ai/')
const { Context } = require(base + 'cordis')
const plugin = require(path.resolve(process.argv[2] ?? path.join(__dirname, '..'), 'lib/index.js'))
const ENVIRONMENT_PATH = '/workplace-pro/api/environment'
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

const ctx = new Context()
;(async () => {
  const routes = new Map()
  let rejection
  ctx.provide('webServer', {
    register(row) { routes.set(row.path, row); return () => routes.delete(row.path) },
  })
  ctx.provide('connection', { requestRejection: () => rejection })
  // 插件自身的 inject 声明涉及的宿主服务，按最小只读面提供。
  ctx.provide('sessions', { list: () => [] })
  ctx.provide('workspaceRegistry', { list: () => [] })
  ctx.provide('approval', {})
  ctx.provide('llm', {
    listProviders: () => [{ id: 'deepseek-official', name: 'DeepSeek' }],
    listModels: async () => [{ id: 'deepseek-v4-pro' }],
  })
  ctx.provide('subagents', { getProvider: name => (['spawn', 'codex', 'agy', 'workbuddy'].includes(name) ? {} : undefined) })
  // 两个功能模块都关：常驻诊断不依赖任何半边。
  ctx.plugin(plugin, { features: { profile: false, multiProject: false } })

  const deadline = Date.now() + 10_000
  while (routes.get(ENVIRONMENT_PATH) === undefined) {
    if (Date.now() > deadline) throw new Error(`10s 内没有注册常驻诊断路由 ${ENVIRONMENT_PATH}（旧构建上应出现此错误）`)
    await wait(50)
  }

  const call = async (request, response) => {
    const handler = routes.get(ENVIRONMENT_PATH).handler
    let status = 0
    let body = ''
    const res = {
      writeHead(code) { status = code },
      end(text) { body = text ?? '' },
    }
    await handler(request, res)
    return { status, body: body ? JSON.parse(body) : undefined }
  }
  const local = { method: 'GET', url: ENVIRONMENT_PATH, headers: { host: 'localhost' }, socket: { remoteAddress: '127.0.0.1' } }

  const ok = await call(local)
  if (ok.status !== 200) throw new Error(`诊断路由返回 ${ok.status}：${JSON.stringify(ok.body)}`)
  const snapshot = ok.body
  if (!Array.isArray(snapshot.clis) || snapshot.clis.length !== 3) throw new Error('快照缺少三路 CLI 行')
  if (typeof snapshot.pluginVersion !== 'string' || !snapshot.host || !snapshot.integrations) throw new Error('快照字段不完整')

  const refreshed = await call({ ...local, url: ENVIRONMENT_PATH + '?refresh=1' })
  if (refreshed.status !== 200) throw new Error('refresh=1 返回非 200')

  rejection = 401
  const denied = await call(local)
  if (denied.status !== 401) throw new Error('宿主鉴权门禁未生效')
  rejection = undefined

  const method = await call({ ...local, method: 'POST' })
  if (method.status !== 405) throw new Error('非 GET 未返回 405')

  const brief = {
    status: ok.status,
    pluginVersion: snapshot.pluginVersion,
    models: snapshot.host,
    clis: snapshot.clis.map(cli => ({ id: cli.id, localStatus: cli.localStatus, version: cli.version, bridgeStatus: cli.bridgeStatus })),
    integrations: snapshot.integrations,
    guard: { unauthorized: denied.status, methodNotAllowed: method.status },
    refresh: refreshed.status,
    checkedAt: snapshot.checkedAt,
  }
  console.log(JSON.stringify(brief, null, 2))
})().catch(error => {
  console.error('探针失败：' + (error && error.message ? error.message : String(error)))
  process.exit(1)
})
