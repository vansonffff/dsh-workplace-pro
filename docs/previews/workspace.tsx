// 合成数据预览：复用真实组件，全部写入只修改内存。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { WorkspaceDialog } from '../../src/client/workspace-dialog'
import { injectStyles } from '../../src/client/styles'
import { DICTS } from '../../src/client/profile/index.js'

injectStyles()
document.body.style.cssText = 'margin:0;font:14px/20px system-ui;background:#f5f6f7;color:#0f1115'
const workspace = { workspaceId: 'preview', title: '示例工作区', path: '/示例/工作区' }
let flags = { profile: true, multiProject: true, revision: 1 }
const policy = { profile: 'litigation', defaultPerspective: 'plaintiff', onboardingStatus: 'configured', skillOverrides: {}, subagents: [{ id: 'advisor', key: 'advisor', name: '专业顾问', description: '分析争点并核验材料来源。', enabled: true, provider: 'example', model: 'example-model', reasoningEffort: '' }] }
const profiles = [{ id: 'litigation', label: '诉讼', perspectives: [{ id: 'plaintiff', label: '原告代理人' }, { id: 'defendant', label: '被告代理人' }] }, { id: 'general', label: '通用', perspectives: [] }]
const snapshot = { ready: true, revision: 1, vocabulary: { profiles, perspectives: profiles.flatMap(p => p.perspectives), skillStates: ['enabled', 'disabled'] }, capabilities: { settings: true, workspace: true, skills: true, models: true, systemPrompt: true, subagents: true }, orphans: [], workspaces: [{ ...workspace, configured: true, policy, capabilities: {}, instructions: { global: { present: false }, project: { present: false } } }] }
const skillStates: Record<string, string> = {}
const remote = {
  features: async () => flags,
  setFeature: async ({ feature, enabled }: any) => { flags = { ...flags, [feature]: enabled, revision: flags.revision + 1 }; return { saved: true, features: flags } },
  snapshot: async () => snapshot,
  putSubagent: async ({ subagent }: any) => { policy.subagents = policy.subagents.map(row => row.id === subagent.id ? { ...row, ...subagent } : row); snapshot.revision += 1; return { saved: true, snapshot: { ...snapshot, workspaces: snapshot.workspaces.map(row => ({ ...row, policy: { ...policy } })) } } },
  setSkillState: async ({ skill, state }: any) => { skillStates[skill] = state; snapshot.revision += 1; return { saved: true, snapshot: { ...snapshot } } },
  skills: async () => ({ available: true, complete: true, missing: [], rows: Array.from({ length: 30 }, (_, i) => ({ name: `示例技能 ${i + 1}`, description: '核阅与分析', source: 'user-agents', managed: true, state: skillStates[`示例技能 ${i + 1}`] ?? (i % 3 ? 'enabled' : 'disabled'), modelInvocable: true, userInvocable: true })) }),
  models: async () => ({ available: true, providers: [] }),
  matter: async () => ({ available: true, discovered: false, matter: null, problem: null }),
  validateRoute: async () => ({ available: true, state: 'ok' }),
}
const locale = { bind: () => (key: string) => (DICTS as any).zh[key] || key, subscribe: () => () => {} }
createRoot(document.getElementById('root')!).render(<WorkspaceDialog workspace={workspace as any} api={{ getDirs: async () => ['/示例/共享材料', '/示例/成果'], setDirs: async () => {} } as any} workspaces={{ list: { getSnapshot: () => ({ items: [workspace] }), subscribe: () => () => {} } } as any} profile={{ getRemote: () => remote, locale }} onClose={() => {}} />)
