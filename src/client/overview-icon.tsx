import type { ReactNode } from 'react'

/** 16px 单色实心窄栏窗口 + 右下三点节点 W 图标，左栏「工作区总览」与工作区右键菜单共用。 */
export function OverviewIcon({ size = 16 }: { size?: number } = {}): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.75" width="13" height="12.5" rx="2.5" stroke="currentColor" strokeWidth="1.35" />
      <path d="M1.5 4.25A2.5 2.5 0 0 1 4 1.75h8a2.5 2.5 0 0 1 2.5 2.5H4v10a2.5 2.5 0 0 1-2.5-2.5Z" fill="currentColor" />
      <path d="M6.15 7.2 7.6 11.55 9.25 8.1 10.9 11.55 12.35 7.2" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="6.15" cy="7.2" r="0.72" fill="currentColor" />
      <circle cx="9.25" cy="8.0" r="0.72" fill="currentColor" />
      <circle cx="12.35" cy="7.2" r="0.72" fill="currentColor" />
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
