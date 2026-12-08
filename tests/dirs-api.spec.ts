/**
 * Additional-dir config API tests: the pure route function over a real
 * temporary store — GET/PUT semantics, auto-anchoring, validation, 404/405,
 * and persistence. A registry-backed workspace with no recorded dirs reads
 * as empty (200), and its first PUT anchors the record.
 */

import { realpathSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, afterEach, describe, expect, it } from 'vitest'

import { loadWorkspaceDirs, projectIdentity, registerProjectFolder, saveWorkspaceProjectMode } from '../src/dirs-config.ts'
import { DirsStore } from '../src/dirs-store.ts'
import type { WorkspaceRegistryFace } from '../src/dirs-store.ts'
import { dirsApi } from '../src/dirs-api.ts'
import { clearDirs } from './helpers/dirs-test-db.ts'

describe('dirs API', () => {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'dsh-crud-')))
  const rootA = join(base, 'root-a')
  const rootB = join(base, 'root-b')
  mkdirSync(rootA)
  mkdirSync(rootB)
  const configPath = join(base, 'dirs.json')
  const previousConfig = process.env.DSH_CODEX_PROJECT_CONFIG
  const store = new DirsStore()

  const registry: WorkspaceRegistryFace = {
    list: () => [
      { id: 'w-known', path: rootA },
      { id: 'w-add', path: rootB },
    ],
  }

  function api(method: string, pathname: string, body?: unknown) {
    return dirsApi(store, registry, method, pathname, body)
  }

  afterEach(() => {
    if (previousConfig === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
    else process.env.DSH_CODEX_PROJECT_CONFIG = previousConfig
    clearDirs(configPath)
  })

  afterAll(() => {
    rmSync(base, { recursive: true, force: true })
  })

  it('starts empty and supports the mount smoke', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const ping = await api('GET', '/workplace-pro/api/project/ping')
    expect(ping.status).toBe(200)
    expect(ping.body).toEqual({ ok: true, plugin: 'dsh-workplace-pro' })
    const list = await api('GET', '/workplace-pro/api/project/dirs')
    expect(list.status).toBe(200)
    expect(list.body).toEqual({ ok: true, spaces: {} })
  })

  it('anchors a record, then sets and lists its dirs', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    await store.anchor('w-known', rootA)
    const dirs = await api('PUT', '/workplace-pro/api/project/dirs', { workspaceId: 'w-known', dirs: [rootB] })
    expect(dirs.status).toBe(200)
    expect((dirs.body as { dirs: string[] }).dirs).toEqual([rootB])

    const listed = await api('GET', '/workplace-pro/api/project/dirs?workspaceId=w-known')
    expect(listed.status).toBe(200)
    expect((listed.body as { dirs: string[] }).dirs).toEqual([rootB])
  })

  it('persists to the data file', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    await store.anchor('w-known', rootA)
    await api('PUT', '/workplace-pro/api/project/dirs', { workspaceId: 'w-known', dirs: [rootB] })
    expect(loadWorkspaceDirs()['w-known']?.dirs).toEqual([rootB])
  })

  it('clears dirs with an empty array without deleting the record', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    await store.anchor('w-known', rootA)
    const cleared = await api('PUT', '/workplace-pro/api/project/dirs', { workspaceId: 'w-known', dirs: [] })
    expect(cleared.status).toBe(200)
    expect((cleared.body as { dirs: string[] }).dirs).toEqual([])
    expect(loadWorkspaceDirs()['w-known']?.path).toBe(rootA)
  })

  it('dedupes duplicate dirs', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    await store.anchor('w-known', rootA)
    const set = await api('PUT', '/workplace-pro/api/project/dirs', { workspaceId: 'w-known', dirs: [rootB, rootB] })
    expect((set.body as { dirs: string[] }).dirs).toEqual([rootB])
  })

  it('reads a registry workspace WITHOUT a record as an empty list (200)', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const listed = await api('GET', '/workplace-pro/api/project/dirs?workspaceId=w-add')
    expect(listed.status).toBe(200)
    expect(listed.body).toEqual({ ok: true, dirs: [] })
  })

  it('anchors automatically on the first PUT for an unrecorded registry workspace', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const put = await api('PUT', '/workplace-pro/api/project/dirs', { workspaceId: 'w-add', dirs: [rootA] })
    expect(put.status).toBe(200)
    const record = loadWorkspaceDirs()['w-add']
    expect(record?.path).toBe(rootB)
    expect(record?.dirs).toEqual([rootA])
  })

  it('rejects a completely unknown workspace id with 404', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const get = await api('GET', '/workplace-pro/api/project/dirs?workspaceId=nope')
    expect(get.status).toBe(404)
    const put = await api('PUT', '/workplace-pro/api/project/dirs', { workspaceId: 'nope', dirs: [rootB] })
    expect(put.status).toBe(404)
  })

  it('rejects invalid input with 400', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const badBody = await api('PUT', '/workplace-pro/api/project/dirs', 'nonsense')
    expect(badBody.status).toBe(400)
    const missingId = await api('PUT', '/workplace-pro/api/project/dirs', { dirs: [rootB] })
    expect(missingId.status).toBe(400)
    const badDirs = await api('PUT', '/workplace-pro/api/project/dirs', { workspaceId: 'w-known', dirs: 'no' })
    expect(badDirs.status).toBe(400)
  })

  it('returns 405 for unsupported methods and 404 for unknown routes', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const method = await api('POST', '/workplace-pro/api/project/dirs')
    expect(method.status).toBe(405)
    const unknown = await api('GET', '/workplace-pro/api/project/other')
    expect(unknown.status).toBe(404)
  })
})

