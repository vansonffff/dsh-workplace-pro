import { openPathRequest, type PathOpener } from './open-path.ts'
/**
 * The /workplace-pro/api/project JSON route logic as a pure function over the store
 * — the authenticated HTTP adapter in `src/dirs-http.ts` parses the request and calls
 * `dirsApi`, so the whole surface is testable without a server.
 *
 * Routes:
 *  - GET    /workplace-pro/api/project/ping        → mount smoke
 *  - GET    /workplace-pro/api/project/dirs        → one workspace's additional dirs
 *                                            (?workspaceId=<id>) — a workspace
 *                                            with NO recorded dirs returns an
 *                                            empty list (never 404: any
 *                                            registry workspace can manage its
 *                                            additional dirs)
 *  - PUT    /workplace-pro/api/project/dirs        → replace one workspace's dirs
 *                                            ({ workspaceId, dirs }); the
 *                                            workspace is anchored first so a
 *                                            first-time addition creates its
 *                                            record
 *  - GET    /workplace-pro/api/project/project     → the project anchored at a cwd
 *                                            (?cwd=<path>) — { path, dirs,
 *                                            missingDirs } or null
 *  - GET    /workplace-pro/api/project/list        → one project-root directory level
 *                                            (?cwd=<path>&path=<abs>), fenced
 *                                            to the project's roots
 *  - GET    /workplace-pro/api/project/read        → one text file's content
 *                                            (?cwd=<path>&path=<abs>), fenced;
 *                                            capped at READ_CAP bytes with a
 *                                            `truncated` flag
 *  - POST   /workplace-pro/api/project/write       → save a text file
 *                                            ({ cwd, path, content }), fenced
 *  - GET    /workplace-pro/api/project/file        → raw file bytes
 *                                            (?cwd=<path>&path=<abs>[&download=1]),
 *                                            fenced; download sets an
 *                                            attachment disposition
 *  - POST   /workplace-pro/api/project/open-directory → native-open a path (file: default
 *                                              application; directory: file manager)
 *  - GET    /workplace-pro/api/project/pick-roots     → the in-page picker's navigable
 *                                              roots (drive letters / home)
 *  - GET    /workplace-pro/api/project/pick-list      → one arbitrary absolute directory's
 *                                              subdirectories + parent (in-page
 *                                              picker; UNFENCED — lets the user
 *                                              grant any folder, like the native
 *                                              picker, but read-only listings)
 *  - GET    /workplace-pro/api/project/search         → recursive file-name search over the
 *                                              project roots
 *                                              (?cwd=<path>&query=<name>), fenced
 *  - POST   /workplace-pro/api/project/upload         → write uploaded files under the
 *                                              project roots
 *                                              ({ cwd, dir, files: [{ path, contentBase64 }] }),
 *                                              fenced (bounded file count + total bytes)
 *
 *  - GET/POST /workplace-pro/api/project/folder-sessions → native Session bindings for a registered Workspace directory
 *  - GET /workplace-pro/api/project/project-board → 项目总览或工作台，含编排配置
 *  - POST /workplace-pro/api/project/project-board (configure-orchestration) → 更新项目编排配置
 *
 * Errors: 400 for invalid input (bad shape, missing dir, unknown workspace
 * cannot be resolved from the registry), 403 for a path outside a project's
 * roots, 404 for an unknown workspace, 405 for unknown routes/methods.
 * @module dsh-workplace-pro/dirs-api
 */

import { explicitlyRegisteredFolders, listFolderSessions, projectFoldersWithRecords, projectMemberIds, registeredProjects, workspaceProjectMode } from './dirs-config.ts'
import { WORKSPACE_ROOT_FOLDER } from './project-board-types.ts'
import { open, stat } from 'node:fs/promises'
import { extname, isAbsolute, relative, resolve, sep } from 'node:path'

import { DIRS_API_BASE } from './api-paths.ts'

