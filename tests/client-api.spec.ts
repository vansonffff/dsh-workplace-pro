/**
 * Client spaces API tests: the fetch face over the host routes — payload
 * mapping, path encoding, and error surfacing (server message + network
 * failure).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createSpacesApi, SpacesApiError } from '../src/client/api.ts'

/** A minimal Response double. */
function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

describe('createSpacesApi', () => {
  const api = createSpacesApi('/workplace-pro/api/project')
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('gets one workspace dirs through the encoded id query', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true, dirs: ['D:\\b'] }))
    expect(await api.getDirs('s/1')).toEqual(['D:\\b'])
    expect(fetchMock.mock.calls[0]![0]).toBe('/workplace-pro/api/project/dirs?workspaceId=s%2F1')
  })

  it('sets dirs with a JSON body', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true, dirs: ['D:\\b'] }))
    expect(await api.setDirs('s1', ['D:\\b'])).toEqual(['D:\\b'])
    const [, init] = fetchMock.mock.calls[0]!
    expect(init?.method).toBe('PUT')
    expect(init?.body).toBe(JSON.stringify({ workspaceId: 's1', dirs: ['D:\\b'] }))
  })

  it('opens a local directory through the plugin route', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }))
    await api.openPath('E:\\proj')
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('/workplace-pro/api/project/open-directory')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe(JSON.stringify({ path: 'E:\\proj', cwd: 'E:\\proj' }))
  })

  it('surfaces the server error message with the status', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { ok: false, error: 'not an existing directory: X' }))
    await expect(api.setDirs('s1', ['X'])).rejects.toMatchObject({
      name: 'SpacesApiError',
      status: 400,
      message: 'not an existing directory: X',
    })
  })

  it('explains a missing folder sessions route when only the client has reloaded', async () => {
    fetchMock.mockResolvedValue(new Response('Not Found', { status: 404 }))
    await expect(api.folderSessions('w1', '/workspace/child')).rejects.toMatchObject({
      status: 404,
      message: '文件夹会话服务尚未加载。请完全退出并重新打开 DSH 后再试。',
    })
  })

  it('preserves an explicit folder sessions error from a running host', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, { ok: false, error: '找不到工作区' }))
    await expect(api.folderSessions('w1', '/workspace/child')).rejects.toMatchObject({
      status: 404,
      message: '找不到工作区',
    })
  })

  it('wraps network failures', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    await expect(api.getDirs('w1')).rejects.toBeInstanceOf(SpacesApiError)
    await expect(api.getDirs('w1')).rejects.toMatchObject({ status: 0 })
  })
})
