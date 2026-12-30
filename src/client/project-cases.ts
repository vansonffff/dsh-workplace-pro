import { useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import type { ProjectPage } from './project-workbench.tsx'

export interface HearingList {
  binding: string
  items: {id:string; title:string; done:boolean; due?:string}[]
  visit?(): void
  update(id:string, done:boolean): Promise<void>
}
export interface CaseDashboardData {
  binding: string
  pendingOpenCount: number
  pendingItems: { id: string; title: string; issueRef?: string; due?: string; done?: boolean }[]
  nextEvent?: { at: string; location?: string; title?: string } | null
  recentArtifacts: { id: string; title: string; kind?: string; at?: string; path?: string }[]
  togglePending?(id: string, done: boolean): Promise<void>
  openPending?(): void
  openArtifact?(path: string): void
  openIssues?(): void
  openSwitchCase?(): void
}
interface CaseProps {
  workspaceId?: string
  panel?: string
  projectId?: string
  sessionId?: string
  page?: ProjectPage
  onLinked?(linked: boolean, identity?: {binding?:string; name: string; role: string; stage: string}): void
  onDashboard?(data?: CaseDashboardData): void
  embeddedHeader?: boolean
  renderAssociation?(label:string, open:()=>void, disabled:boolean): ReactNode
  picker?: ComponentType<any>
  unlinkRequest?: number
  onHearing?(list?: HearingList): void
  navigate?(page: ProjectPage): void
  openFile?(path: string): void
  insert?(sessionId: string, prompt: string): boolean
  children?: ReactNode
}

/** 仅在工作台挂载成功后发布。组件和远程实现由 CaseBench 自己持有。 */
export function caseViews() {
  let current: ComponentType<CaseProps> | undefined
  const listeners = new Set<() => void>()
  const notify = () => { for (const listener of listeners) listener() }
  return {
    version: 1,
    attach(view: ComponentType<CaseProps>) {
      if (current) throw new Error('案件视图已挂载')
      current = view
      notify()
      return () => { if (current === view) { current = undefined; notify() } }
    },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    snapshot: () => current,
  }
}
const empty = caseViews()
export function useCaseView(store = empty) {
  return useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot)
}