import type { DirsStore, WorkspaceRegistryFace } from './dirs-store.ts'
import { bindFolderSession, unbindFolderSession } from './dirs-config.ts'
import { DirsStoreError } from './dirs-store.ts'
import { canonicalizeDirectory, projectFor } from './project-view.ts'
import { listProjectDirectory } from './project-list.ts'
import { fencedProjectTarget, resolveWorkspaceFolder } from './project-fence.ts'
import { pickLevel, pickRoots } from './pick-browse.ts'
import { searchProjectFiles } from './project-search.ts'
import type { ProjectBoardHost } from './project-board-host.ts'
import type { SessionHandoffRequest, SessionHandoffResult } from './session-handoff.ts'

/**
 * One API response: HTTP status plus a JSON body, optionally a raw byte
 * payload (the /file route) with its content type and extra headers.
 */
export interface ApiResponse {
  status: number
  body: unknown
  raw?: Buffer
  contentType?: string
  headers?: Record<string, string>
}

/** Text reads are capped so a giant file cannot pin the GUI or the bridge. */
export const READ_CAP = 4 * 1024 * 1024

function json(status: number, body: unknown): ApiResponse {
  return { status, body }
}

function ok(body: unknown): ApiResponse {
  return json(200, body)
}

/** Validate a non-empty string field or throw 400. */
function requireString(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DirsStoreError('invalid', `${key} must be a non-empty string`)
  }
  return value
}

/** Parse and shape-validate a PUT body into `{ workspaceId, dirs }`. */
function parsePut(body: unknown): { workspaceId: string; dirs: string[] } {
  if (typeof body !== 'object' || body === null) {
    throw new DirsStoreError('invalid', 'request body must be an object')
  }
  const record = body as Record<string, unknown>
  const workspaceId = requireString(record, 'workspaceId')
  const rawDirs = record.dirs
  if (!Array.isArray(rawDirs) || rawDirs.some(dir => typeof dir !== 'string' || dir === '')) {
    throw new DirsStoreError('invalid', 'dirs must be an array of non-empty strings')
  }
  return { workspaceId, dirs: rawDirs as string[] }
}

/** 可信权限根来源；仅由 host 传入，不能从 HTTP JSON 获取。 */
export interface DirsApiAuthority {
  projectBoard?: Pick<ProjectBoardHost, 'read' | 'change' | 'detail' | 'calendarTargets' | 'leadsSummary'>
  sessionCwds?: () => readonly string[]
  createFolderSession?: (workspaceId: string, path: string) => Promise<string>
  /** 把源会话核心内容交接给同项目的新会话。 */
  handoffSession?: (input: SessionHandoffRequest) => Promise<SessionHandoffResult>
  /** 绑定/解绑后同步宿主会话的原生工作目录（右上角「环境」读取该路径）。 */
  setSessionDirectory?: (sessionId: string, path: string) => Promise<void>
  /** 仅供宿主/测试注入，绝不读取 HTTP JSON 内的 opener。 */
  openPath?: PathOpener
}

/** 解析可选的模型路由字段（provider/model 必填，effort 可选）。 */
function optionalRoute(value: unknown): SessionHandoffRequest['route'] {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'object' || Array.isArray(value)) throw new DirsStoreError('invalid', '无效的模型路由')
  const record = value as Record<string, unknown>
  const reasoningEffort = typeof record.reasoningEffort === 'string' && record.reasoningEffort.trim() !== ''
    ? record.reasoningEffort.trim() : undefined
  return {
    provider: requireString(record, 'provider'),
    model: typeof record.model === 'string' ? record.model : '',
    ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
  }
}

/** 解析可选的布尔开关。 */
function optionalBoolean(record: Record<string, unknown>, key: string): boolean | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') throw new DirsStoreError('invalid', `${key} 须为布尔值`)
  return value
}

/** A fenced project target: the canonical cwd plus its writable roots. */
interface FencedProject {
  members?: string[]
  canonical: string
  roots: string[]
}