describe('project folder API (/project and /list)', () => {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'dsh-project-')))
  const rootA = join(base, 'root-a')
  const rootB = join(base, 'root-b')
  const gone = join(base, 'gone-dir')
  mkdirSync(rootA)
  mkdirSync(rootB)
  // A nested file + dir inside the main root for listing assertions.
  const inner = join(rootA, 'inner')
  mkdirSync(inner)
  writeFileSync(join(inner, 'a.ts'), 'export const a = 1')
  writeFileSync(join(rootA, 'top.txt'), 'hi')
  const configPath = join(base, 'dirs.json')
  const previousConfig = process.env.DSH_CODEX_PROJECT_CONFIG
  const store = new DirsStore()

  const registry: WorkspaceRegistryFace = {
    list: () => [
      { id: 'w-known', path: rootA },
      { id: 'w-other', path: rootB },
    ],
  }

  function api(method: string, pathname: string, body?: unknown) {
    return dirsApi(store, registry, method, pathname, body)
  }

  afterEach(() => {
    if (previousConfig === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
    else process.env.DSH_CODEX_PROJECT_CONFIG = previousConfig
    clearDirs(configPath)
  })

  afterAll(() => {
    rmSync(base, { recursive: true, force: true })
  })

  it('returns project null when no record anchors the cwd', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const res = await api('GET', `/workplace-pro/api/project/project?cwd=${encodeURIComponent(rootB)}`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true, project: null })
  })

  it('resolves the project anchored at the cwd with its shared dirs', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    await store.anchor('w-known', rootA)
    await api('PUT', '/workplace-pro/api/project/dirs', { workspaceId: 'w-known', dirs: [rootB] })
    const res = await api('GET', `/workplace-pro/api/project/project?cwd=${encodeURIComponent(rootA)}`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      ok: true,
      project: { workspaceId: 'w-known', path: rootA, dirs: [rootB], missingDirs: [] },
    })
  })

  it('reports a vanished shared dir in missingDirs instead of failing', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    await store.anchor('w-known', rootA)
    await api('PUT', '/workplace-pro/api/project/dirs', { workspaceId: 'w-known', dirs: [rootB, gone] })
    const res = await api('GET', `/workplace-pro/api/project/project?cwd=${encodeURIComponent(rootA)}`)
    expect(res.status).toBe(200)
    const project = (res.body as { project: { dirs: string[]; missingDirs: string[] } }).project
    expect(project.dirs).toEqual([rootB])
    expect(project.missingDirs).toEqual([gone])
  })

  it('requires the cwd query parameter', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const res = await api('GET', '/workplace-pro/api/project/project')
    expect(res.status).toBe(400)
  })

  it('lists a project-root directory level', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    await store.anchor('w-known', rootA)
    const res = await api('GET', `/workplace-pro/api/project/list?cwd=${encodeURIComponent(rootA)}&path=${encodeURIComponent(rootA)}`)
    expect(res.status).toBe(200)
    const body = res.body as { ok: boolean; path: string; entries: Array<{ name: string; isDir: boolean }> }
    expect(body.ok).toBe(true)
    // dirs-first sort: 'inner' before 'top.txt'
    expect(body.entries.map(entry => entry.name)).toEqual(['inner', 'top.txt'])
    expect(body.entries[0]!.isDir).toBe(true)
    expect(body.entries[1]!.isDir).toBe(false)
  })

  it('只在受围栏约束的工作台列表返回元信息，并按搜索开关跳过隐藏目录', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const project = join(rootB, 'metadata')
    const hidden = join(project, '.hidden')
    mkdirSync(hidden, { recursive: true })
    writeFileSync(join(project, '检索.txt'), 'abc')
    writeFileSync(join(hidden, '隐藏检索.txt'), 'secret')
    if (process.platform !== 'win32') symlinkSync(join(rootA, 'top.txt'), join(project, '链接.txt'))
    try {
      saveWorkspaceProjectMode('w-other', 'multiple')
      registerProjectFolder('w-other', 'metadata')
      const scope = new URLSearchParams({ workspaceId: 'w-other', projectId: projectIdentity('w-other', 'metadata'), cwd: project })
      const list = await api('GET', `/workplace-pro/api/project/list?${scope}&path=${encodeURIComponent(project)}`)
      expect(list.status).toBe(200)
      const { entries } = list.body as { entries: { name: string; modifiedAt?: string; size?: number }[] }
      expect(entries.find(entry => entry.name === '检索.txt')).toMatchObject({ modifiedAt: expect.any(String), size: 3 })
      expect(entries.find(entry => entry.name === '.hidden')).toMatchObject({ modifiedAt: expect.any(String) })
      if (process.platform !== 'win32') expect(entries.find(entry => entry.name === '链接.txt')).not.toHaveProperty('modifiedAt')
      const search = `/workplace-pro/api/project/search?${scope}&query=${encodeURIComponent('检索')}`
      expect((await api('GET', search + '&hideHidden=1')).body).toMatchObject({
        results: [{ name: '检索.txt', size: 3, modifiedAt: expect.any(String) }],
      })
      expect((await api('GET', search)).body).toMatchObject({
        results: expect.arrayContaining([expect.objectContaining({ name: '隐藏检索.txt' })]),
      })
      expect((await api('GET', `/workplace-pro/api/project/list?${scope}&path=${encodeURIComponent(rootA)}`)).status).toBe(403)
    } finally {
      rmSync(project, { recursive: true, force: true })
    }
  })

  it('fences listing to the project roots (403 outside)', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    await store.anchor('w-known', rootA)
    const outside = join(base, 'elsewhere')
    mkdirSync(outside)
    const res = await api('GET', `/workplace-pro/api/project/list?cwd=${encodeURIComponent(rootA)}&path=${encodeURIComponent(outside)}`)
    expect(res.status).toBe(403)
  })

  it('falls back to the cwd root when no project is configured', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    // No project anchors rootB: the tab's fallback lists the session's own cwd.
    const inside = await api('GET', `/workplace-pro/api/project/list?cwd=${encodeURIComponent(rootB)}&path=${encodeURIComponent(rootB)}`)
    expect(inside.status).toBe(200)
    expect((inside.body as { ok: boolean }).ok).toBe(true)
    // Still fenced to that cwd: a path outside it is rejected.
    const outside = await api('GET', `/workplace-pro/api/project/list?cwd=${encodeURIComponent(rootB)}&path=${encodeURIComponent(rootA)}`)
    expect(outside.status).toBe(403)
  })

  it('allows listing a surviving shared dir (cross-drive-style root)', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    await store.anchor('w-known', rootA)
    await api('PUT', '/workplace-pro/api/project/dirs', { workspaceId: 'w-known', dirs: [rootB] })
    const res = await api('GET', `/workplace-pro/api/project/list?cwd=${encodeURIComponent(rootA)}&path=${encodeURIComponent(rootB)}`)
    expect(res.status).toBe(200)
  })
})

