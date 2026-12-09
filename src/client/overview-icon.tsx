import type { ReactNode } from 'react'

/** 16px 单色线框方框 + 节点编排 W 图标，左栏「工作区总览」与工作区右键菜单共用。 */
export function OverviewIcon({ size = 16 }: { size?: number } = {}): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.75" y="2" width="12.5" height="12" rx="2.75" stroke="currentColor" strokeWidth="1.4" />
      <path d="M4.4 5.75 6.05 10.6 8 6.8 9.95 10.6 11.6 5.75" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="4.4" cy="5.75" r="0.85" fill="currentColor" />
      <circle cx="8" cy="6.65" r="0.85" fill="currentColor" />
      <circle cx="11.6" cy="5.75" r="0.85" fill="currentColor" />
    </svg>
  )
}

/** 16px 单色线框双列分屏图标，工作区右键菜单「双列会话」使用。 */
export function SplitViewIcon({ size = 16 }: { size?: number } = {}): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <rect x="2" y="2.25" width="12" height="11.5" rx="2.5" />
      <path d="M8 2.5v11" />
    </svg>
  )
}