/**
 * Resolve the project a cwd anchors and its writable roots — the main root
 * and its surviving shared dirs. With no project config the fence anchors to
 * the session's own cwd as a single root (the tab's no-config fallback), so
 * every project-facing route shares one fence definition.
 * @param store - the persisted store.
 * @param cwd - the session's working directory (absolute).
 * @returns the canonical cwd and the fence roots.
 * @throws 400 when the cwd is not an existing directory.
 */
async function fenceFor(store: DirsStore, registry: WorkspaceRegistryFace, cwd: string, authority: DirsApiAuthority, input?: Record<string, unknown>): Promise<FencedProject> {
  const canonical = canonicalizeDirectory(cwd)
  if (canonical === undefined) {
    throw new DirsStoreError('invalid', 'cwd is not an existing directory')
  }
  if (input?.projectId !== undefined) {
    const workspaceId = requireString(input, 'workspaceId')
    const projectId = requireString(input, 'projectId')
    const workspace = registry.list().find(candidate => candidate.id === workspaceId)
    const project = registeredProjects(workspaceId).find(candidate => candidate.id === projectId)
    if (!workspace || !project) throw new DirsStoreError('not-found', '找不到项目')
    const mode = workspaceProjectMode(workspaceId)
    const allowed = mode === 'single' ? project.folder === WORKSPACE_ROOT_FOLDER
      : mode === 'multiple' && project.folder !== WORKSPACE_ROOT_FOLDER
        && [...projectFoldersWithRecords(workspaceId), ...explicitlyRegisteredFolders(workspaceId)].includes(project.folder)
    const root = allowed && await resolveWorkspaceFolder(workspace.path, cwd)
    if (!root || root.folder !== project.folder) throw new DirsStoreError('forbidden', '项目目录或模式已变化')
    return { canonical, roots: [root.path], members: projectMemberIds(workspaceId, project.folder, workspace.sessionIds) }
  }
  const trustedPaths = [...registry.list().map(workspace => workspace.path), ...(authority.sessionCwds?.() ?? [])]
  if (!trustedPaths.some(path => canonicalizeDirectory(path) === canonical)) {
    throw new DirsStoreError('forbidden', 'cwd is not a registered workspace or a loaded session directory')
  }
  const project = projectFor(await store.load(), canonical)
  const roots = project === undefined ? [canonical] : [project.path, ...project.dirs]
  return { canonical, roots }
}

/** Read a text file up to READ_CAP bytes; longer files flag `truncated`. */
export async function readProjectFile(
  path: string,
  maxBytes = READ_CAP,
): Promise<{ content: string; truncated: boolean }> {
  const handle = await open(path, 'r')
  try {
    const { size } = await handle.stat()
    const toRead = Math.min(size, maxBytes)
    const buffer = Buffer.alloc(toRead)
    await handle.read(buffer, 0, toRead, 0)
    return { content: buffer.toString('utf8'), truncated: size > maxBytes }
  } finally {
    await handle.close().catch(() => {})
  }
}

/** A small extension → media content-type map for the /file route. */
const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.pdf': 'application/pdf',
}

