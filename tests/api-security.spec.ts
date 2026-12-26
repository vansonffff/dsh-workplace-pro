import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { closeDirsDb, projectIdentity, projectMemberIds, registerProjectFolder, saveWorkspaceProjectMode } from '../src/dirs-config.ts'
import { dirsApi } from '../src/dirs-api.ts'
import { DirsStore } from '../src/dirs-store.ts'
import { apply } from '../src/index.ts'
import { clearDirs } from './helpers/dirs-test-db.ts'

const temporary: string[] = []
const previousConfig = process.env.DSH_CODEX_PROJECT_CONFIG
afterEach(() => {
  for (const base of temporary.splice(0)) { clearDirs(join(base, 'dirs.db')); rmSync(base, { recursive: true, force: true }) }
  if (previousConfig === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
  else process.env.DSH_CODEX_PROJECT_CONFIG = previousConfig
})

function fixture() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'workplace-security-')))
  temporary.push(base)
  const root = join(base, 'root'), outside = join(base, 'outside')
  mkdirSync(root); mkdirSync(outside)
  writeFileSync(join(outside, 'fixture.txt'), '外部夹具')
  symlinkSync(outside, join(root, 'escape'), process.platform === 'win32' ? 'junction' : 'dir')
  process.env.DSH_CODEX_PROJECT_CONFIG = join(base, 'dirs.db')
  const store = new DirsStore()
  const registry = { list: () => [{ id: 'workspace', path: root }] }
  const api = (method: string, path: string, body?: unknown) => dirsApi(store, registry, method, path, body)
  const query = (operation: string, path: string, cwd = root) => `/workplace-pro/api/project/${operation}?${new URLSearchParams({ cwd, path })}`
  return { base, root, outside, store, registry, api, query }
}

