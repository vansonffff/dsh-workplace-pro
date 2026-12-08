/**
 * 到期日窄口更新的真实宿主探针（临时库，不碰用户数据）。
 *
 * 用 Desktop 自带的 Electron 运行：`ELECTRON_RUN_AS_NODE=1`。
 * 装载本插件（多项目半边），在临时目录建单项目工作区，直接写入一条带派发字段的
 * `delegated` 记录，再经 HTTP 调 `set-task-due`，回读整条任务逐字段比对：
 * 除 `dueDate` 外不得有任何变化。
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Readable } = require('node:stream')
const assert = require('node:assert/strict')
const { DatabaseSync } = require('node:sqlite')
if (!process.resourcesPath) throw new Error('请使用 Desktop 自带的 Electron 并设置 ELECTRON_RUN_AS_NODE=1')
const base = path.join(process.resourcesPath, 'app.asar/dsh/node_modules/@deepseek-ai/')
const { Context } = require(base + 'cordis')
const { SessionStore } = require(base + 'dsh-session')
const plugin = require(path.resolve(process.argv[2] ?? path.join(__dirname, '..'), 'lib/index.js'))
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'workplace-due-probe-'))
const dbPath = path.join(temp, 'dirs.db')
process.env.DSH_CODEX_PROJECT_CONFIG = dbPath
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const workspace = { id: 'ws', path: temp, sessionIds: ['lead'] }
const ctx = new Context()
;(async () => {
  new SessionStore(ctx)
  const routes = new Map()
  ctx.provide('webServer', { register(row) { routes.set(row.path, row); return () => routes.delete(row.path) } })
  ctx.provide('workspaceRegistry', { list: () => [workspace] })
  ctx.provide('approval', {})
  ctx.provide('connection', { requestRejection: () => undefined })
  ctx.provide('profileContext', { home: temp })
  ctx.provide('workingDirectory', { set: async () => temp })
  ctx.provide('llm', { listModels: async () => [], resolveCallConfig: async config => config })
  ctx.provide('sessionController', { create: async () => { throw new Error('此探针不创建会话') }, resolveAgent: async () => undefined, prompt: async () => undefined })
  ctx.plugin(plugin, { features: { profile: false, multiProject: true } })
  const pathname = '/workplace-pro/api/project/project-board'
  const deadline = Date.now() + 10_000
  while (routes.get(pathname) === undefined) {
    if (Date.now() > deadline) throw new Error('10s 内没有注册项目总览路由')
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
  const change = body => call('POST', pathname, { ...body, path: temp, workspaceId: workspace.id })
  const tasks = async () => (await call('GET', `${pathname}?workspaceId=${workspace.id}`)).folders[0].tasks
  await change({ action: 'configure', mode: 'single' })

  // 一条带派发与回流字段的交办记录：直接写库，模拟真实派发产物。
  const delegated = {
    id: 'launch:due-probe-1', title: '交办任务', source: 'delegated', state: 'active', sessionId: 'lead',
    dispatchKind: 'session', runtimeProvider: 'codex-runtime', runtimeModel: 'pro', runtimeEffort: 'high',
    artifactsJson: ['Agents/输出.md'], callbackPending: 1, callbackSummary: '已交付',
  }
  // 与 saveProjectWork 同构：派发/回流字段进独立列，data 里不重复保存。
  const columns = {
    dispatch_kind: delegated.dispatchKind, runtime_provider: delegated.runtimeProvider, runtime_model: delegated.runtimeModel,
    runtime_effort: delegated.runtimeEffort, artifacts_json: JSON.stringify(delegated.artifactsJson),
    callback_pending: delegated.callbackPending, callback_summary: delegated.callbackSummary,
  }
  const body = { ...delegated }
  for (const key of ['dispatchKind', 'runtimeProvider', 'runtimeModel', 'runtimeEffort', 'artifactsJson', 'callbackPending', 'callbackSummary']) delete body[key]
  const db = new DatabaseSync(dbPath)
  db.prepare(`insert or replace into project_work
    (workspace_id, folder, id, data, ${Object.keys(columns).join(', ')})
    values (?, ?, ?, ?, ${Object.keys(columns).map(() => '?').join(', ')})`)
    .run(workspace.id, '.', delegated.id, JSON.stringify(body), ...Object.values(columns))
  db.close()

  const before = (await tasks()).find(task => task.id === delegated.id)
  assert.ok(before, '读取不到写进去的交办记录')
  for (const key of ['source', 'sessionId', 'state', 'dispatchKind', 'runtimeProvider', 'runtimeModel', 'runtimeEffort', 'callbackPending', 'artifactsJson', 'callbackSummary']) {
    assert.deepEqual(before[key], delegated[key], `基线缺少 ${key}`)
  }

  await change({ action: 'set-task-due', id: delegated.id, dueDate: '2026-12-09' })
  const after = (await tasks()).find(task => task.id === delegated.id)
  assert.deepEqual(after, { ...before, dueDate: '2026-12-09' }, '除到期日外出现了其他变化')

  // 新建一条手动任务，确认窄口操作对手动任务同样只写到期日。
  const manualId = '11111111-2222-4333-8444-555555555555'
  await change({ action: 'save-task', id: manualId, title: '手动任务', dueDate: '2026-12-01' })
  const manualBefore = (await tasks()).find(task => task.id === manualId)
  await change({ action: 'set-task-due', id: manualId, dueDate: '2026-12-10' })
  const manualAfter = (await tasks()).find(task => task.id === manualId)
  assert.deepEqual(manualAfter, { ...manualBefore, dueDate: '2026-12-10' }, '手动任务出现了其他变化')

  await change({ action: 'set-task-due', id: delegated.id, dueDate: '' })
  assert.deepEqual((await tasks()).find(task => task.id === delegated.id), before, '清除到期日后没有回到原样')

  console.log(JSON.stringify({ delegated: { id: after.id, dueDate: after.dueDate, source: after.source, sessionId: after.sessionId, state: after.state }, manual: { id: manualAfter.id, dueDate: manualAfter.dueDate, title: manualAfter.title } }, null, 2))
  console.log('task due probe OK')
  process.exit(0)
})().catch(error => { console.error(error); process.exit(1) })
