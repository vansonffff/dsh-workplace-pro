import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'

interface SessionController {
  create(input: { workspaceId: string }): Promise<{ sessionId: string }>
  resolveAgent(sessionId: string): Promise<{ agent: Agent } | { error: unknown }>
}

interface WorkingDirectory {
  set(agent: Agent, path: string): Promise<string>
}

/** Create through the native Workspace, then set the new Agent's effective directory. */
export function folderSessionCreator(ctx: Context): ((workspaceId: string, path: string) => Promise<string>) | undefined {
  const sessions = ctx.get('sessionController') as SessionController | undefined
  const workingDirectory = ctx.get('workingDirectory') as WorkingDirectory | undefined
  if (typeof sessions?.create !== 'function' || typeof sessions.resolveAgent !== 'function'
    || typeof workingDirectory?.set !== 'function') return undefined

  return async (workspaceId, path) => {
    const { sessionId } = await sessions.create({ workspaceId })
    try {
      const resolved = await sessions.resolveAgent(sessionId)
      if ('error' in resolved) throw new Error('宿主无法打开会话')
      await workingDirectory.set(resolved.agent, path)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      throw new Error(`原生会话 ${sessionId} 已创建，但工作目录设置失败：${reason}`)
    }
    return sessionId
  }
}