describe('项目文件权限围栏', () => {
  it.each(['read', 'file', 'list'])('拒绝 %s 经符号链接访问根外目标', async (operation) => {
    const f = fixture()
    const path = operation === 'list' ? join(f.root, 'escape') : join(f.root, 'escape', 'fixture.txt')
    expect((await f.api('GET', f.query(operation, path))).status).toBe(403)
  })
  it('拒绝含 .. 的根外读取，并允许根内读取', async () => {
    const f = fixture()
    expect((await f.api('GET', f.query('read', f.root + '/../outside/fixture.txt'))).status).toBe(403)
    writeFileSync(join(f.root, 'allowed.txt'), '允许')
    expect((await f.api('GET', f.query('read', join(f.root, 'allowed.txt')))).status).toBe(200)
  })
  it.each(['fixture.txt', 'new/deep.txt'])('拒绝符号链接下的写入 %s', async (suffix) => {
    const f = fixture()
    expect((await f.api('POST', '/workplace-pro/api/project/write', { cwd: f.root, path: join(f.root, 'escape', suffix), content: '拒绝' })).status).toBe(403)
    expect(readFileSync(join(f.outside, 'fixture.txt'), 'utf8')).toBe('外部夹具')
  })
  it('拒绝经符号链接上传，并允许新建根内嵌套文件', async () => {
    const f = fixture()
    const files = [{ path: 'escape/new.txt', contentBase64: Buffer.from('拒绝').toString('base64') }]
    expect((await f.api('POST', '/workplace-pro/api/project/upload', { cwd: f.root, dir: f.root, files })).status).toBe(403)
    expect((await f.api('POST', '/workplace-pro/api/project/write', { cwd: f.root, path: join(f.root, 'new', 'allowed.txt'), content: '允许' })).status).toBe(200)
  })
  it('不接受任意现存目录冒充 cwd', async () => {
    const f = fixture()
    expect((await f.api('GET', f.query('read', join(f.outside, 'fixture.txt'), f.outside))).status).toBe(403)
  })
  it('宿主已加载但尚未注册工作区的会话仍可读取自己的目录', async () => {
    const f = fixture()
    const path = f.query('read', join(f.outside, 'fixture.txt'), f.outside)
    const result = await dirsApi(f.store, f.registry, 'GET', path, undefined, { sessionCwds: () => [f.outside] })
    expect(result.status).toBe(200)
  })
  it('保留允许根内符号链接和明确授权的共享目录访问', async () => {
    const f = fixture()
    mkdirSync(join(f.root, 'inside'))
    writeFileSync(join(f.root, 'inside', 'allowed.txt'), '允许')
    symlinkSync(join(f.root, 'inside'), join(f.root, 'alias'), process.platform === 'win32' ? 'junction' : 'dir')
    expect((await f.api('GET', f.query('read', join(f.root, 'alias', 'allowed.txt')))).status).toBe(200)
    await f.store.anchor('workspace', f.root)
    await f.store.setDirs('workspace', [f.outside])
    expect((await f.api('GET', f.query('read', join(f.outside, 'fixture.txt')))).status).toBe(200)
  })
  it.each(['outside', 'escape', 'missing-cwd', 'forged-cwd'])('系统打开拒绝 %s 且不执行副作用', async (mode) => {
    const f = fixture(), openPath = vi.fn()
    const path = mode === 'escape' ? join(f.root, 'escape', 'fixture.txt') : join(f.outside, 'fixture.txt')
    const body = { path, ...(mode === 'missing-cwd' ? {} : { cwd: mode === 'forged-cwd' ? f.outside : f.root }) }
    const result = await dirsApi(f.store, f.registry, 'POST', '/workplace-pro/api/project/open-directory', body, { openPath })
    expect(result.status).toBe(mode === 'missing-cwd' ? 400 : 403)
    expect(openPath).not.toHaveBeenCalled()
  })
  it('系统打开允许根内文件、目录和授权共享目录，并交付规范路径', async () => {
    const f = fixture(), openPath = vi.fn()
    await f.store.anchor('workspace', f.root); await f.store.setDirs('workspace', [f.outside])
    for (const path of [f.root, join(f.outside, 'fixture.txt')]) {
      expect((await dirsApi(f.store, f.registry, 'POST', '/workplace-pro/api/project/open-directory', { cwd: f.root, path }, { openPath })).status).toBe(200)
      expect(openPath).toHaveBeenLastCalledWith(realpathSync(path), path === f.root ? 'directory' : 'file')
    }
  })
  it('按捕获的工作区和项目限制主区树、预览与访达，并拒绝跨项目的文件', async () => {
    const f = fixture(), openPath = vi.fn()
    const alpha = join(f.root, 'A'), beta = join(f.root, 'B')
    mkdirSync(alpha); mkdirSync(beta)
    const alphaFile = join(alpha, 'readme.md'), betaFile = join(beta, 'private.md')
    writeFileSync(alphaFile, '# A'); writeFileSync(betaFile, '# B')
    symlinkSync(beta, join(alpha, 'escape'), process.platform === 'win32' ? 'junction' : 'dir')
    saveWorkspaceProjectMode('workspace', 'multiple')
    registerProjectFolder('workspace', 'A')
    registerProjectFolder('workspace', 'B')
    const projectId = projectIdentity('workspace', 'A')
    const api = (value: unknown) => dirsApi(f.store, f.registry, 'POST', '/workplace-pro/api/project/open-directory', value, { openPath })
    const scope = { workspaceId: 'workspace', projectId, cwd: alpha }
    const good = await api({ ...scope, path: alphaFile, action: 'preview' })
    expect(good).toMatchObject({ status: 200, body: { path: realpathSync(alphaFile), members: [] } })
    expect((await api({ ...scope, path: alphaFile, action: 'reveal' })).status).toBe(200)
    expect(openPath).toHaveBeenCalledWith(realpathSync(alphaFile), 'file', 'reveal')
    expect((await api({ ...scope, path: alphaFile, action: 'directory' })).status).toBe(400)
    expect((await api({ ...scope, path: alpha, action: 'directory' })).status).toBe(200)
    expect((await api({ ...scope, path: betaFile, action: 'file' })).status).toBe(403)
    expect((await api({ ...scope, path: join(alpha, 'escape', 'private.md'), action: 'reveal' })).status).toBe(403)
    expect((await api({ ...scope, cwd: beta, path: betaFile, action: 'preview' })).status).toBe(403)
    const query = (path: string) => '/workplace-pro/api/project/list?' + new URLSearchParams({ ...scope, path })
    expect((await dirsApi(f.store, f.registry, 'GET', query(alpha), undefined)).status).toBe(200)
    expect((await dirsApi(f.store, f.registry, 'GET', query(beta), undefined)).status).toBe(403)
    expect(openPath).toHaveBeenCalledTimes(2)
    saveWorkspaceProjectMode('workspace', 'single')
    expect((await api({ ...scope, path: alphaFile, action: 'file' })).status).toBe(403)
  })

  it('拒绝悬空符号链接，不能将它视为尚未创建的文件', async () => {
    const f = fixture()
    symlinkSync(join(f.outside, 'missing.txt'), join(f.root, 'dangling'))
    expect((await f.api('POST', '/workplace-pro/api/project/write', { cwd: f.root, path: join(f.root, 'dangling'), content: '拒绝' })).status).toBe(403)
  })
})

