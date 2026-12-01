/** 项目文件接口的真实路径围栏；未创建的文件按最近现存祖先解析。 */
import { lstat, realpath, stat } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { isPathUnder } from './containment.ts'
import { WORKSPACE_ROOT_FOLDER } from './project-board-types.ts'

/** 解析真实目标；拒绝相对路径、悬空链接和无法遍历的祖先。 */
export async function canonicalProjectTarget(path: string): Promise<string | undefined> {
  if (!isAbsolute(path)) return undefined
  let ancestor = resolve(path)
  const suffix: string[] = []
  for (;;) {
    try {
      // lstat 区分“尚未创建”和“悬空符号链接”，后者不能被视为可新建文件。
      await lstat(ancestor)
      const canonical = await realpath(ancestor)
      if (suffix.length > 0 && !(await stat(canonical)).isDirectory()) return undefined
      return join(canonical, ...suffix)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return undefined
      // lstat 成功而 realpath 失败意味着悬空链接，禁止向上回退。
      try { await lstat(ancestor); return undefined } catch (missing) {
        if ((missing as NodeJS.ErrnoException).code !== 'ENOENT') return undefined
      }
      const parent = dirname(ancestor)
      if (parent === ancestor) return undefined
      suffix.unshift(basename(ancestor))
      ancestor = parent
    }
  }
}

/** 返回允许根内的规范目标；调用方应操作返回值，不能再使用未检查的原路径。 */
export async function fencedProjectTarget(path: string, roots: readonly string[]): Promise<string | undefined> {
  const target = await canonicalProjectTarget(path)
  if (target === undefined) return undefined
  for (const root of roots) {
    const canonicalRoot = await realpath(root).catch(() => undefined)
    if (canonicalRoot !== undefined && await isPathUnder(target, canonicalRoot)) return target
  }
  return undefined
}

/** Resolve an existing directory and its binding key within the primary workspace. */
export async function resolveWorkspaceFolder(root: string, path: string): Promise<{ path: string; folder: string } | undefined> {
  const canonicalRoot = await realpath(root).catch(() => undefined)
  if (canonicalRoot === undefined) return undefined
  const target = await fencedProjectTarget(path, [canonicalRoot])
  if (target === undefined || !(await stat(target).catch(() => undefined))?.isDirectory()) return undefined
  const folder = relative(canonicalRoot, target)
  if (folder === '..' || folder.startsWith('..' + sep) || isAbsolute(folder)) return undefined
  return { path: target, folder: folder || WORKSPACE_ROOT_FOLDER }
}
