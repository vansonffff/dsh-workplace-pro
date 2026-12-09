import type { ReactNode } from 'react'

/** 16px 单色线框 Bento 总览图标，左栏「工作区总览」与工作区右键菜单共用。 */
export function OverviewIcon({ size = 16 }: { size?: number } = {}): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <rect x="2" y="2.25" width="12" height="11.5" rx="2.5" />
      <path d="M6.25 2.5v11" />
      <path d="M6.5 8h7.25" />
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