describe('文件夹会话绑定', () => {
  it('绑定/解绑会话时同步原生工作目录，同步失败回滚绑定状态', async () => {
    const { root, store } = fixture()
    const child = join(root, 'child')
    mkdirSync(child)
    saveWorkspaceProjectMode('workspace', 'multiple')
    registerProjectFolder('workspace', 'child')
    const members = ['session-a']
    const registry = { list: () => [{ id: 'workspace', path: root, sessionIds: members }] }
    const calls: Array<[string, string]> = []
    let fail = false
    const setSessionDirectory = async (sessionId: string, path: string) => {
      calls.push([sessionId, path])
      if (fail) throw new Error('directory sync failed')
    }
    const endpoint = '/workplace-pro/api/project/folder-sessions'
    const post = (path: string, action: 'bind' | 'unbind') => dirsApi(store, registry, 'POST', endpoint,
      { workspaceId: 'workspace', path, action, sessionId: 'session-a' }, { setSessionDirectory })

    expect((await post(child, 'bind')).status).toBe(200)
    expect(calls.at(-1)).toEqual(['session-a', realpathSync(child)])
    expect(projectMemberIds('workspace', 'child', members)).toEqual(['session-a'])

    fail = true
    await expect(post(child, 'unbind')).rejects.toThrow('directory sync failed')
    expect(projectMemberIds('workspace', 'child', members)).toEqual(['session-a'])

    fail = false
    expect((await post(child, 'unbind')).status).toBe(200)
    expect(calls.at(-1)).toEqual(['session-a', realpathSync(root)])
    expect(projectMemberIds('workspace', 'child', members)).toEqual([])

    fail = true
    await expect(post(child, 'bind')).rejects.toThrow('directory sync failed')
    expect(projectMemberIds('workspace', 'child', members)).toEqual([])
  })

  it('根目录复用同一绑定与新建接口，并与子目录互斥', async () => {
    const { root, store } = fixture()
    const child = join(root, 'child')
    const file = join(root, 'document.txt')
    mkdirSync(child)
    writeFileSync(file, 'fixture')
    const members = ['existing']
    const registry = { list: () => [{ id: 'workspace', path: root, sessionIds: members }] }
    const endpoint = '/workplace-pro/api/project/folder-sessions'
    const createFolderSession = vi.fn(async () => { members.push('new'); return 'new' })
    const post = (path: string, action: string, sessionId?: string) => dirsApi(store, registry, 'POST', endpoint,
      { workspaceId: 'workspace', path, action, sessionId }, { createFolderSession })
    const list = (path: string) => dirsApi(store, registry, 'GET', endpoint + '?' + new URLSearchParams({ workspaceId: 'workspace', path }),
      undefined, { createFolderSession })

    expect((await post(file, 'create')).status).toBe(403)
    expect(createFolderSession).not.toHaveBeenCalled()
    expect((await post(child, 'bind', 'existing')).status).toBe(200)
    expect((await post(root, 'bind', 'existing')).status).toBe(409)
    expect((await post(child, 'unbind', 'existing')).status).toBe(200)
    expect((await post(root, 'bind', 'existing')).status).toBe(200)
    expect((await post(child, 'bind', 'existing')).status).toBe(409)
    expect((await post(root, 'create')).body).toEqual({ ids: ['existing', 'new'], sessionId: 'new' })
    expect(createFolderSession).toHaveBeenCalledExactlyOnceWith('workspace', realpathSync(root))
    closeDirsDb()
    expect((await list(root)).body).toEqual({ ids: ['existing', 'new'], canCreate: true })
    expect((await list(child)).body).toEqual({ ids: [], canCreate: true })
  })

  it('存储同一目录的多个原生会话，拒绝跨工作区和静默改绑', async () => {
    const { root, store, outside } = fixture()
    const a = join(root, 'a'), b = join(root, 'b')
    mkdirSync(a); mkdirSync(b)
    const members = ['session-a', 'session-b']
    const registry = { list: () => [{ id: 'workspace', path: root, sessionIds: members }] }
    const endpoint = '/workplace-pro/api/project/folder-sessions'
    const post = (path: string, action: string, sessionId?: string) =>
      dirsApi(store, registry, 'POST', endpoint, { workspaceId: 'workspace', path, action, sessionId })
    const list = (path: string) => dirsApi(store, registry, 'GET',
      endpoint + '?' + new URLSearchParams({ workspaceId: 'workspace', path }), undefined)

    expect((await post(a, 'bind', 'external-session')).status).toBe(403)
    expect((await post(outside, 'bind', 'session-a')).status).toBe(403)
    expect((await post(join(root, 'escape'), 'bind', 'session-a')).status).toBe(403)
    expect((await post(a, 'bind', 'session-a')).status).toBe(200)
    expect((await post(a, 'bind', 'session-b')).status).toBe(200)
    expect((await post(a, 'bind', 'session-a')).status).toBe(200)
    expect((await post(b, 'bind', 'session-a')).status).toBe(409)
    closeDirsDb()
    expect((await list(a)).body).toEqual({ ids: members, canCreate: false })
    expect((await list(b)).body).toEqual({ ids: [], canCreate: false })
    expect((await post(a, 'unbind', 'session-a')).body).toEqual({ ids: ['session-b'] })
    expect((await post(b, 'bind', 'session-a')).status).toBe(200)
  })

  it('新建调用只接收经过验证的文件夹，失败不产生绑定', async () => {
    const { root, store } = fixture()
    const path = join(root, 'child')
    mkdirSync(path)
    const members: string[] = []
    const registry = { list: () => [{ id: 'workspace', path: root, sessionIds: members }] }
    const endpoint = '/workplace-pro/api/project/folder-sessions'
    const call = (createFolderSession: (workspaceId: string, directory: string) => Promise<string>, directory = path, handoffFile?: string) =>
      dirsApi(store, registry, 'POST', endpoint, { workspaceId: 'workspace', path: directory, action: 'create', handoffFile }, { createFolderSession })
    const failing = vi.fn(async () => { throw new Error('工作目录设置失败') })
    expect((await call(failing, join(root, 'escape'))).status).toBe(403)
    expect(failing).not.toHaveBeenCalled()
    expect((await call(failing)).status).toBe(409)
    const create = vi.fn(async () => { members.push('session-new'); return 'session-new' })
    writeFileSync(join(root, 'outside-handoff.md'), 'Outside fixture')
    expect((await call(create, path, '../outside-handoff.md')).status).toBe(400)
    expect((await call(create, path, 'missing.md')).status).toBe(400)
    expect(create).not.toHaveBeenCalled()
    writeFileSync(join(path, 'handoff.md'), 'Synthetic handoff')
    expect((await call(create, path, 'handoff.md')).body).toEqual({
      ids: ['session-new'], sessionId: 'session-new', handoffFile: 'handoff.md',
    })
    expect(create).toHaveBeenCalledWith('workspace', realpathSync(path))
  })
})

