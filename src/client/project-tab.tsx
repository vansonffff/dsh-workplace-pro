/**
 * 项目文件夹 tab (registered into better-sidebar): a FILE-TREE-ONLY panel of
 * the project anchored at the current session's cwd — the main workspace root
 * plus every shared additional dir (cross-drive). It mirrors the better-sidebar
 * Files-tab explorer look: a toolbar with a file-name SEARCH box + refresh +
 * upload-files + upload-folder, above a lazy directory tree whose folder rows
 * expand in place and whose file rows open their preview in a SEPARATE sidebar
 * tab (the plugin's `codex-project:file` tab, which reads through the plugin's
 * multi-root routes — so cross-drive shared dirs preview fine). No inline
 * preview/editor pane lives in this tab; clicking a file hands it to
 * `openPreview`. The search box runs a debounced recursive file-name search
 * over the project roots and shows a flat result list (each opens the preview
 * tab); uploads write files/folders into the project's main root via the
 * plugin's fenced /upload route.
 *
 * With no shared config the tab falls back to the session's own working
 * directory as a single root, so the tree always has content. The tree is
 * self-contained (the client bundle's purity gate forbids value-importing
 * better-sidebar's FileTree): each directory loads its level lazily through the
 * plugin's own /list route, fenced to the project roots on the host.
 *
 * Metrics follow DSH-PLUGIN-DESIGN-SYSTEM 2.0 (Compact + Object List / Search
 * patterns): toolbar Search 36px, rows are Nav Rows (40px, 14/22), the icon
 * lives in a 20px Leading Rail, and行文字 land on the Content Rail (16px page
 * gutter) while the Hover/Selected surface bleeds 8px outward without moving
 * the text. The stylesheet owns these values; this module only hands it the
 * leading-rail indent per depth.
 *
 * Row interactions: expand/collapse a directory; open a file in the preview
 * tab; right-click a row for a context menu — 引用到对话 (file or directory),
 * a file offers 下载, a directory offers 用文件管理器打开 / 上传到此处 (upload files
 * into that folder), and every row can copy its relative / absolute path. The
 * old hover-revealed `@` button was removed — referencing lives in the context
 * menu now.
 * @module dsh-workplace-pro/client/project-tab
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import {
  classifyFileType,
  FileTypeIcon,
  fileSizeText,
  IconCopyOutlineRegular,
  IconDownloadOutlineRegular,
  IconEllipsisOutlineRegular,
  IconFolderOpenRegular,
  IconFolderOpenOutlineRegular,
  IconLinkOutlineRegular,
  IconPlusOutlineRegular,
  IconRefreshOutlineRegular,
  IconRightUpOutlineRegular,
  IconSearchOutlineRegular,
  IconWarningOutlineRegular,
  IconWorkspaceTreeOutlineRegular,
  Menu,
  writeClipboard,
} from '@deepseek-ai/dsh-client-ui-primitives/client'

import type { ProjectEntry, ProjectListing, ProjectSearchResult, ProjectView, SpacesApi, UploadFile } from './api.ts'
import type { ClientRuntimeContext, SidebarTabScope } from './context.ts'
import { insertFileReference } from './file-reference.ts'
import { injectStyles } from './styles.ts'
import { FolderSessions, type FolderSessionNavigation } from './folder-sessions.tsx'
import { FolderPicker } from './folder-picker.tsx'
import { basename, isPathInside, relativePath, resolvePath, samePath } from './paths.ts'
import { ProjectFolderIcon } from './project-folder-icon.tsx'
import { activityTime } from './project-workbench.tsx'

/** The tab's render props: the client ctx, the dirs API, the Session it belongs
 *  to, and how to open a file's preview (into a separate sidebar tab). */
export interface ProjectTabProps {
  ctx: ClientRuntimeContext
  api: SpacesApi
  /** The Session whose project the tree shows (the resource addresses carry it). */
  sessionId: string
  /** That Session's working directory — the tree's main root; absent while the projection is cold. */
  cwd: string | undefined
  /** Open a file's preview in its own sidebar tab. */
  openPreview: (path: string) => void
  /** This Session's workspace id, for the first-time 添加目录 (before any record exists). */
  resolveWorkspaceId: (cwd: string) => string | undefined
  sessionNavigation?: FolderSessionNavigation
  openOverview?: (workspaceId: string, path: string) => void
  projectDirectoryAction?: (workspaceId: string, path: string) => Promise<'open' | 'register' | undefined>
  registerProject?: (workspaceId: string, path: string) => Promise<void>
  mainArea?: boolean
  workspaceId?: string
  workspaceRoot?: string
}

/** One top-level project root. */
type RootRow = { path: string; kind: 'main' | 'shared' | 'missing' }

/** How long the row's "已复制" label stays after a successful copy. */
const COPIED_MS = 1200