/** Read a raw file, fenced to a project's roots, as a byte response. */
export async function readProjectFileRaw(
  path: string,
  download = false,
): Promise<{ raw: Buffer; contentType: string; headers: Record<string, string> }> {
  const { readFile } = await import('node:fs/promises')
  const buffer = await readFile(path)
  const contentType = CONTENT_TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream'
  const headers: Record<string, string> = {}
  if (download) {
    const name = path.split(/[\\/]/).pop() ?? 'file'
    headers['content-disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(name)}`
  }
  return { raw: buffer, contentType, headers }
}

/**
 * Dispatch one request.
 * @param store - the persisted store.
 * @param registry - the host workspace registry (path resolution for anchoring).
 * @param method - the HTTP method (uppercased).
 * @param pathname - the request path INCLUDING any query
 *   (`/workplace-pro/api/project/dirs?workspaceId=<id>`).
 * @param body - the parsed JSON body (PUT).
 * @returns the response.
 */
export async function dirsApi(
  store: DirsStore,
  registry: WorkspaceRegistryFace,
  method: string,
  pathname: string,
  body: unknown,
  authority: DirsApiAuthority = {},
): Promise<ApiResponse> {
  try {
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/ping`) {
      return ok({ ok: true, plugin: 'dsh-workplace-pro' })
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/project-board`) {
      const board = authority.projectBoard
      if (!board) return json(503, { ok: false, error: '项目总览服务尚未加载' })
      if (method === 'GET') {
        const query = new URL(pathname, 'http://127.0.0.1').searchParams
        if (query.get('leads') === '1') return ok({ leads: board.leadsSummary() })
        const projectId = query.get('projectId')
        if (query.get('calendarTargets') === '1') return ok({ targets: await board.calendarTargets() })
        if (query.get('didaTargets') === '1' && projectId !== null) {
          return ok({ targets: await board.calendarTargets(requireString(Object.fromEntries(query), 'workspaceId'), projectId) })
        }
        if (projectId !== null) {
          return ok(await board.detail(requireString(Object.fromEntries(query), 'workspaceId'), projectId, query.get('directory') ?? undefined))
        }
        return ok(await board.read(requireString(Object.fromEntries(query), 'workspaceId'), query.get('folder') ?? undefined, query.get('models') === '1'))
      }
      if (method !== 'POST') return json(405, { ok: false, error: 'method not allowed' })
      if (typeof body !== 'object' || body === null) throw new DirsStoreError('invalid', '请求参数无效')
      const fields = body as Record<string, unknown>
      return ok(await board.change(requireString(fields, 'workspaceId'), requireString(fields, 'path'), fields))
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/folder-sessions`) {
      if (method !== 'GET' && method !== 'POST') return json(405, { ok: false, error: 'method not allowed' })
      const input = method === 'GET'
        ? Object.fromEntries(new URL(pathname, 'http://127.0.0.1').searchParams)
        : body
      if (typeof input !== 'object' || input === null) throw new DirsStoreError('invalid', '请求参数无效')
      const fields = input as Record<string, unknown>
      const workspaceId = requireString(fields, 'workspaceId')
      const workspace = registry.list().find(candidate => candidate.id === workspaceId)
      if (workspace === undefined) throw new DirsStoreError('not-found', '找不到工作区')
      const target = await resolveWorkspaceFolder(workspace.path, requireString(fields, 'path'))
      if (target === undefined) throw new DirsStoreError('forbidden', '请选择主工作区根目录或其现有子文件夹')
      const mode = workspaceProjectMode(workspaceId)
      const project = mode === 'multiple' ? [...explicitlyRegisteredFolders(workspaceId), ...projectFoldersWithRecords(workspaceId)]
        .filter(name => name !== WORKSPACE_ROOT_FOLDER && (target.folder === name || target.folder.startsWith(name + sep)))
        .sort((left, right) => right.length - left.length)[0] : undefined
      if (mode === 'multiple' && project === undefined) throw new DirsStoreError('forbidden', '此目录尚未设为项目')
      const folder = mode === 'single' ? WORKSPACE_ROOT_FOLDER : project ?? target.folder
      const directory = target.path
      const members = () => new Set(registry.list().find(candidate => candidate.id === workspaceId)?.sessionIds ?? [])
      const sessions = () => {
        const current = members()
        return projectMemberIds(workspaceId, folder, [...current])
      }
      if (method === 'GET') return ok({ ids: sessions(), canCreate: authority.createFolderSession !== undefined, ...(mode === 'single' ? { implicitMembers: true } : {}) })

      const action = requireString(fields, 'action')
      if (action === 'unbind') {
        if (mode === 'single') throw new DirsStoreError('invalid', '会话按原生工作区自动归入根项目')
        const sessionId = requireString(fields, 'sessionId')
        const wasBound = listFolderSessions(workspaceId, folder).includes(sessionId)
        unbindFolderSession(workspaceId, folder, sessionId)
        if (wasBound && authority.setSessionDirectory) {
          try {
            await authority.setSessionDirectory(sessionId, workspace.path)
          } catch (error) {
            bindFolderSession(workspaceId, folder, sessionId)
            throw error
          }
        }
        return ok({ ids: sessions() })
      }
      if (action === 'handoff-session') {
        const handoff = authority.handoffSession
        if (handoff === undefined) return json(503, { ok: false, error: '宿主未提供会话交接接口' })
        const sourceSessionId = requireString(fields, 'sourceSessionId')
        if (!members().has(sourceSessionId)) throw new DirsStoreError('forbidden', '只能交接这个工作区的原生会话')
        const note = typeof fields.note === 'string' && fields.note.trim() !== '' ? fields.note.trim() : undefined
        const title = typeof fields.title === 'string' && fields.title.trim() !== '' ? fields.title.trim() : undefined
        const route = optionalRoute(fields.route)
        const saveFile = optionalBoolean(fields, 'saveFile')
        const autoSend = optionalBoolean(fields, 'autoSend')
        let result: SessionHandoffResult
        try {
          result = await handoff({
            workspaceId, folder, directory, sourceSessionId,
            ...(title === undefined ? {} : { title }),
            ...(route === undefined ? {} : { route }),
            ...(note === undefined ? {} : { note }),
            ...(saveFile === undefined ? {} : { saveFile }),
            ...(autoSend === undefined ? {} : { autoSend }),
          })
        } catch (error) {
          if (error instanceof DirsStoreError) throw error
          return json(409, { ok: false, error: error instanceof Error ? error.message : String(error) })
        }
        if (mode !== 'single' && !bindFolderSession(workspaceId, folder, result.sessionId)) {
          return json(409, { ok: false, error: '该会话已关联其他目录，请先解除原关联' })
        }
        return ok({
          ids: sessions(), sessionId: result.sessionId, title: result.title, draftPrompt: result.draftPrompt,
          ...(result.handoffFile === undefined ? {} : { handoffFile: result.handoffFile }),
        })
      }
      if (action !== 'create' && action !== 'bind') throw new DirsStoreError('invalid', '未知会话操作')
      let sessionId: string
      let handoffFile: string | undefined
      if (action === 'create') {
        if (fields.handoffFile !== undefined) {
          const requested = requireString(fields, 'handoffFile').trim()
          if (isAbsolute(requested)) throw new DirsStoreError('invalid', '请输入交接文件相对于该文件夹的路径')
          const file = await fencedProjectTarget(resolve(directory, requested), [directory])
          if (file === undefined || !(await stat(file).catch(() => undefined))?.isFile()) {
            throw new DirsStoreError('invalid', '请选择该文件夹内的现有交接文件')
          }
          handoffFile = relative(directory, file)
        }
        const create = authority.createFolderSession
        if (create === undefined) return json(503, { ok: false, error: '宿主未提供在指定文件夹新建会话的接口' })
        try { sessionId = await create(workspaceId, directory) } catch (error) {
          return json(409, { ok: false, error: error instanceof Error ? error.message : String(error) })
        }
      } else sessionId = requireString(fields, 'sessionId')
      if (!members().has(sessionId)) throw new DirsStoreError('forbidden', '只能关联这个工作区的原生会话')
      const alreadyBound = mode === 'single' || listFolderSessions(workspaceId, folder).includes(sessionId)
      if (mode !== 'single' && !bindFolderSession(workspaceId, folder, sessionId)) {
        return json(409, { ok: false, error: '该会话已关联其他目录，请先解除原关联' })
      }
      if (action === 'bind' && authority.setSessionDirectory) {
        try {
          await authority.setSessionDirectory(sessionId, directory)
        } catch (error) {
          if (!alreadyBound) unbindFolderSession(workspaceId, folder, sessionId)
          throw error
        }
      }
      return ok({ ids: sessions(), sessionId, ...(handoffFile === undefined ? {} : { handoffFile }) })
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/dirs`) {
      if (method === 'GET') {
        const query = new URL(pathname, 'http://127.0.0.1').searchParams
        const requested = query.get('workspaceId')
        const records = await store.load()
        if (requested !== null) {
          // An unrecorded workspace is a valid target with no additional
          // dirs (the empty state); only a totally unknown id is an error.
          const record = records[requested]
          if (record === undefined && !isKnownWorkspace(registry, requested)) {
            throw new DirsStoreError('not-found', `no workspace ${requested}`)
          }
          return ok({ ok: true, dirs: record?.dirs ?? [] })
        }
        return ok({ ok: true, spaces: records })
      }
      if (method === 'PUT') {
        const { workspaceId, dirs } = parsePut(body)
        // First-time addition anchors the workspace (resolving its path from
        // the registry); a later PUT just replaces the recorded dirs.
        const anchored = await store.anchor(workspaceId, resolveRegistryPath(registry, workspaceId))
        const record = await store.setDirs(workspaceId, dirs)
        return ok({ ok: true, dirs: record.dirs, path: anchored.path })
      }
      return json(405, { ok: false, error: 'method-not-allowed' })
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/open-directory`) {
      if (method !== 'POST') return json(405, { ok: false, error: 'method-not-allowed' })
      if (typeof body !== 'object' || body === null) throw new DirsStoreError('invalid', 'request body must be an object')
      const record = body as Record<string, unknown>
      const cwd = requireString(record, 'cwd'), path = requireString(record, 'path')
      const { roots, members } = await fenceFor(store, registry, cwd, authority, record)
      const checkedPath = await fencedProjectTarget(path, roots)
      if (checkedPath === undefined) throw new DirsStoreError('forbidden', 'path is outside the project roots')
      if (record.action === 'preview') {
        if (!members || !(await stat(checkedPath).catch(() => undefined))?.isFile()) {
          throw new DirsStoreError('forbidden', '请选择项目内可用的文件')
        }
        return ok({ path: checkedPath, members })
      }
      const action = record.action === 'reveal' ? 'reveal' : 'open'
      const expected = record.action === 'directory' ? 'directory' : record.action === 'file' ? 'file' : undefined
      return openPathRequest({ path: checkedPath }, authority.openPath, action, expected)
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/project`) {
      if (method !== 'GET') {
        return json(405, { ok: false, error: 'method-not-allowed' })
      }
      const query = new URL(pathname, 'http://127.0.0.1').searchParams
      const cwd = query.get('cwd')
      if (cwd === null || cwd === '') {
        throw new DirsStoreError('invalid', 'cwd query parameter is required')
      }
      const { canonical } = await fenceFor(store, registry, cwd, authority, Object.fromEntries(query))
      if (query.has('projectId')) return ok({ ok: true, project: null })
      const records = await store.load()
      const project = projectFor(records, canonical)
      return ok({ ok: true, project: project ?? null })
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/list`) {
      if (method !== 'GET') {
        return json(405, { ok: false, error: 'method-not-allowed' })
      }
      const query = new URL(pathname, 'http://127.0.0.1').searchParams
      const cwd = query.get('cwd')
      const rawPath = query.get('path')
      if (cwd === null || cwd === '' || rawPath === null || rawPath === '') {
        throw new DirsStoreError('invalid', 'cwd and path query parameters are required')
      }
      const { roots } = await fenceFor(store, registry, cwd, authority, Object.fromEntries(query))
      const checkedPath = await fencedProjectTarget(rawPath, roots)
      if (checkedPath === undefined) {
        throw new DirsStoreError('forbidden', `"${rawPath}" is outside the project roots`)
      }
      try {
        const listing = await listProjectDirectory(checkedPath, undefined, query.has('projectId'))
        return ok({ ok: true, path: listing.path, entries: listing.entries, truncated: listing.truncated })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new DirsStoreError('invalid', `cannot list "${rawPath}": ${message}`)
      }
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/search`) {
      if (method !== 'GET') {
        return json(405, { ok: false, error: 'method-not-allowed' })
      }
      const query = new URL(pathname, 'http://127.0.0.1').searchParams
      const cwd = query.get('cwd')
      const needle = query.get('query')
      if (cwd === null || cwd === '' || needle === null) {
        throw new DirsStoreError('invalid', 'cwd and query query parameters are required')
      }
      const { roots } = await fenceFor(store, registry, cwd, authority, Object.fromEntries(query))
      const results = await searchProjectFiles(roots, needle, undefined, {
        hideHidden: query.get('hideHidden') === '1', includeMetadata: query.has('projectId'),
      })
      return ok({ ok: true, results })
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/read`) {
      if (method !== 'GET') {
        return json(405, { ok: false, error: 'method-not-allowed' })
      }
      const query = new URL(pathname, 'http://127.0.0.1').searchParams
      const cwd = query.get('cwd')
      const rawPath = query.get('path')
      if (cwd === null || cwd === '' || rawPath === null || rawPath === '') {
        throw new DirsStoreError('invalid', 'cwd and path query parameters are required')
      }
      const { roots } = await fenceFor(store, registry, cwd, authority)
      const checkedPath = await fencedProjectTarget(rawPath, roots)
      if (checkedPath === undefined) {
        throw new DirsStoreError('forbidden', `"${rawPath}" is outside the project roots`)
      }
      try {
        const { content, truncated } = await readProjectFile(checkedPath)
        return ok({ ok: true, path: rawPath, content, truncated })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new DirsStoreError('invalid', `cannot read "${rawPath}": ${message}`)
      }
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/write`) {
      if (method !== 'POST') {
        return json(405, { ok: false, error: 'method-not-allowed' })
      }
      if (typeof body !== 'object' || body === null) {
        throw new DirsStoreError('invalid', 'request body must be an object')
      }
      const record = body as Record<string, unknown>
      const cwd = requireString(record, 'cwd')
      const rawPath = requireString(record, 'path')
      const content = record.content
      if (typeof content !== 'string') {
        throw new DirsStoreError('invalid', 'content must be a string')
      }
      const { roots } = await fenceFor(store, registry, cwd, authority)
      const checkedPath = await fencedProjectTarget(rawPath, roots)
      if (checkedPath === undefined) {
        throw new DirsStoreError('forbidden', `"${rawPath}" is outside the project roots`)
      }
      try {
        const { writeFile, mkdir } = await import('node:fs/promises')
        const { dirname } = await import('node:path')
        await mkdir(dirname(checkedPath), { recursive: true })
        await writeFile(checkedPath, content, 'utf8')
        return ok({ ok: true, path: rawPath })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new DirsStoreError('invalid', `cannot write "${rawPath}": ${message}`)
      }
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/upload`) {
      if (method !== 'POST') {
        return json(405, { ok: false, error: 'method-not-allowed' })
      }
      if (typeof body !== 'object' || body === null) {
        throw new DirsStoreError('invalid', 'request body must be an object')
      }
      const record = body as Record<string, unknown>
      const cwd = requireString(record, 'cwd')
      const dir = requireString(record, 'dir')
      const rawFiles = record.files
      if (!Array.isArray(rawFiles)) {
        throw new DirsStoreError('invalid', 'files must be an array')
      }
      const files = rawFiles.map((entry, index) => {
        const e = entry as Record<string, unknown>
        const rel = typeof e?.path === 'string' ? e.path : undefined
        const data = typeof e?.contentBase64 === 'string' ? e.contentBase64 : undefined
        if (rel === undefined || data === undefined) {
          throw new DirsStoreError('invalid', `files[${index}] must have a string path and contentBase64`)
        }
        return { rel, data }
      })
      if (files.length > 200) {
        throw new DirsStoreError('invalid', 'upload is capped at 200 files')
      }
      const { roots } = await fenceFor(store, registry, cwd, authority, record)
      const checkedDir = await fencedProjectTarget(dir, roots)
      if (checkedDir === undefined) {
        throw new DirsStoreError('forbidden', `"${dir}" is outside the project roots`)
      }
      try {
        const { writeFile, mkdir } = await import('node:fs/promises')
        const { dirname, join } = await import('node:path')
        let totalBytes = 0
        for (const { rel, data } of files) {
          // Normalize the relative path: split on both separators, drop empty
          // segments, refuse "." / ".." / absolute escapes.
          const segments = rel.split(/[\\/]/).filter(seg => seg !== '')
          if (segments.some(seg => seg === '.' || seg === '..') || rel.startsWith('/') || /^[A-Za-z]:/.test(rel)) {
            throw new DirsStoreError('invalid', `"${rel}" is not a safe relative path`)
          }
          const target = join(checkedDir, ...segments)
          const checkedTarget = await fencedProjectTarget(target, roots)
          if (checkedTarget === undefined) {
            throw new DirsStoreError('forbidden', `"${target}" is outside the project roots`)
          }
          const bytes = Buffer.from(data, 'base64')
          totalBytes += bytes.byteLength
          if (totalBytes > 100 * 1024 * 1024) {
            throw new DirsStoreError('invalid', 'upload exceeds the 100 MB total cap')
          }
          await mkdir(dirname(checkedTarget), { recursive: true })
          await writeFile(checkedTarget, bytes)
        }
        return ok({ ok: true, count: files.length })
      } catch (error) {
        if (error instanceof DirsStoreError) throw error
        const message = error instanceof Error ? error.message : String(error)
        throw new DirsStoreError('invalid', `upload failed: ${message}`)
      }
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/file`) {
      if (method !== 'GET') {
        return json(405, { ok: false, error: 'method-not-allowed' })
      }
      const query = new URL(pathname, 'http://127.0.0.1').searchParams
      const cwd = query.get('cwd')
      const rawPath = query.get('path')
      if (cwd === null || cwd === '' || rawPath === null || rawPath === '') {
        throw new DirsStoreError('invalid', 'cwd and path query parameters are required')
      }
      const { roots } = await fenceFor(store, registry, cwd, authority, Object.fromEntries(query))
      const checkedPath = await fencedProjectTarget(rawPath, roots)
      if (checkedPath === undefined) {
        throw new DirsStoreError('forbidden', `"${rawPath}" is outside the project roots`)
      }
      try {
        const { raw, contentType, headers } = await readProjectFileRaw(checkedPath, query.get('download') === '1')
        return { status: 200, body: undefined, raw, contentType, headers }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new DirsStoreError('invalid', `cannot read "${rawPath}": ${message}`)
      }
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/pick-roots`) {
      if (method !== 'GET') {
        return json(405, { ok: false, error: 'method-not-allowed' })
      }
      return ok({ ok: true, roots: pickRoots() })
    }
    if (pathname.split('?')[0] === `${DIRS_API_BASE}/pick-list`) {
      if (method !== 'GET') {
        return json(405, { ok: false, error: 'method-not-allowed' })
      }
      const query = new URL(pathname, 'http://127.0.0.1').searchParams
      const rawPath = query.get('path')
      if (rawPath === null || rawPath === '') {
        throw new DirsStoreError('invalid', 'path query parameter is required')
      }
      try {
        const level = await pickLevel(rawPath)
        return ok({ ok: true, path: level.path, parent: level.parent, home: level.home, dirs: level.dirs })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new DirsStoreError('invalid', `cannot browse "${rawPath}": ${message}`)
      }
    }
    return json(404, { ok: false, error: 'not-found' })
  } catch (error) {
    if (error instanceof DirsStoreError) {
      const status = error.code === 'not-found' ? 404 : error.code === 'forbidden' ? 403 : error.code === 'conflict' ? 409 : 400
      return json(status, { ok: false, error: error.message })
    }
    throw error
  }
}

/** Whether the id names a registered workspace. */
function isKnownWorkspace(registry: WorkspaceRegistryFace, workspaceId: string): boolean {
  return registry.list().some(candidate => candidate.id === workspaceId)
}

/** Resolve a workspace's canonical path from the registry (throws 404 when unknown). */
function resolveRegistryPath(registry: WorkspaceRegistryFace, workspaceId: string): string {
  const workspace = registry.list().find(candidate => candidate.id === workspaceId)
  if (workspace === undefined) throw new DirsStoreError('not-found', `no workspace ${workspaceId}`)
  return workspace.path
}