describe('宿主 HTTP 认证', () => {
  function mount(withConnection = true, withGate = true) {
    const f = fixture()
    const routes: Array<{ kind: string; path: string; handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> }> = []
    const rejection = vi.fn((req: IncomingMessage) => req.headers.origin === 'https://outside.example' ? 403 : req.headers.cookie === 'audit-fixture=authenticated' ? undefined : 401)
    const effects: Array<() => void> = []
    const ctx: any = {
      logger: { warn() {}, info() {}, error() {} }, workspaceRegistry: f.registry, sessions: { list: () => [] },
      connection: withGate ? { requestRejection: rejection } : {}, webServer: { register: (r: any) => { routes.push(r); return () => {} } },
      get: () => undefined, provide() {}, on: () => () => {},
      effect: (fn: () => any) => { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose); return dispose },
      inject: (deps: string[], fn: (ctx: any) => void) => {
        if (deps.length === 0 || deps.every(name => name === 'connection' && withConnection)) fn(ctx)
        return { dispose() {} }
      },
    }
    apply(ctx, { features: { profile: false, multiProject: true } })
    const call = async (headers: IncomingMessage['headers'], operation = 'read') => {
      const req = Readable.from([]) as IncomingMessage
      Object.defineProperty(req, 'socket', { value: { remoteAddress: '127.0.0.1' } })
      req.headers = { host: '127.0.0.1', ...headers }; req.method = 'GET'
      req.url = f.query(operation, join(f.root, 'allowed.txt'))
      const route = routes.find(r => r.path === `/workplace-pro/api/project/${operation}` || r.kind === 'prefix')!
      let status = 0, body = ''
      await route.handler(req, { writeHead: (code: number) => { status = code }, end: (data: string) => { body = String(data) } } as unknown as ServerResponse)
      return { status, body }
    }
    writeFileSync(join(f.root, 'allowed.txt'), '认证夹具')
    return { routes, rejection, call }
  }
  // 0.3.0-rc.1 把 HTTP 准入搬进了 webserver，`connection.requestRejection` 不再保证存在。
  // 过去无保护地调用会在 handler 里抛错，宿主回一个没有正文的 400——工作区总览面板
  // 正文显示的正是「HTTP 400」。缺这个门时只跳过重复检查，读取照常成立。
  it('连接门缺失时仍完成读取，而不是抛错变成 400', async () => {
    const f = mount(true, false)
    const result = await f.call({})
    expect(result.status).toBe(200)
    expect(f.rejection).not.toHaveBeenCalled()
  })

  it('无浏览器认证时，伪造 loopback Host 仍被拒绝', async () => {
    const f = mount(); expect((await f.call({})).status).toBe(401); expect(f.rejection).toHaveBeenCalled()
  })
  it('认证 Cookie 不豁免不可信 Origin', async () => {
    const f = mount(); expect((await f.call({ cookie: 'audit-fixture=authenticated', origin: 'https://outside.example' })).status).toBe(403)
  })
  it('允许经宿主认证的正常读取', async () => {
    const f = mount(); expect((await f.call({ cookie: 'audit-fixture=authenticated' })).status).toBe(200)
  })
  it.each([
    { host: 'outside.example' }, { host: '127.0.0.1.evil.example' }, { host: '127.0.0.1@evil.example' },
    { origin: 'null' }, { origin: 'http://localhost' }, { 'sec-fetch-site': 'cross-site' },
  ])('宿主认证通过后仍拒绝不可信请求 %j', async (headers) => {
    const f = mount()
    expect((await f.call({ cookie: 'audit-fixture=authenticated', ...headers })).status).toBe(403)
  })
  it('所有路径精确注册，不暴露前缀路由', () => {
    const f = mount(); expect(f.routes.length).toBeGreaterThan(1); expect(f.routes.every(r => r.kind === 'exact')).toBe(true)
  })
  it('宿主认证服务缺席时不发布接口', () => {
    expect(mount(false).routes).toHaveLength(0)
  })
  it.each(['ping', 'dirs', 'project', 'list', 'search', 'read', 'write', 'upload', 'file', 'pick-roots', 'pick-list', 'open-directory', 'folder-sessions', 'project-board'])('匿名请求 %s 均先经过认证拒绝', async (operation) => {
    const f = mount()
    expect((await f.call({}, operation)).status).toBe(401)
    expect(f.rejection).toHaveBeenCalledOnce()
  })
})