/** A context-menu target: the row path, whether it is a file, plus the cursor position. */
type RowMenuState = { path: string; isFile: boolean; x: number; y: number; trigger?: HTMLButtonElement } | null

/**
 * The 项目文件夹 tree-only tab body.
 * @param props - the client ctx, the dirs API, the Session identity, and openPreview.
 */
export function ProjectTab(props: ProjectTabProps): ReactNode {
  const { ctx, api, sessionId, cwd, openPreview, resolveWorkspaceId, sessionNavigation, openOverview, mainArea } = props
  // The reference insert works in the (session, cwd) pair; memoized so the
  // right-click callback keeps a stable identity across renders.
  const scope: SidebarTabScope = useMemo(() => ({ sessionId, cwd }), [sessionId, cwd])
  const [selectedPath, setSelectedPath] = useState<string | null>(() => selectedFiles.get(sessionId) ?? null)
  useEffect(() => { setSelectedPath(selectedFiles.get(sessionId) ?? null) }, [sessionId])
  const openFile = (path: string): void => { selectedFiles.set(sessionId, path); setSelectedPath(path); openPreview(path) }
  const [project, setProject] = useState<ProjectView | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  /** True while a refresh "blink" is animating (button spin + tree flash). */
  const [refreshing, setRefreshing] = useState(false)
  const refreshTimer = useRef<number | undefined>(undefined)
  /** The row whose path was just copied ("已复制" replaces its @ button). */
  const [copiedPath, setCopiedPath] = useState<string | null>(null)
  /** The open context menu: the target row path plus the cursor position. */
  const [rowMenu, setRowMenu] = useState<RowMenuState>(null)
  const [projectMenu, setProjectMenu] = useState<{ target: RowMenuState; action: 'open' | 'register' }>()
  const folderKey = JSON.stringify([sessionId, cwd])
  const [sessionFolder, setSessionFolder] = useState<string | null>(() => sessionFolders.get(folderKey) ?? null)
  useEffect(() => { setSessionFolder(sessionFolders.get(folderKey) ?? null) }, [folderKey])
  const selectSessionFolder = (path: string | null): void => {
    if (path === null) sessionFolders.delete(folderKey)
    else sessionFolders.set(folderKey, path)
    setSessionFolder(path)
  }
  const workspaceList = sessionNavigation?.workspaceList
  const subscribeWorkspaces = useCallback((listener: () => void) => workspaceList?.subscribe(listener) ?? (() => {}), [workspaceList])
  const workspaceSnapshot = useCallback(() => workspaceList?.getSnapshot(), [workspaceList])
  const workspaces = useSyncExternalStore(subscribeWorkspaces, workspaceSnapshot)
  // A folder Session can have a working directory below its native workspace root.
  const workspace = workspaces?.items.find(item => item.sessionIds?.includes(sessionId))
  const workspaceId = props.workspaceId ?? workspace?.workspaceId ?? project?.workspaceId ?? (cwd === undefined ? undefined : resolveWorkspaceId(cwd))
  const workspaceRoot = props.workspaceRoot ?? workspace?.path ?? project?.path ?? cwd
  const menuWorkspaceFolder = rowMenu !== null && !rowMenu.isFile && workspaceId !== undefined && workspaceRoot !== undefined
    && (samePath(workspaceRoot, rowMenu.path) || isPathInside(workspaceRoot, rowMenu.path)) ? workspaceId : undefined
  const { projectDirectoryAction, registerProject } = props
  useEffect(() => {
    if (!rowMenu || !menuWorkspaceFolder || !projectDirectoryAction) return
    let active = true
    void projectDirectoryAction(menuWorkspaceFolder, rowMenu.path).then(action => {
      if (active && action) setProjectMenu({ target: rowMenu, action })
    }, () => {})
    return () => { active = false }
  }, [menuWorkspaceFolder, projectDirectoryAction, rowMenu])
  const projectMenuAction = projectMenu?.target === rowMenu ? projectMenu?.action : undefined
  /** The in-page folder picker is replacing the tree body (添加目录). */
  const [picking, setPicking] = useState(false)
  /** A failed 添加目录, shown like a failed fetch. */
  const [pickError, setPickError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (cwd === undefined || cwd === '') {
      setProject(null)
      return
    }
    try {
      setProject(await api.project(cwd))
      setError(null)
    } catch (reason) {
      setProject(undefined)
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }, [api, cwd])

  useEffect(() => { void refresh() }, [refresh, reloadKey])

  /**
   * Add the picked directory to this Session's workspace.
   *
   * The record's own id is used when there is one; on a first-time add there is
   * no record yet, so the id comes from the client workspace registry — the same
   * resolution the host performs for `/adddir`. The tree is then re-read rather
   * than patched locally, because the server canonicalizes the path it stores
   * (the picker may have walked through a symlink) and the row must show that.
   */
  const addPickedDirectory = useCallback(async (picked: string) => {
    setPicking(false)
    setPickError(null)
    const workspaceId = project?.workspaceId ?? (cwd === undefined ? undefined : resolveWorkspaceId(cwd))
    if (workspaceId === undefined) {
      setPickError('找不到这个会话所属的工作区，无法添加目录')
      return
    }
    try {
      await api.setDirs(workspaceId, [...(project?.dirs ?? []), picked])
      setReloadKey(key => key + 1)
    } catch (reason) {
      setPickError(reason instanceof Error ? reason.message : String(reason))
    }
  }, [api, cwd, project, resolveWorkspaceId])
  // Clear a pending refresh-blink timer on unmount.
  useEffect(() => () => { window.clearTimeout(refreshTimer.current) }, [])

  // Re-assert the pane stylesheet whenever this pane is opened. The product's
  // client module kernel deletes plugin style tags together with the module it
  // attributed them to, and a mounted pane must never be left unstyled by it
  // (idempotent: one DOM query when the tag is already there).
  useEffect(() => { injectStyles() }, [])

  // --- Files-style toolbar state: search + upload ---
  const [query, setQuery] = useState('')
  const [showHidden, setShowHidden] = useState(false)
  const hideHidden = mainArea === true && !showHidden
  const [searchResults, setSearchResults] = useState<ProjectSearchResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [uploadStatus, setUploadStatus] = useState<{ text: string; failed: boolean } | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)
  const searchTimer = useRef<number | undefined>(undefined)
  /** The directory the next file/folder picker upload targets (main root by
   *  default; the folder context menu's "上传到此处" sets it to that folder). */
  const uploadTargetDir = useRef<string | null>(null)

  // Debounced project file-name search while the query is non-empty.
  const needle = query.trim()
  useEffect(() => {
    if (cwd === undefined || cwd === '') return
    if (needle === '') { setSearchResults(null); setSearching(false); return }
    let active = true
    setSearching(true)
    window.clearTimeout(searchTimer.current)
    searchTimer.current = window.setTimeout(() => {
      void api.searchProject(cwd, needle, hideHidden).then(
        (results) => {
          if (!active) return
          setSearchResults(hideHidden ? results.filter(result =>
            relativePath(cwd, result.path).split(/[/\\]/).every(part => part === '..' || !part.startsWith('.'))) : results)
          setSearching(false)
        },
        (reason) => {
          if (!active) return
          setSearchResults([])
          setSearching(false)
          setUploadStatus({ text: reason instanceof Error ? reason.message : String(reason), failed: true })
        },
      )
    }, 250)
    return () => { active = false; window.clearTimeout(searchTimer.current) }
  }, [api, cwd, needle, hideHidden])

  /** Encode one File into the base64 upload shape, walking into subfolders for a
   *  directory selection (browser fills `webkitRelativePath`). */
  const readFileUpload = (file: File): Promise<UploadFile> => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => { reject(reader.error ?? new Error('read failed')) }
    reader.onload = () => {
      const base64 = typeof reader.result === 'string' ? reader.result.split(',')[1] ?? '' : ''
      // webkitRelativePath is posix; plain files upload into the dir root.
      const rel = file.webkitRelativePath && file.webkitRelativePath !== ''
        ? file.webkitRelativePath
        : file.name
      resolve({ path: rel, contentBase64: base64 })
    }
    reader.readAsDataURL(file)
  })

  /** Upload picked files into `dir` (an absolute directory within the project). */
  const startUpload = async (files: FileList | null, dir: string | null): Promise<void> => {
    if (files === null || files.length === 0 || dir === null || cwd === undefined) return
    setUploading(true)
    setUploadStatus(null)
    try {
      const uploads = await Promise.all(Array.from(files).map(readFileUpload))
      const count = await api.upload(cwd, dir, uploads)
      setUploadStatus({ text: `已上传 ${count} 个文件`, failed: false })
      setReloadKey(key => key + 1)
      setQuery('')
    } catch (reason) {
      setUploadStatus({ text: reason instanceof Error ? reason.message : String(reason), failed: true })
    } finally {
      setUploading(false)
      uploadTargetDir.current = null
    }
  }

  /** Open the file picker and upload the chosen files into `dir`. */
  const openUploadPicker = (dir: string): void => {
    uploadTargetDir.current = dir
    fileInputRef.current?.click()
  }

  /** Open the DIRECTORY picker and upload a whole folder into `dir`
   *  (`webkitdirectory` fills `webkitRelativePath`, so the tree is recreated). */
  const openUploadFolderPicker = (dir: string): void => {
    uploadTargetDir.current = dir
    folderInputRef.current?.click()
  }

  /** Download a file through the host route (raw bytes, binary-safe). */
  const downloadFile = (path: string): void => {
    if (cwd === undefined) return
    const anchor = document.createElement('a')
    anchor.href = api.downloadUrl(cwd, path)
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  }

  /** Refresh the tree with a visible blink: spin the refresh icon and flash the
   *  tree body briefly, while reloading every open level (reloadKey bump). */
  const doRefresh = (): void => {
    window.clearTimeout(refreshTimer.current)
    setRefreshing(true)
    setReloadKey(key => key + 1)
    refreshTimer.current = window.setTimeout(() => { setRefreshing(false) }, 500)
  }

  /** Hand a row's path to the OS: a file opens in its default application,
   *  一个目录在系统文件管理器里打开（同一条宿主路由，按路径类型分流）。 */
  const openWithSystem = useCallback((path: string, action: 'file' | 'reveal' | 'directory') => {
    if (cwd === undefined) return
    setUploadStatus(null)
    void api.openPath(path, cwd, action).catch(reason => {
      setUploadStatus({ failed: true, text: reason instanceof Error ? reason.message : String(reason) })
    })
  }, [api, cwd])

  /** Copy `text`; on success flip the row's copied label for a moment. */
  const copyPath = useCallback((text: string, path: string): void => {
    void writeClipboard(text).then((ok) => {
      if (!ok) return
      setCopiedPath(path)
      window.setTimeout(() => {
        setCopiedPath(current => current === path ? null : current)
      }, COPIED_MS)
    })
  }, [])

  const reference = useCallback((path: string, isDirectory = false) => {
    insertFileReference(ctx, scope, path, { isDirectory })
  }, [ctx, scope])

  /** The row's trailing feedback: a transient "已复制" label right after a copy
   *  (the old hover-revealed `@` button is removed — referencing now lives in the
   *  row's right-click menu, see {@link reference}). */
  const rowAction = (path: string): ReactNode => {
    if (copiedPath !== path) return null
    return <span className="dsh-wp-row-copied">已复制</span>
  }

  const openRowMenu = (event: MouseEvent, path: string, isFile: boolean): void => {
    event.preventDefault()
    event.stopPropagation()
    setRowMenu({ path, isFile, x: event.clientX, y: event.clientY })
  }

  const rowMore = mainArea ? (path: string, isFile: boolean) => {
    const label = `${basename(path)}的文件操作`
    const expanded = rowMenu?.path === path && rowMenu.trigger !== undefined
    return <button type="button" className="dsh-wp-tab-icon-btn dsh-wp-file-more" aria-label={label} title={label}
      aria-haspopup="menu" aria-expanded={expanded} onClick={event => {
        const trigger = event.currentTarget
        const rect = trigger.getBoundingClientRect()
        setRowMenu(expanded ? null : { path, isFile, x: rect.right, y: rect.bottom, trigger })
      }}><IconEllipsisOutlineRegular size={16} /></button>
  } : undefined

  // The Files-style toolbar (replaces the old "项目文件夹" title header).
  const toolbar = (
    <div className="dsh-wp-files-toolbar">
      <div className="dsh-wp-files-search">
        <IconSearchOutlineRegular size={16} />
        <input
          className="dsh-wp-files-search-input"
          value={query}
          placeholder="搜索文件名…"
          aria-label="搜索项目文件"
          spellCheck={false}
          onChange={(event) => { setQuery(event.target.value) }}
        />
        {searching && <span role="status" className="dsh-wp-files-search-spin">搜索中…</span>}
      </div>
      {/* 工具栏只留面板级操作（2.0 §3.3：行级操作走行右键菜单，不塞进行内也不铺满工具栏）：
          刷新 + 添加附加目录。上传是本树某个目录上的操作，改在目录行的右键菜单里。 */}
      <div className="dsh-wp-files-tools">
        {mainArea && <button type="button" className="dsh-wp-work-quiet" aria-pressed={showHidden}
          onClick={() => { setSearchResults(null); setRowMenu(null); setShowHidden(value => !value) }}>显示隐藏文件</button>}
        {/* 刷新进行中必须有文字反馈（设计体系 2.0 §26.4）：按钮自带的 title/名称即时切换。 */}
        <button
          type="button"
          className={`dsh-wp-tab-icon-btn${refreshing ? ' dsh-wp-refresh-spinning' : ''}`}
          title={refreshing ? '正在刷新…' : '刷新'}
          aria-label={refreshing ? '正在刷新…' : '刷新'}
          aria-busy={refreshing}
          disabled={uploading}
          onClick={doRefresh}
        >
          <IconRefreshOutlineRegular size={16} />
        </button>
        {!mainArea && <button
          type="button"
          className="dsh-wp-tab-icon-btn"
          title="添加附加目录"
          aria-label="添加附加目录"
          data-dsh-workplace-add-dir
          disabled={uploading || picking || cwd === undefined || cwd === ''}
          onClick={() => { setPickError(null); setPicking(true) }}
        >
          <IconPlusOutlineRegular size={16} />
        </button>}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          void startUpload(e.target.files, uploadTargetDir.current)
          e.target.value = ''
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...{ webkitdirectory: '' } as object}
        style={{ display: 'none' }}
        onChange={(e) => {
          void startUpload(e.target.files, uploadTargetDir.current)
          e.target.value = ''
        }}
      />
    </div>
  )

  let body: ReactNode
  if (sessionFolder !== null && workspaceId !== undefined && sessionNavigation !== undefined) {
    body = <FolderSessions
      key={JSON.stringify([workspaceId, sessionFolder])}
      api={api}
      workspaceId={workspaceId}
      path={sessionFolder}
      isWorkspaceRoot={workspaceRoot !== undefined && samePath(workspaceRoot, sessionFolder)}
      currentSessionId={sessionId}
      navigation={sessionNavigation}
      onBack={() => { selectSessionFolder(null) }}
    />
  } else if (picking) {
    body = (
      <FolderPicker
        api={api}
        initialPath={project?.path ?? cwd ?? ''}
        onPick={(picked) => { void addPickedDirectory(picked) }}
        onCancel={() => { setPicking(false) }}
      />
    )
  } else if (error !== null) {
    body = <div className="dsh-wp-tab-note dsh-wp-tab-error">{error}</div>
  } else if (project === undefined) {
    body = <div className="dsh-wp-tab-note">加载中…</div>
  } else if (needle !== '') {
    // Search mode: a flat results list replaces the tree.
    const results = searchResults
    body = (
      <div className="dsh-wp-files-search-results">
        {results === null || searching
          ? <div className="dsh-wp-tab-note">搜索中…</div>
          : results.length === 0
            ? <div className="dsh-wp-tab-note">无匹配文件</div>
            : results.map(result => {
              const isDirectory = mainArea && result.isDir === true
              const row = <button key={result.path} type="button" className="dsh-wp-files-search-row"
                title={result.path} aria-pressed={selectedPath === result.path}
                onContextMenu={mainArea ? event => openRowMenu(event, result.path, !isDirectory) : undefined}
                onClick={() => isDirectory ? openWithSystem(result.path, 'directory') : openFile(result.path)}>
                <span className="dsh-wp-leading">{isDirectory ? <ProjectFolderIcon /> : <FileTypeIcon path={result.path} size={16} />}</span>
                <span className="dsh-wp-files-search-name">
                  <span className="dsh-wp-files-search-title">{basename(result.path)}</span>
                  <span className="dsh-wp-files-search-path">{relativePath(cwd ?? '', result.path)}</span>
                </span>
                {mainArea && <FileMetadata entry={result} />}
              </button>
              return rowMore ? <div key={result.path} className="dsh-wp-file-line">{row}{rowMore(result.path, !isDirectory)}</div>
                : row
            })}
      </div>
    )
  } else {
    // With no shared config, fall back to the session's own working directory
    // as a single root — the tree always has something to show.
    const roots: RootRow[] = project === null
      ? (cwd === undefined || cwd === '' ? [] : [{ path: cwd, kind: 'main' as const }])
      : [
        { path: project.path, kind: 'main' },
        ...project.dirs.map(path => ({ path, kind: 'shared' as const })),
        ...project.missingDirs.map(path => ({ path, kind: 'missing' as const })),
      ]
    body = (
      <div className={`dsh-wp-tab-tree${refreshing ? ' dsh-wp-tree-flash' : ''}`}>
        {roots.length === 0 ? (
          <div className="dsh-wp-tab-note">等待工作区…</div>
        ) : roots.map(root => {
          if (root.kind === 'missing') {
            return <MissingRow key={root.path} path={root.path} />
          }
          const name = root.kind === 'main' && project !== null ? `${basename(root.path)} (主)` : basename(root.path)
          return (
            <DirNode
              key={root.path}
              api={api}
              sessionId={sessionId}
              cwd={cwd!}
              path={root.path}
              name={name}
              depth={0}
              defaultOpen={mainArea === true}
              refreshTick={reloadKey}
              onOpenFile={openFile}
              selectedPath={selectedPath}
              rowAction={rowAction}
              rowMore={rowMore}
              hideHidden={hideHidden}
              openRowMenu={openRowMenu}
            />
          )
        })}
      </div>
    )
  }

  return (
    <div className={`dsh-wp-tab${mainArea ? " dsh-wp-main-files" : ""}`} data-dsh-workplace-tab>
      {sessionFolder === null && toolbar}
      {pickError !== null && (
        <div role="alert" className="dsh-wp-files-status dsh-wp-files-status-fail" title={pickError}>目录添加失败：
          {pickError}
        </div>
      )}
      {uploadStatus !== null && (
        <div role={uploadStatus.failed ? 'alert' : 'status'} className={uploadStatus.failed ? 'dsh-wp-files-status dsh-wp-files-status-fail' : 'dsh-wp-files-status'} title={uploadStatus.text}>
          {uploadStatus.text}
        </div>
      )}
      {body}
      {/* One shared context menu, positioned at the right-click cursor (portal
          so the tree's overflow clip cannot crop it). */}
      <Menu
        open={rowMenu !== null}
        onClose={() => { rowMenu?.trigger?.focus(); setRowMenu(null) }}
        items={[
          // 行级操作一律在这里（2.0 §3.3 行内规则）：文件交给默认程序，目录交给
          // 文件管理器 / 接收上传。
          ...(menuWorkspaceFolder !== undefined && sessionNavigation !== undefined
            ? [{ id: 'folder-sessions', label: '文件夹会话', icon: <IconLinkOutlineRegular size={14} /> }]
            : []),
          ...(menuWorkspaceFolder !== undefined && openOverview !== undefined && (!projectDirectoryAction || projectMenuAction === 'open')
            ? [{ id: 'project-overview', label: '在总览中查看', icon: <IconWorkspaceTreeOutlineRegular size={14} /> }]
            : []),
          ...(projectMenuAction === 'register' && registerProject
            ? [{ id: 'register-project', label: '设为项目', icon: <IconWorkspaceTreeOutlineRegular size={14} /> }]
            : []),
          ...(mainArea && rowMenu?.isFile ? [{ id: 'preview', label: '预览', icon: <IconRightUpOutlineRegular size={14} /> }] : []),
          ...(rowMenu !== null && rowMenu.isFile
            ? [{ id: 'open-file', label: '用默认程序打开', icon: <IconRightUpOutlineRegular size={14} /> },
              { id: 'reveal-file', label: '在访达中显示', icon: <IconFolderOpenOutlineRegular size={14} /> }]
            : []),
          ...(rowMenu !== null && !rowMenu.isFile
            ? [{ id: 'open-dir', label: '在访达中打开', icon: <IconFolderOpenOutlineRegular size={14} /> }]
            : []),
          ...(rowMenu !== null && !rowMenu.isFile
            ? [
              { id: 'upload-files-here', label: '上传文件到此处', icon: <UploadArrowIcon size={14} /> },
              { id: 'upload-folder-here', label: '上传文件夹到此处', icon: <IconFolderOpenRegular size={14} /> },
            ]
            : []),
          // Reference the row's file/dir into the conversation (the right-click
          // replacement for the old hover-@ button).
          ...(rowMenu !== null && rowMenu.isFile
            ? [{ id: 'download', label: '下载', icon: <IconDownloadOutlineRegular size={14} /> }]
            : []),
          ...(!mainArea ? [{ id: 'reference', label: '引用到对话', icon: <AtGlyph size={14} /> }] : []),
          { id: 'relative', label: '复制相对路径', icon: <IconCopyOutlineRegular size={14} /> },
          { id: 'absolute', label: '复制绝对路径', icon: <IconCopyOutlineRegular size={14} /> },
        ]}
        onSelect={(id) => {
          const target = rowMenu
          if (target === null) return
          setRowMenu(null)
          target.trigger?.focus()
          if (id === 'preview') { openFile(target.path); return }
          if (id === 'folder-sessions') { selectSessionFolder(target.path); return }
          if (id === 'project-overview') {
            if (menuWorkspaceFolder !== undefined) openOverview?.(menuWorkspaceFolder, target.path)
            return
          }
          if (id === 'register-project' && menuWorkspaceFolder && registerProject) {
            void registerProject(menuWorkspaceFolder, target.path).catch(reason =>
              setUploadStatus({ failed: true, text: reason instanceof Error ? reason.message : String(reason) }))
            return
          }
          if (id === 'open-file' || id === 'open-dir' || id === 'reveal-file') {
            openWithSystem(target.path, id === 'open-file' ? 'file' : id === 'open-dir' ? 'directory' : 'reveal')
            return
          }
          if (id === 'reference') { reference(target.path, !target.isFile); return }
          if (id === 'download') { downloadFile(target.path); return }
          if (id === 'upload-files-here') { openUploadPicker(target.path); return }
          if (id === 'upload-folder-here') { openUploadFolderPicker(target.path); return }
          copyPath(
            id === 'relative' ? relativePath(cwd ?? '', target.path) : target.path,
            target.path,
          )
        }}
        portal
        align="end"
        {...(rowMenu === null ? {} : { anchorPoint: { x: rowMenu.x, y: rowMenu.y } })}
        anchor={<span />}
      />
    </div>
  )
}