describe('project file API (/read, /write, /file)', () => {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'dsh-file-')))
  const rootA = join(base, 'root-a')
  mkdirSync(rootA)
  const textFile = join(rootA, 'note.md')
  writeFileSync(textFile, '# hello')
  const imageFile = join(rootA, 'pic.png')
  writeFileSync(imageFile, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  const configPath = join(base, 'dirs.json')
  const previousConfig = process.env.DSH_CODEX_PROJECT_CONFIG
  const store = new DirsStore()

  const registry: WorkspaceRegistryFace = {
    list: () => [{ id: 'w-known', path: rootA }],
  }

  function api(method: string, pathname: string, body?: unknown) {
    return dirsApi(store, registry, method, pathname, body)
  }

  afterEach(() => {
    if (previousConfig === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
    else process.env.DSH_CODEX_PROJECT_CONFIG = previousConfig
    clearDirs(configPath)
  })

  afterAll(() => {
    rmSync(base, { recursive: true, force: true })
  })

  it('reads a text file within the project roots', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const res = await api('GET', `/workplace-pro/api/project/read?cwd=${encodeURIComponent(rootA)}&path=${encodeURIComponent(textFile)}`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true, path: textFile, content: '# hello', truncated: false })
  })

  it('writes and re-reads a file', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const target = join(rootA, 'nested', 'out.ts')
    const written = await api('POST', '/workplace-pro/api/project/write', { cwd: rootA, path: target, content: 'export const x = 1' })
    expect(written.status).toBe(200)
    expect(written.body).toEqual({ ok: true, path: target })
    const res = await api('GET', `/workplace-pro/api/project/read?cwd=${encodeURIComponent(rootA)}&path=${encodeURIComponent(target)}`)
    expect(res.status).toBe(200)
    expect((res.body as { content: string }).content).toBe('export const x = 1')
  })

  it('fences read/write to the project roots (403 outside)', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const outside = join(base, 'elsewhere.txt')
    const read = await api('GET', `/workplace-pro/api/project/read?cwd=${encodeURIComponent(rootA)}&path=${encodeURIComponent(outside)}`)
    expect(read.status).toBe(403)
    const write = await api('POST', '/workplace-pro/api/project/write', { cwd: rootA, path: outside, content: 'x' })
    expect(write.status).toBe(403)
  })

  it('serves raw bytes with a media content type', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const res = await api('GET', `/workplace-pro/api/project/file?cwd=${encodeURIComponent(rootA)}&path=${encodeURIComponent(imageFile)}`)
    expect(res.status).toBe(200)
    expect(res.contentType).toBe('image/png')
    expect(res.raw).toBeDefined()
    expect(res.raw!.length).toBe(4)
  })

  it('serves a download disposition for ?download=1', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const res = await api('GET', `/workplace-pro/api/project/file?cwd=${encodeURIComponent(rootA)}&path=${encodeURIComponent(imageFile)}&download=1`)
    expect(res.status).toBe(200)
    expect(res.headers!['content-disposition']).toContain('pic.png')
  })

  it('rejects invalid or missing bodies', async () => {
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    const missingPath = await api('POST', '/workplace-pro/api/project/write', { cwd: rootA, content: 'x' })
    expect(missingPath.status).toBe(400)
    const badContent = await api('POST', '/workplace-pro/api/project/write', { cwd: rootA, path: join(rootA, 'x.txt'), content: 5 })
    expect(badContent.status).toBe(400)
    const noQuery = await api('GET', '/workplace-pro/api/project/read')
    expect(noQuery.status).toBe(400)
  })
})
