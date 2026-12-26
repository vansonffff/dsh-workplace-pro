/** 多目录模块的 HTTP 适配器：复用宿主认证，精确注册既有路径。 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import { folderSessionCreator } from './folder-session-host.ts'
import { dirsApi } from './dirs-api.ts'
import type { DirsStore, WorkspaceRegistryFace } from './dirs-store.ts'
import { DIRS_API_BASE } from './api-paths.ts'
import { localhostRequestRejection } from './localhost-trust.ts'
import type { ProjectBoardHost } from './project-board-host.ts'

/** `multiProject` 半边路由表。 */
export const DIRS_HTTP_PATHS = [
  'ping', 'dirs', 'project', 'list', 'search', 'read', 'write', 'upload', 'file',
  'pick-roots', 'pick-list', 'open-directory', 'folder-sessions', 'project-board',
].map(name => `${DIRS_API_BASE}/${name}`)

/** 宿主 connection 的公开请求认证面；不读取或另存其凭据。 */
export interface ConnectionRequestGate {
  requestRejection?(request: IncomingMessage): number | undefined
}

/**
 * Ask the host's connection gate, tolerating a host build that no longer has one.
 *
 * DSH 0.3.0-rc.1 moved HTTP admission into its webserver (`WebRoute.auth`, on by
 * default), so `connection.requestRejection` is not guaranteed to exist. Calling
 * it unguarded threw inside the handler, and the host answered the bare 400 the
 * workspace overview panel was showing; the webserver's own admission still
 * requires authentication, so skipping a missing gate only drops a duplicate check.
 */
export function connectionRejection(connection: unknown, request: IncomingMessage): number | undefined {
  const gate = connection as ConnectionRequestGate | undefined
  return typeof gate?.requestRejection === 'function' ? gate.requestRejection(request) : undefined
}

function json(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

/** 在读取请求体前先认证，并限制上传 JSON 的内存占用。 */
async function readBody(request: IncomingMessage): Promise<unknown> {
  if (request.method !== 'POST' && request.method !== 'PUT') return undefined
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += bytes.length
    if (size > 140 * 1024 * 1024) throw new Error('请求体超过大小限制')
    chunks.push(bytes)
  }
  return chunks.length === 0 ? undefined : JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/** connection 缺席时不发布接口；注销该 fiber 会撤销全部精确路由。 */
export function mountDirsHttp(ctx: Context, store: DirsStore, registry: WorkspaceRegistryFace, projectBoard: ProjectBoardHost): { dispose(): void } {
  return ctx.inject(['connection'] as never, (scoped: Context) => {
    const connection = (scoped as unknown as { connection: ConnectionRequestGate }).connection
    const handler = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
      const rejection = connectionRejection(connection, request) ?? localhostRequestRejection(request)
      if (rejection !== undefined) {
        json(response, rejection, { ok: false, error: rejection === 401 ? 'unauthorized' : 'forbidden' })
        return
      }
      const url = new URL(request.url ?? '/', 'http://127.0.0.1')
      let body: unknown
      try { body = await readBody(request) } catch {
        json(response, 400, { ok: false, error: '请求体无效或超过大小限制' })
        return
      }
      let result: Awaited<ReturnType<typeof dirsApi>>
      try {
        result = await dirsApi(store, registry, request.method ?? 'GET', `${url.pathname}${url.search}`, body, {
          projectBoard,
          createFolderSession: folderSessionCreator(ctx),
          handoffSession: input => projectBoard.handoffSession(input),
          setSessionDirectory: (sessionId, path) => projectBoard.syncSessionDirectory(sessionId, path),
          // cwd 来源是宿主已加载的会话，不接受客户端自行声明权限根。
          sessionCwds: () => ctx.sessions.list().map(session => session.header.cwd).filter((cwd): cwd is string => typeof cwd === 'string'),
        })
      } catch (error) {
        // An escaping exception used to become a body-less 400 from the host,
        // leaving the panel with "HTTP 400" and nothing to act on. Report it as
        // what it is, with the message, so a host-side break is diagnosable.
        const message = error instanceof Error ? error.message : String(error)
        ctx.logger?.warn?.(`[dsh-workplace-pro] ${url.pathname} failed: ${message}`)
        json(response, 500, { ok: false, error: `工作区接口异常：${message}` })
        return
      }
      if (result.raw !== undefined) {
        response.writeHead(result.status, { 'content-type': result.contentType ?? 'application/octet-stream', ...result.headers })
        response.end(result.raw)
      } else json(response, result.status, result.body)
    }
    for (const path of DIRS_HTTP_PATHS) {
      scoped.effect(() => scoped.webServer.register({ kind: 'exact', path, handler }), `dsh-workplace-pro: ${path}`)
    }
  })
}
