/**
 * Host open-path route tests: payload validation (absolute existing path —
 * file OR directory), the reported kind, and the platform command matrix.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { openerCommand, openPathRequest, type PathKind } from '../src/open-path.ts'

describe('openPathRequest', () => {
  const base = mkdtempSync(join(tmpdir(), 'dsh-codex-open-path-test-'))
  const dirA = join(base, 'a')
  const fileA = join(base, 'a.txt')

  beforeAll(() => {
    mkdirSync(dirA, { recursive: true })
    writeFileSync(fileA, 'x', 'utf8')
  })

  afterAll(() => {
    rmSync(base, { recursive: true, force: true })
  })

  it('opens an existing directory and reports it as a directory', () => {
    const opened: Array<{ path: string; kind: PathKind }> = []
    const result = openPathRequest({ path: dirA }, (path, kind) => { opened.push({ path, kind }) })
    expect(result.status).toBe(200)
    expect(result.body).toEqual({ ok: true })
    expect(opened).toEqual([{ path: dirA, kind: 'directory' }])
  })

  it('opens an existing file and reports it as a file (用默认程序打开)', () => {
    const opened: Array<{ path: string; kind: PathKind }> = []
    const result = openPathRequest({ path: fileA }, (path, kind) => { opened.push({ path, kind }) })
    expect(result.status).toBe(200)
    expect(result.body).toEqual({ ok: true })
    expect(opened).toEqual([{ path: fileA, kind: 'file' }])
  })

  it('rejects a missing or non-string path', () => {
    expect(openPathRequest(undefined).status).toBe(400)
    expect(openPathRequest({}).status).toBe(400)
    expect(openPathRequest({ path: 42 }).status).toBe(400)
    expect(openPathRequest({ path: '' }).status).toBe(400)
  })

  it('rejects a relative path', () => {
    expect(openPathRequest({ path: 'relative\\dir' }).status).toBe(400)
  })

  it('rejects a path that exists as neither file nor directory', () => {
    const result = openPathRequest({ path: join(base, 'nope') })
    expect(result.status).toBe(404)
    expect(result.body).toMatchObject({ ok: false, error: expect.stringContaining('not an existing file or directory') })
  })

  it('reports an opener failure', () => {
    const result = openPathRequest({ path: dirA }, () => { throw new Error('boom') })
    expect(result.status).toBe(500)
    expect(result.body).toMatchObject({ ok: false, error: 'boom' })
  })
})

describe('openerCommand', () => {
  it('uses `open` on macOS for both kinds', () => {
    expect(openerCommand('darwin', '/tmp/a.txt', 'file')).toEqual({ command: 'open', args: ['/tmp/a.txt'] })
    expect(openerCommand('darwin', '/tmp/a.txt', 'file', 'reveal')).toEqual({ command: 'open', args: ['-R', '/tmp/a.txt'] })
    expect(openerCommand('darwin', '/tmp/dir', 'directory')).toEqual({ command: 'open', args: ['/tmp/dir'] })
  })

  it('uses explorer.exe for a Windows directory', () => {
    expect(openerCommand('win32', 'C:\\proj', 'directory')).toEqual({ command: 'explorer.exe', args: ['C:\\proj'] })
  })

  it.each(['C:\\proj\\a&calc.txt', 'C:\\proj\\%COMSPEC%.txt', 'C:\\proj\\a!x!.txt', 'C:\\proj\\a".txt'])('Windows 拒绝 shell 可展开路径 %s', (path) => {
    expect(() => openerCommand('win32', path, 'file')).toThrow('unsafe Windows shell characters')
  })
  it('未支持的平台不生成 Windows 打开命令', () => {
    expect(() => openerCommand('linux', '/tmp/a', 'file')).toThrow('only supported')
  })
  it('routes a Windows FILE through cmd/start so the default app launches', () => {
    // `explorer.exe <file>` only reveals the containing folder; `start` runs the
    // associated program. The empty argument is start's window-title slot.
    expect(openerCommand('win32', 'C:\\proj\\a.txt', 'file')).toEqual({
      command: 'cmd',
      args: ['/c', 'start', '', 'C:\\proj\\a.txt'],
    })
  })
})