/** A stale (missing) root row: flagged, never expandable. */
function MissingRow(props: { path: string }): ReactNode {
  const { path } = props
  return (
    <div className="dsh-wp-tree-row dsh-wp-tree-missing" data-is-missing>
      <span className="dsh-wp-tree-icon"><IconWarningOutlineRegular /></span>
      <span className="dsh-wp-tree-name">{basename(path)} （目录不存在）</span>
    </div>
  )
}

/**
 * Which directories the tree has open, bucketed by Session.
 *
 * The product UNMOUNTS a tab's body while its tab is not the active one, so a
 * component-held expansion state dies every time the user looks at another tab
 * and comes back — a file tree that forgets where you were. The set therefore
 * lives outside the component, keyed by the Session it belongs to (two Sessions
 * can show the same directory). It is page-lifetime state, like the product's
 * own tab records, and bounded by the directories the user actually opened.
 *
 * Only EXPANSIONS are recorded: every row starts collapsed, and a level that is
 * open when the body unmounts re-fetches on the way back, so the tree can never
 * show a listing older than the remount.
 */
const openDirs = new Map<string, Set<string>>()
/** 按会话记住最近打开的文件，返回树时保留 Selected 状态。 */
const selectedFiles = new Map<string, string>()
const sessionFolders = new Map<string, string>()

