import { resolve } from 'node:path'
import { explicitlyRegisteredFolders, listFolderSessions, projectCase, projectFoldersWithRecords, registeredProjects, replaceProjectCase, workspaceProjectMode, type CaseLocator } from './dirs-config.ts'
import type { WorkspaceRegistryFace } from './dirs-store.ts'
import { resolveWorkspaceFolder } from './project-fence.ts'

interface Scope { workspaceId: string; projectId: string; sessionId?: string }
interface Project {
  path: string
  sessionId: string | undefined
  binding: ReturnType<typeof projectCase>
  moved: boolean
  replace(expected: string | null, target: CaseLocator | null): ReturnType<typeof projectCase>
}

/** 只向同宿主的 CaseBench 开放。按项目串行，排队后重新解析身份。 */
export function caseProjects(registry: WorkspaceRegistryFace) {
  const pending = new Map<string,Promise<unknown>>()
  return {
    version: 1,
    async run<T>({ workspaceId, projectId, sessionId }: Scope, action: (project: Project) => T | Promise<T>): Promise<T> {
      const task = (pending.get(projectId) ?? Promise.resolve()).catch(()=>{}).then(async () => {
        const workspace = registry.list().find(w=>w.id===workspaceId)
        const folder = registeredProjects(workspaceId).find(p=>p.id===projectId)?.folder
        const mode = workspaceProjectMode(workspaceId)
        const single = mode === 'single'
        if (!workspace || !folder || !(single ? folder === '.' : mode === 'multiple' && folder !== '.' &&
          [...explicitlyRegisteredFolders(workspaceId),...projectFoldersWithRecords(workspaceId)].includes(folder)))
          throw new Error('项目未登记或已归档')
        const dir = await resolveWorkspaceFolder(workspace.path,resolve(workspace.path,folder))
        if (!dir || dir.folder !== folder) throw new Error('项目目录已变化')
        const binding = projectCase(projectId)
        const member = sessionId && workspace.sessionIds?.includes(sessionId) && (single || listFolderSessions(workspaceId,folder).includes(sessionId))
        return action({
          path: dir.path, binding, moved: !!binding && binding.folder !== folder,
          sessionId: member ? sessionId : undefined,
          replace: (expected,target) => replaceProjectCase(workspaceId,projectId,folder,expected,target),
        })
      })
      pending.set(projectId,task)
      try { return await task } finally { if (pending.get(projectId)===task) pending.delete(projectId) }
    },
  }
}
