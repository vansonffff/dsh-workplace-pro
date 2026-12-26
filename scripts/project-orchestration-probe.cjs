/** 用 Desktop 自带的 Electron 运行。可传入隔离构建目录，测试只读宿主包并使用临时数据库。 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Readable } = require('node:stream')
const assert = require('node:assert/strict')
const { DatabaseSync } = require('node:sqlite')
if (!process.resourcesPath) throw new Error('请使用 Desktop 自带的 Electron 并设置 ELECTRON_RUN_AS_NODE=1')
const base = path.join(process.resourcesPath, 'app.asar/dsh/node_modules/@deepseek-ai/')
const { Context } = require(base + 'cordis')
const { CommandRuntime } = require(base + 'dsh-commands')
const { SystemPrompt, renderPrompt } = require(base + 'dsh-system-prompt')
const { ToolRuntime } = require(base + 'dsh-tools')
const { SessionStore } = require(base + 'dsh-session-store')
const { createUserMessage, createAssistantMessage } = require(base + 'dsh-llm')
const plugin = require(path.resolve(process.argv[2] ?? path.join(__dirname, '..'), 'lib/index.js'))
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'workplace-orchestration-desktop-'))
process.env.DSH_CODEX_PROJECT_CONFIG = path.join(temp, 'dirs.db')
const settle = () => new Promise(resolve => setImmediate(resolve))
const ctx = new Context()
;(async () => {
  const commands = new CommandRuntime(ctx)
  const prompt = new SystemPrompt(ctx, { personaPrefix: { get: () => '' }, personaSuffix: { get: () => '' } })
  const tools = new ToolRuntime(ctx)
  ctx.plugin(require(base + 'dsh-tool-registry-native'))

  const { PersistedSessionDataService } = require(base + 'dsh-session-data-persisted')
  const data = new PersistedSessionDataService(ctx)
  const sessions = new SessionStore(ctx)
  const routes = new Map()
  const members = ['lead', 'child']
  for (const id of members) {
    const session = sessions.prepare(await data.create(id, { cwd: temp }), { mode: 'create' })
    sessions.enter(session)
    sessions.announce(session)
  }
  const agents = new Map(members.map(id => [id, {
    id, session: sessions.get(id),
    status: 'idle', inject(message) { this.injected = message }, steer(message) { this.steered = message },
    model: { select(route) { this.selected = route } },
  }]))
  const lead = agents.get('lead'), child = agents.get('child')
  ctx.provide('webServer', { register(row) { routes.set(row.path, row); return () => routes.delete(row.path) } })
  ctx.provide('workspaceRegistry', { list: () => [{ id: 'ws', path: temp, sessionIds: members }] })
  const approvals = []
  ctx.provide('approval', { async request(input) {
    approvals.push(input.toolName)
    return approvals.length === 1 ? 'rejected' : 'allowed-once'
  } })
  ctx.provide('connection', { requestRejection: () => undefined })
  ctx.provide('profileContext', { home: temp })
  ctx.provide('workingDirectory', { set: async () => temp })
  ctx.provide('llm', { listModels: async () => [{ id: 'probe-model' }], resolveCallConfig: async config => config })
  let childRequest
  ctx.provide('sessionController', {
    create: async () => { throw Error('此用例复用现有会话') },
    resolveAgent: async id => ({ agent: agents.get(id) }),
    prompt: async request => { childRequest = request },
  })
  const fiber = ctx.plugin(plugin, { features: { profile: false, multiProject: true } })
  await settle()
  await settle()
  const pathname = '/workplace-pro/api/project/project-board'
  const change = async body => {
    const request = Object.assign(Readable.from([Buffer.from(JSON.stringify({ ...body, path: temp, workspaceId: 'ws' }))]), {
      method: 'POST', url: pathname, headers: { host: 'localhost' }, socket: { remoteAddress: '127.0.0.1' },
    })
    let status, result
    await routes.get(pathname).handler(request, { writeHead(value) { status = value }, end(value) { result = JSON.parse(value) } })
    assert.equal(status, 200, JSON.stringify(result))
    return result
  }
  await change({ action: 'configure', mode: 'single' })
  await change({ action: 'lead', sessionId: 'lead' })
  const signal = new AbortController().signal
  assert.equal((await commands.execute(lead, '/lead 核对材料', [], signal)).result.kind, 'success')
  const leadText = renderPrompt(await prompt.assemble({ agent: lead }))
  assert.match(leadText, /宿主逐次确认/)
  assert.doesNotMatch(renderPrompt(await prompt.assemble({ agent: child })), /项目主会话编排协议/)
  assert.equal(lead.steered.content[0].text, '核对材料')
  const delegate = 'workspace_project_delegate'
  const brief = '核对项目目录中的 `材料.md`，从项目内原件中归纳证据。请依据现有材料逐项核对，无法核验的内容应写明缺失原因。交付文件为项目内的 `输出.md`，须列明证据出处、结论和未完成事项。'
  const args = { task_key: 'probe-task-01', task: brief, title: '核对材料', session_id: 'child',
    provider: 'codex-runtime', model: 'probe-model', reasoningEffort: 'high', expectedArtifacts: ['输出.md'] }
  const execute = id => tools.execute({ agent: lead, signal,
    calls: [{ id, type: 'tool-call', name: delegate, arguments: JSON.stringify(args) }] })
  const denied = await execute('reject-call')
  assert.equal(approvals.length, 1, JSON.stringify(denied.results))
  assert.equal(childRequest, undefined)
  const accepted = await execute('approve-call')
  assert.deepEqual(approvals, [delegate, delegate])
  assert.ok(childRequest, JSON.stringify(accepted.results))
  assert.equal(child.model.selected.reasoningEffort, 'high')
  assert.match(childRequest.content[0].text, /Markdown/)
  fs.writeFileSync(path.join(temp, '输出.md'), '已完成')
  const turn = 1
  child.session.append('turn/start', { turn })
  child.session.append('user/message', createUserMessage({ source: { kind: 'user', rpcId: childRequest.requestId }, content: childRequest.content }), { surfaceOp: 'append' })
  child.session.append('step/start', { turn, step: 1 })
  child.session.append('assistant/message', {
    turn, step: 1, stream: [],
    message: createAssistantMessage({
      provider: 'codex-runtime', model: 'probe-model', content: [{ type: 'text', text: '已核对项目材料。' }],
    }),
  }, { surfaceOp: 'append' })
  child.session.append('step/end', { turn, step: 1 })
  const { promise: receipt, resolve: received } = Promise.withResolvers()
  const timeout = setTimeout(() => received(false), 2000)
  lead.inject = message => { lead.injected = message; received(true) }
  child.session.append('turn/end', { turn, reason: { kind: 'completed' } })
  assert.ok(await receipt, '独立会话回执未送达')
  clearTimeout(timeout)
  assert.match(lead.injected.content[0].text, /项目独立会话回执/)
  assert.match(lead.injected.content[0].text, /已核对项目材料/)
  assert.ok(lead.injected.content[0].text.includes(`[输出.md](<${fs.realpathSync(path.join(temp, '输出.md'))}>)`))
  const db = new DatabaseSync(process.env.DSH_CODEX_PROJECT_CONFIG)
  assert.deepEqual(JSON.parse(db.prepare('SELECT artifacts_json FROM project_work WHERE id = ?').get('launch:probe-task-01').artifacts_json), ['输出.md'])
  db.close()
  assert.equal((await commands.execute(lead, '/work', [], signal)).result.kind, 'success')
  assert.doesNotMatch(renderPrompt(await prompt.assemble({ agent: lead })), /项目主会话编排协议/)
  await fiber.dispose()
  assert.equal(commands.find(lead, 'lead'), undefined)
  assert.equal(tools.get('workspace_project_delegate'), undefined)
  console.log(JSON.stringify({ desktop: require(path.join(process.resourcesPath, 'app.asar/package.json')).version,
    approvalRejectedThenAllowed: true, commandLifecycle: true, systemPrompt: true, modelSelection: true, nativeSessionEvent: true, sqliteReceipt: true, unloaded: true }))
})().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  await ctx.fiber.dispose()
  fs.rmSync(temp, { recursive: true, force: true })
})