/** Whether this Session has this directory open. */
function isDirOpen(sessionId: string, path: string): boolean {
  return openDirs.get(sessionId)?.has(path) === true
}

/** Record that this Session has this directory open (or no longer open). */
function rememberDirOpen(sessionId: string, path: string, open: boolean): void {
  let set = openDirs.get(sessionId)
  if (set === undefined) {
    if (!open) return
    set = new Set()
    openDirs.set(sessionId, set)
  }
  if (open) set.add(path)
  else set.delete(path)
}

/** A directory row: expands on click to load its children lazily. */
function DirNode(props: {
  api: SpacesApi
  sessionId: string
  cwd: string
  path: string
  name: string
  depth: number
  defaultOpen: boolean
  hideHidden?: boolean
  entry?: ProjectEntry
  refreshTick: number
  selectedPath: string | null
  onOpenFile: (path: string) => void
  rowAction: (path: string) => ReactNode
  rowMore?: (path: string, isFile: boolean) => ReactNode
  openRowMenu: (event: MouseEvent, path: string, isFile: boolean) => void
}): ReactNode {
  const {
    api, sessionId, cwd, path, name, depth, defaultOpen, refreshTick, selectedPath, onOpenFile,
    rowAction, rowMore, openRowMenu, hideHidden, entry,
  } = props
  // Seeded from the Session's remembered set, so coming back to this tab shows
  // the tree the user left rather than a collapsed root.
  const [expanded, setExpanded] = useState(() => defaultOpen || isDirOpen(sessionId, path))
  const [listing, setListing] = useState<ProjectListing | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  // The refreshTick whose data is currently (or last) fetched for this level.
  // Guarded so a loaded level is not refetched on every render or re-expand, but
  // a `refreshTick` bump (the toolbar refresh) reloads every open level so the
  // visible tree reflects on-disk changes.
  const lastFetchedTick = useRef<number | null>(null)

  useEffect(() => {
    if (!expanded) return
    if (lastFetchedTick.current === refreshTick) return
    lastFetchedTick.current = refreshTick
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    void api.listDir(cwd, path).then((result) => {
      if (cancelled) return
      setListing(result)
      setLoading(false)
    }).catch((reason) => {
      if (cancelled) return
      setLoadError(reason instanceof Error ? reason.message : String(reason))
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [expanded, refreshTick, api, cwd, path])

  const row = <div
        role="button"
        tabIndex={0}
        className="dsh-wp-tree-row dsh-wp-tree-dir"
        data-is-dir
        aria-expanded={expanded}
        // 缩进只加在 Leading Rail 上（行自身 -8/+8 的 Surface Bleed 已把
        // 文字放回 Content Rail），每层 16px；六层后名称仍可通过 title 查看。
        style={{ paddingLeft: Math.min(depth, 6) * 16 + 8 }}
        onClick={() => {
          setExpanded((prev) => {
            rememberDirOpen(sessionId, path, !prev)
            return !prev
          })
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            setExpanded(prev => { rememberDirOpen(sessionId, path, !prev); return !prev })
          }
        }}
        onContextMenu={(event) => { openRowMenu(event, path, false) }}
      >
        <span className="dsh-wp-tree-icon"><ProjectFolderIcon expanded={expanded} /></span>
        <span className="dsh-wp-tree-name">{name}</span>
        {rowMore && entry && <FileMetadata entry={entry} />}
        {rowAction(path)}
      </div>
  return (
    <div>
      {rowMore ? <div className="dsh-wp-file-line">{row}{rowMore(path, false)}</div> : row}
      {expanded && (
        <div>
          {loading && <div className="dsh-wp-tree-note" style={{ paddingLeft: Math.min(depth + 1, 6) * 16 }}>加载中…</div>}
          {loadError !== null && <div className="dsh-wp-tree-note dsh-wp-tab-error" style={{ paddingLeft: Math.min(depth + 1, 6) * 16 }}>{loadError}</div>}
          {listing !== null && listing.entries.filter(entry => !hideHidden || (!entry.hidden && !entry.name.startsWith('.'))).map(entry =>
            entry.isDir
              ? (
                <DirNode
                  key={entry.path}
                  api={api}
                  sessionId={sessionId}
                  cwd={cwd}
                  path={entry.path}
                  name={entry.name}
                  depth={depth + 1}
                  defaultOpen={false}
                  hideHidden={hideHidden}
                  entry={entry}
                  refreshTick={refreshTick}
                  selectedPath={selectedPath}
                  onOpenFile={onOpenFile}
                  rowAction={rowAction}
                  rowMore={rowMore}
                  openRowMenu={openRowMenu}
                />
              )
              : (
                <FileRow
                  key={entry.path}
                  entry={entry}
                  depth={depth + 1}
                  selectedPath={selectedPath}
                  onOpenFile={onOpenFile}
                  rowAction={rowAction}
                  rowMore={rowMore}
                  openRowMenu={openRowMenu}
                />
              ),
          )}
        </div>
      )}
    </div>
  )
}

/** An upload arrow-into-tray glyph (mirrors dsh-better-sidebar's IconUploadOutline16,
 *  which the shared primitives do not provide). Used for the 上传文件 action and
 *  the folder context menu's 上传到此处. */
function UploadArrowIcon({ size = 16, className }: { size?: number; className?: string }): ReactNode {
  return (
    <svg width={size} height={size} className={className} viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M8 10V2.75M4.75 5.5 8 2.25 11.25 5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.75 10.5v2.25A1.25 1.25 0 0 0 4 14h8a1.25 1.25 0 0 0 1.25-1.25V10.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/** An `@`-at glyph for the 引用到对话 menu row. */
function AtGlyph({ size = 14 }: { size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        d="M8 2a6 6 0 1 0 0 12v-1.5A4.5 4.5 0 0 1 8 3.5 4.5 4.5 0 0 1 12.5 8v1.75a1.75 1.75 0 0 0 3.5 0V8A8 8 0 0 0 8 0a8 8 0 0 0 0 16v-2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  )
}

/** A compact document/file glyph (mirrors better-sidebar's VscFile). The dsh
 *  code icon (`IconCodeOutline16`, now `IconCodeOutlineRegular`) is a `#`-shaped
 *  hashtag, so file rows used it directly would each show a `#`; a proper file
 *  icon is drawn inline here. */
/** A file row: opens its preview in a separate tab on click. */
function FileRow(props: {
  entry: ProjectEntry
  depth: number
  selectedPath: string | null
  onOpenFile: (path: string) => void
  rowAction: (path: string) => ReactNode
  rowMore?: (path: string, isFile: boolean) => ReactNode
  openRowMenu: (event: MouseEvent, path: string, isFile: boolean) => void
}): ReactNode {
  const { entry, depth, selectedPath, onOpenFile, rowAction, rowMore, openRowMenu } = props
  const row = <div
      role="button"
      tabIndex={0}
      className="dsh-wp-tree-row dsh-wp-tree-file"
      data-is-file
      aria-pressed={selectedPath === entry.path}
      // 与同层目录行同一公式：同级文件的名称必须与目录名共线。
      style={{ paddingLeft: Math.min(depth, 6) * 16 + 8 }}
      title={entry.broken ? `${entry.path}（符号链接已失效）` : entry.path}
      onClick={() => { onOpenFile(entry.path) }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpenFile(entry.path)
        }
      }}
      onContextMenu={(event) => { openRowMenu(event, entry.path, true) }}
    >
      <span className="dsh-wp-tree-icon">
        <FileTypeIcon kind={classifyFileType(entry.name)} size={16} />
      </span>
      <span className="dsh-wp-tree-name">{entry.name}</span>
      {/* 符号链接标记同为 16px：设计体系 2.0 §3.3「Nav Row 内只放 16px 图标，不放独立按钮」。 */}
      {entry.isSymlink && <IconLinkOutlineRegular size={16} className="dsh-wp-tree-symlink" />}
      {rowMore && <FileMetadata entry={entry} />}
      {rowAction(entry.path)}
    </div>
  return rowMore ? <div className="dsh-wp-file-line">{row}{rowMore(entry.path, true)}</div> : row
}

function formatFileTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return activityTime(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function FileMetadata({ entry }: { entry: Pick<ProjectEntry, 'size' | 'modifiedAt'> }) {
  if (entry.size === undefined && !entry.modifiedAt) return null
  return <span className="dsh-wp-file-meta">
    {entry.size !== undefined && <span className="dsh-wp-file-size">{fileSizeText(entry.size)}</span>}
    {entry.modifiedAt && <time dateTime={entry.modifiedAt} title={entry.modifiedAt}>{formatFileTime(entry.modifiedAt)}</time>}
  </span>
}
