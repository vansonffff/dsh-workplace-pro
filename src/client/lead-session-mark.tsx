import { createElement, useSyncExternalStore } from 'react'
import type { ProjectLeadMode } from '../project-board-types.ts'
import type { createProjectBoardApi } from './api.ts'
import type { ClientSlotsService } from './context.ts'

export const LEADS_CHANGED_EVENT = 'dsh-workplace-pro:leads-changed'

export function notifyProjectLeadsChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(LEADS_CHANGED_EVENT))
  }
}

type LeadMap = { [sessionId: string]: ProjectLeadMode }

function sameLeads(a: LeadMap, b: LeadMap): boolean {
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  return keysA.every(key => a[key] === b[key])
}

/**
 * Mounts a 14px Scheme-A lead-session mark in `sidebar.session.row.leading` (order 4):
 * - `/work` mode: neutral outline 4-point star
 * - `/lead` mode: brand-blue solid 4-point star
 */
export function mountLeadSessionMark(
  slots: ClientSlotsService,
  api: ReturnType<typeof createProjectBoardApi>,
): () => void {
  let snapshot: LeadMap = {}
  const listeners = new Set<() => void>()
  let inflight: Promise<void> | undefined
  let disposed = false

  const emit = () => {
    for (const listener of listeners) listener()
  }

  const refresh = () => {
    if (disposed || inflight || typeof api.leads !== 'function') return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    inflight = api.leads().then(next => {
      if (disposed || !next || typeof next !== 'object') return
      if (!sameLeads(snapshot, next)) {
        snapshot = next
        emit()
      }
    }).catch(() => {}).finally(() => { inflight = undefined })
  }

  const onChange = () => { refresh() }
  const onVisible = () => { if (document.visibilityState === 'visible') refresh() }

  if (typeof window !== 'undefined') {
    window.addEventListener(LEADS_CHANGED_EVENT, onChange)
    window.addEventListener('focus', onChange)
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisible)
  }
  const timer = typeof setInterval === 'function' ? setInterval(refresh, 4000) : undefined
  refresh()

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  const getSnapshot = () => snapshot

  function LeadSessionMark({ sessionId }: { sessionId?: string }) {
    const leads = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
    const mode = sessionId && Object.hasOwn(leads, sessionId) ? leads[sessionId] : undefined
    if (!mode) return null
    const isLeadMode = mode === 'lead'
    const label = isLeadMode ? '项目主会话（任务拆解模式 /lead）' : '项目主会话（一般工作模式 /work）'
    return createElement('svg', {
      width: 14,
      height: 14,
      viewBox: '0 0 24 24',
      role: 'img',
      'aria-label': label,
      'data-dsh-lead-mark': mode,
      style: { display: 'block', flex: '0 0 14px', color: isLeadMode ? 'var(--dsw-alias-state-business-primary, #4D6BFE)' : 'currentColor', opacity: isLeadMode ? 1 : 0.72 },
    },
      createElement('title', null, label),
      createElement('path', {
        d: 'M12 2.5 14.7 9.3 21.5 12 14.7 14.7 12 21.5 9.3 14.7 2.5 12 9.3 9.3Z',
        fill: isLeadMode ? 'currentColor' : 'none',
        stroke: 'currentColor',
        strokeWidth: isLeadMode ? 1.2 : 1.8,
        strokeLinejoin: 'round',
      }),
    )
  }

  const slotName = 'sidebar.session.row.leading'
  const anySlots = slots as ClientSlotsService & {
    inject?(name: string, mount: () => () => void): () => void
  }
  const register = () => (slots as any).register({ name: slotName, id: 'dsh-workplace-pro-lead-mark', order: 4 }, LeadSessionMark)
  const unregister = typeof anySlots.inject === 'function' ? anySlots.inject(slotName, register) : register()

  return () => {
    disposed = true
    if (timer !== undefined) clearInterval(timer)
    if (typeof window !== 'undefined') {
      window.removeEventListener(LEADS_CHANGED_EVENT, onChange)
      window.removeEventListener('focus', onChange)
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisible)
    }
    unregister?.()
  }
}
