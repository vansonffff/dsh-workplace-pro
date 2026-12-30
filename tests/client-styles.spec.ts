/** 设计 Token、窄栏与样式所有权回归检查。 */
// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest'

import { injectStyles } from '../src/client/styles.ts'

const disposers: Array<() => void> = []

/** The injected stylesheet's text, injected once per test. */
function css(): string {
  disposers.push(injectStyles())
  const tag = document.querySelector('style[data-plugin-css="dsh-workplace-pro"]')
  expect(tag, 'the plugin injects exactly one style tag').not.toBeNull()
  // The tag must name its owner. The 0.2.0-rc.1 client module kernel claims
  // every UNTAGGED `<style>` at materialization and deletes
  // `style[data-plugin=<id>]` when that module is replaced/invalidated/pruned,
  // so a tag carrying only `data-plugin-css` (a label, not an owner) gets
  // adopted by an unrelated module and removed with it — the pane then renders
  // with raw UA controls (measured 2026-09-29).
  expect(
    tag?.getAttribute('data-plugin'),
    'data-plugin must carry this plugin id, not be claimable by another module',
  ).toBe('dsh-workplace-pro')
  return tag?.textContent ?? ''
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose()
})

describe('插件设置页隔离与规范口径', () => {
  it('设置页类名全部走 ps- 前缀，不复用「管理工作区」的行类名', () => {
    const text = css()
    expect(text).toContain('.dsh-wp-plugin-settings {')
    expect(text).toContain('.dsh-wp-ps-row {')
    expect(text).toContain('.dsh-wp-ps-card {')
    expect(text).not.toContain('.dsh-wp-plugin-settings .dsh-wp-settings-row')
    // 「管理工作区」的 Flex 行仍然是它自己的规则，但设置页不引用该类名。
    expect(text).toMatch(/\.dsh-wp-settings-row \{\s*display: flex;/)
  })

  it('按 4.0 §2.4.4 / §7.1 使用宿主焦点 Token、卡底、等宽数字、透明标签栏与防折行值容器', () => {
    const text = css()
    expect(text).toContain('--dsw-focus-ring-color')
    expect(text).not.toMatch(/\.dsh-wp-ps-action:focus-visible \{[^}]*2px solid currentColor/)
    expect(text).toContain('.dsh-wp-ps-card {')
    expect(text).toMatch(/\.dsh-wp-ps-card \{[^}]*--dsw-alias-bg-layer-1/)
    expect(text).toContain('--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2)')
    expect(text).toMatch(/\.dsh-wp-plugin-settings \{[^}]*font-variant-numeric:tabular-nums/)
    expect(text).toContain('.dsh-wp-ps-action {')
    expect(text).toMatch(/\.dsh-wp-ps-action \{[^}]*height:28px/)
    expect(text).toContain('min-height:48px')
    expect(text).toMatch(/\.dsh-wp-ps-tabs > button \{[^}]*background:transparent/)
    expect(text).toMatch(/\.dsh-wp-ps-group-head h3 \{[^}]*font-size:14px;line-height:22px;font-weight:500;color:var\(--dsw-alias-label-primary\)/)
    expect(text).toMatch(/\.dsh-wp-ps-row-value \{[^}]*display:block/)
  })

  it('自绘 34x20 开关已移除，开关统一走宿主组件', () => {
    const text = css()
    expect(text).not.toContain('.dsh-wp-switch {')
    expect(text).not.toContain('.dsh-wp-switch-thumb')
  })
})

describe('项目面板设计体系', () => {
  it('保留样式归属并使用宿主文字与独立交互语义', () => {
    const text = css()
    expect(text).toContain('--plugin-surface-subtle: light-dark(#f7f7f7, #252525)')
    expect(text).toContain('--plugin-interactive-selected: var(--dsw-alias-interactive-bg-active')
    expect(text).toContain('var(--dsw-alias-state-error-primary)')
    expect(text).not.toContain('#e06c6c')
    expect(text).not.toContain('#58bbe8')
  })

  it('为窄栏、滚动与键盘提供布局约束', () => {
    const text = css()
    // 搜索与四个 QuietAction **永远同行**：flex-basis 0 防止输入框内在宽度吃掉整行，
    // min-width 0 防止换行算法在窄栏把四个键推到第二行（291px 侧栏实测过一次）。
    // 已做负向对照：min-width 改回 140px 时本行立刻红。
    expect(text).toContain('.dsh-wp-files-search {\n  flex: 1 1 0;\n  min-width: 0;')
    expect(text).not.toContain('min-width: 140px')
    expect(text).toContain('@container (max-width: 300px)')
    expect(text).toContain('flex-wrap: wrap')
    expect(text).toContain('overflow-x: hidden')
    expect(text).toContain('max-width: 600px')
    expect(text).toContain('outline-offset: 3px')
    expect(text).toContain('prefers-reduced-motion: reduce')
  })

  /** 设计体系 2.0 的 Native Metrics：字号、控件高度、行高与 Rail。 */
  it('采用 2.0 的字号层级与控制尺寸', () => {
    const text = css()
    // Typography（2.0 §3.1 / §5.1）：14/22 正文，13/20 次级，12/18 元数据。
    expect(text).toContain('font-size: var(--dsh-content-font-size, 14px)')
    expect(text).toContain('line-height: 22px')
    expect(text).toContain('font-size: 13px')
    expect(text).toContain('font-size: 12px')
    // 普通对象标题降到 14/20/500，Section Title 14/22/500。
    expect(text).toContain('font-size: 14px;\n  line-height: 20px;\n  font-weight: 500;')
    expect(text).toContain('font-size: 14px;\n  line-height: 22px;\n  font-weight: 500;')
    // 不再出现 15/16px 的普通对象标题与 600 字重。
    expect(text).not.toContain('font-size: 15px')
    expect(text).not.toContain('font-weight: 600')
    // Standard Control 36px / Nav Row 30px（贴齐宿主 Files 面板）/ ObjectRow 48px。
    expect(text).toContain('--control-height: 36px')
    expect(text).toContain('--nav-row: 30px')
    expect(text).toContain('--object-row: 48px')
    expect(text).toContain('height: var(--control-height)')
    expect(text).toContain('min-height: var(--nav-row)')
  })

  /** 2.0 §4.4 / §4.6：Surface 只外扩 8px，文字落 Content Rail。 */
  it('Surface Bleed 只扩背景不动正文，并保留 Leading Rail', () => {
    const text = css()
    expect(text).toContain('--bleed: 8px')
    expect(text).toContain('--leading-size: 20px')
    expect(text).toContain('--leading-gap: 12px')
    expect(text).toContain('margin-inline: calc(-1 * var(--bleed))')
    // Nav Row（30px）的上下内边距 4px；两行内容的 ObjectRow 用 6px 落到 54px。
    expect(text).toContain('padding: var(--space-1) var(--bleed)')
    expect(text).toContain('padding: 6px var(--bleed)')
    // 树行与搜索结果行共用同一条 20px 前导列。
    expect(text).toContain(':is(.dsh-wp-tree-icon, .dsh-wp-leading)')
    // 限宽只收右边，左基线始终落在 Page Rail（2.0 §18）。
    expect(text).toContain('margin-left: 0')
    expect(text).toContain('margin-right: auto')
    const centered = '.dsh-wp-board .dsh-wp-board-inner { margin-inline: auto; }'
    expect(text).toContain(centered)
    expect(text.replace(centered, '')).not.toContain('margin-inline: auto')
  })

  /** 2.0 §26.2：Selected 只能用背景/字重/下划线表达，不得改 Padding 或坐标。 */
  it('Selected 只改状态视觉，不改布局', () => {
    const text = css()
    expect(text).toContain(
      '[aria-pressed="true"] {\n  background: var(--plugin-interactive-selected);\n  font-weight: 500;\n}',
    )
    // 选中态一旦出现 padding / margin / font-size 就是布局位移。
    const selected = text.slice(text.indexOf('[aria-pressed="true"]'))
    const block = selected.slice(0, selected.indexOf('}'))
    expect(block).not.toContain('padding')
    expect(block).not.toContain('margin')
    expect(block).not.toContain('font-size')
  })

  /** Phase 1A：双列面板头部保持 macOS 红绿灯净空，工具条/空态按计划规格。 */
  it('双列会话的头部、每栏工具条与空白新建态按规格落 token', () => {
    const text = css()
    /** One rule body by exact selector, whitespace-normalized for comparison. */
    const rule = (selector: string): string => {
      const start = text.indexOf(`${selector} {`)
      expect(start, `缺少 ${selector} 规则`).toBeGreaterThanOrEqual(0)
      const body = text.slice(start + selector.length, text.indexOf('}', start))
      return body.replace(/\s+/g, '')
    }
    // 头部：一级标题栏尺寸不动（红绿灯净空 + 60px 起 + L2 描边）。
    const header = rule('.dsh-wp-split-header')
    expect(header).toContain('min-height:60px')
    expect(header).toContain('var(--dsh-frame-leading-clearance,0px)')
    expect(header).toContain('var(--dsw-alias-border-l2)')
    expect(header).toContain('display:flex')
    expect(rule('.dsh-wp-split-header h2')).toContain('font-size:20px')
    // 每栏工具条：一横排，gap 6px。
    const toolbar = rule('.dsh-wp-split-toolbar')
    expect(toolbar).toContain('display:flex')
    expect(toolbar).toContain('gap:6px')
    // 会话下拉吃掉剩余宽度，控件高度统一 28px。
    const select = rule('.dsh-wp-split-select')
    expect(select).toContain('flex:1')
    expect(select).toContain('min-width:0')
    expect(select).toContain('height:28px')
    expect(select).toContain('font-size:13px')
    expect(select).toContain('border-radius:8px')
    const action = rule('.dsh-wp-split-action')
    expect(action).toContain('height:28px')
    expect(action).toContain('padding:08px')
    expect(action).toContain('border-radius:8px')
    expect(action).toContain('font-size:12px')
    const icon = rule('.dsh-wp-split-icon-btn')
    expect(icon).toContain('width:28px')
    expect(icon).toContain('height:28px')
    expect(icon).toContain('border-radius:8px')
    // 空白新建态：居中引导，不画卡片、不叠阴影。
    const empty = rule('.dsh-wp-split-empty')
    expect(empty).toContain('display:flex')
    expect(empty).toContain('text-align:center')
    expect(empty).not.toContain('box-shadow')
    expect(rule('.dsh-wp-split-empty-actions')).toContain('display:flex')
  })

  /** 2.0 §3.3 / §29：普通控件不得一律 44–60px。 */
  it('不再把 44px 当作通用控件高度', () => {
    const text = css()
    const boardTabs = '.dsh-wp-board .dsh-wp-work-tabs > button { min-height: 44px; font-size: 14px; }'
    expect(text).toContain(boardTabs)
    expect(text.replace(boardTabs, '')).not.toContain('min-height: 44px')
    // 注入宿主菜单的行必须与宿主 Menu.item 同高（34px / 6px 8px / 13px 20px）。
    expect(text).toContain('min-height: 34px')
    expect(text).toContain('padding: 6px 8px')
    // 仅 Primary Action 允许 40–44px。
    expect(text).toContain('min-height: 40px')
  })
})

describe('会话面板「新建与接续」分栏样式（方案 2A）', () => {
  it('采用 28px 分段 / 26px 模型项 / 96px 模型名上限与深色自适应 Token', () => {
    const text = css()
    const segment = text.slice(text.indexOf('.dsh-wp-sp-segment {'), text.indexOf('.dsh-wp-sp-seg-btn {'))
    expect(segment).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))')
    expect(segment).toContain('box-sizing: border-box')
    expect(segment).toContain('height: 28px')
    expect(segment).toContain('border-radius: 8px')
    expect(segment).toContain('background: var(--dsw-alias-interactive-bg-hover')
    expect(segment).not.toContain('--dsw-alias-bg-layer-2')
    expect(text).toMatch(/\.dsh-wp-sp-seg-btn \{[^}]*height: 24px[^}]*font-size: 12px[^}]*line-height: 18px/)
    expect(text).toMatch(/\.dsh-wp-sp-seg-btn\[aria-pressed="true"\] \{[^}]*background: var\(--dsw-alias-label-primary\)[^}]*var\(--dsw-alias-label-primary-foreground, #ffffff\)/)
    expect(text).toMatch(/\.dsh-wp-sp-group \{[^}]*font-size: 11px[^}]*line-height: 16px[^}]*padding: 6px 8px 2px/)
    expect(text).toMatch(/\.dsh-wp-sp-trailing \{[^}]*max-width: 96px/)
    expect(text).toMatch(/\.dsh-wp-sp-trailing-text \{[^}]*display: block[^}]*max-width: 96px[^}]*overflow: hidden[^}]*text-overflow: ellipsis[^}]*white-space: nowrap/)
    expect(text).toMatch(/\.dsh-wp-sp-quota \{[^}]*font-size: 11px[^}]*line-height: 15px[^}]*font-variant-numeric: tabular-nums/)
    expect(text).toMatch(/\.dsh-wp-sp-quota\[data-tone="low"\] \{[^}]*var\(--dsw-alias-state-warning-primary/)
    expect(text).toMatch(/\.dsh-wp-sp-quota\[data-tone="critical"\] \{[^}]*var\(--dsw-alias-state-error-primary/)
    expect(text).toMatch(/\.dsh-wp-sp-models \{[^}]*padding-left: 24px/)
    expect(text).toMatch(/\.dsh-wp-sp-model \{[^}]*height: 26px/)
    expect(text).toMatch(/\.dsh-wp-sp-model \{[^}]*font-size: 12px/)
    expect(text).toMatch(/\.dsh-wp-sp-model \{[^}]*line-height: 18px/)
    expect(text).toMatch(/\.dsh-wp-sp-model \{[^}]*border-radius: 6px/)
    expect(text).toMatch(/\.dsh-wp-sp-expand \{[^}]*width: 24px[^}]*height: 24px/)
    expect(text).toMatch(/\.dsh-wp-sp-footer \{[^}]*height: 28px[^}]*border-top: 1px solid var\(--dsw-alias-border-l2\)/)
    expect(text).toMatch(/\.dsh-wp-sp-footer > button \{[^}]*font-size: 12px[^}]*line-height: 18px/)
    expect(text).toMatch(/\.dsh-wp-sp-disabled \{[^}]*opacity: 0\.45/)
    expect(text).toContain('var(--dsw-alias-state-error-primary')
  })

  it('作用域只用 dsh-wp-sp-*，不覆盖宿主行样式，高级弹窗 z-index 高于浮层面板', () => {
    const text = css()
    expect(text).not.toMatch(/\[data-session-panel-row\]\s*\{/)
    expect(text).not.toMatch(/(^|\n)\.panel\s*\{/)
    expect(text).toContain('.dsh-wp-sp-modal-backdrop {')
    expect(text).toContain('z-index: 2147483000')
    expect(text).toMatch(/\.dsh-wp-sp-modal-backdrop \{[^}]*position: fixed[^}]*inset: 0/)
  })

  it('高级接续弹窗独立声明字号、说明层级与紧凑复选框尺寸', () => {
    const text = css()
    expect(text).toMatch(/\.dsh-wp-handoff-modal \{[^}]*font-size: 13px[^}]*line-height: 18px/)
    expect(text).toMatch(/\.dsh-wp-handoff-head \{[^}]*gap: 4px/)
    expect(text).toMatch(/\.dsh-wp-handoff-note \{[^}]*font-size: 12px[^}]*line-height: 18px/)
    expect(text).toMatch(/\.dsh-wp-handoff-options \{[^}]*gap: 6px/)
    expect(text).toMatch(/\.dsh-wp-handoff-check \{[^}]*gap: 8px[^}]*min-height: 22px[^}]*font-size: 13px[^}]*line-height: 18px/)
    expect(text).toMatch(/\.dsh-wp-handoff-check input\[type="checkbox"\] \{[^}]*width: 14px[^}]*height: 14px[^}]*accent-color:/)
  })
})

describe('工作区总览视觉层级与紧致度', () => {
  it('采用路径 1（顶栏面包屑单侧栏纯白主舞台），分段底槽与徽标走 color-mix 不塌陷回 bg-layer-2', () => {
    const text = css()
    expect(text).toContain('--board-surface: color-mix(')
    expect(text).toContain('--board-well: color-mix(')
    expect(text).toContain('--board-card-border: color-mix(')
    expect(text).toMatch(/\.dsh-wp-split-header\.dsh-wp-board-header \{[^}]*background: var\(--board-canvas\)/)
    expect(text).toMatch(/\.dsh-wp-board-content \{[^}]*background: var\(--board-canvas\)/)
    expect(text).toContain('.dsh-wp-board-breadcrumb {')
    expect(text).toContain('.dsh-wp-board-project-menu {')
    expect(text).toContain('.dsh-wp-board-project-drawer {')
    expect(text).toMatch(/\.dsh-wp-work-scope \{[^}]*background: var\(--board-well\)/)
    expect(text).toMatch(/\.dsh-wp-run-badge \{[^}]*background: var\(--board-well\)/)
    expect(text).not.toMatch(/\.dsh-wp-board-content \{[^}]*--dsw-alias-bg-layer-2/)
    expect(text).not.toMatch(/\.dsh-wp-work-scope \{[^}]*--dsw-alias-bg-layer-2/)
  })

  it('文件芯片保持 24px 且不被 artifacts 规则撑高，会话行动作默认收起并在悬停显现', () => {
    const text = css()
    expect(text).toMatch(/\.dsh-wp-work-file-chip \{[^}]*min-height: 24px/)
    expect(text).not.toMatch(/\.dsh-wp-work-artifacts > button \{[^}]*min-height: 32px/)
    expect(text).toMatch(/\.dsh-wp-work-sessions-list \.dsh-wp-work-compare,[\s\S]*?opacity: 0;/)
    expect(text).toMatch(/\.dsh-wp-work-sessions-list :is\(\.dsh-wp-work-action-row:hover, \.dsh-wp-work-action-row:focus-within\)[\s\S]*?opacity: 1;/)
  })

  it('日历今天使用蓝色填充指示且不渲染黑胶囊，合并页头严格覆写 split-header 且主会话条无边框', () => {
    const text = css()
    expect(text).toMatch(/\.dsh-wp-work-calendar > button\[aria-current="date"\] \{[^}]*background: color-mix\(in srgb, var\(--dsw-alias-state-business-primary/)
    expect(text).not.toMatch(/\.dsh-wp-work-calendar > button\[aria-current="date"\] \.dsh-wp-work-calendar-daynum \{/)
    const splitHeaderIdx = text.indexOf('.dsh-wp-split-header {')
    const boardHeaderIdx = text.indexOf('.dsh-wp-split-header.dsh-wp-board-header {')
    expect(splitHeaderIdx).toBeGreaterThanOrEqual(0)
    expect(boardHeaderIdx).toBeGreaterThan(splitHeaderIdx)
    expect(text).toMatch(/\.dsh-wp-split-header\.dsh-wp-board-header \{[^}]*min-height: 40px[^}]*border-bottom: 0/)
    expect(text).toMatch(/\.dsh-wp-work-lead \{[^}]*background: color-mix\(in srgb, var\(--dsw-alias-label-primary, #18181b\) 4%[^}]*border: 1px solid transparent/)
    expect(text).toMatch(/\.dsh-wp-split-header \{[^}]*min-height: 60px/)
  })

  it('顶栏工作区与项目名称面包屑保持无边框原生风格', () => {
    const text = css()
    expect(text).toMatch(/\.dsh-wp-board-select\.dsh-wp-board-crumb-ws \{[^}]*border: 0;/)
    expect(text).not.toMatch(/\.dsh-wp-board-select\.dsh-wp-board-crumb-ws:hover:not\(:disabled\) \{[^}]*border-color/)
    expect(text).toMatch(/\.dsh-wp-board-crumb-project \{[^}]*border: 0;/)
    expect(text).not.toMatch(/\.dsh-wp-board-crumb-project:hover:not\(:disabled\) \{[^}]*border-color/)
    expect(text).not.toMatch(/\.dsh-wp-board-crumb-project\[aria-expanded="true"\] \{[^}]*border-color/)
    expect(text).toMatch(/\.dsh-wp-board-crumb-icon \{[^}]*border: 0;/)
  })

  it('左栏全览有 76px 页标题栏并保留红绿灯净空，标题不因窄宽溢出', () => {
    const text = css()
    const start = text.indexOf('.dsh-wp-board-titlebar {')
    expect(start).toBeGreaterThanOrEqual(0)
    const rule = text.slice(start, text.indexOf('}', start)).replace(/\s+/g, '')
    expect(rule).toContain('height:76px')
    expect(rule).toContain('var(--dsh-frame-leading-clearance,0px)')
    const title = text.slice(text.indexOf('.dsh-wp-board-titlebar h1 {')).replace(/\s+/g, '')
    expect(title).toContain('font-size:20px')
    expect(title).toContain('line-height:28px')
    expect(title).toContain('font-weight:500')
    expect(title).toContain('color:var(--dsw-alias-label-primary)')
    expect(title).toContain('letter-spacing:normal')
    expect(title).toContain('text-overflow:ellipsis')
  })

  it('融合页统一 1160px 轨道、移除 64px/1320px 分叉，并预留 embedded 底部避让留白', () => {
    const text = css()
    expect(text).toContain('--board-max: 1160px;')
    expect(text).toContain('--board-embedded-bottom: 156px;')
    expect(text).not.toContain('1320px')
    expect(text).not.toContain('min-height:64px')
    expect(text).toMatch(/\.dsh-wp-board\[data-variant="embedded"\] \.dsh-wp-board-content:not\(\[data-paper\]\) \.dsh-wp-board-project-body \{[^}]*var\(--board-embedded-bottom\)/)
    expect(text).toMatch(/\.dsh-wp-board\[data-variant="embedded"\] \.cb-book \.cbw-reading \{[^}]*padding-bottom: var\(--board-embedded-bottom\)/)
    expect(text).toContain('.dsh-wp-paper-identity-btn {')
    expect(text).toMatch(/\.dsh-wp-work-pending-title \{[^}]*font-weight: 400;/)
    expect(text).toMatch(/\.dsh-wp-work-pending-title \{[^}]*-webkit-line-clamp: 2;/)
    expect(text).toMatch(/\.dsh-wp-board-task, \.dsh-wp-board-task-name \{[^}]*font-weight: 400;[^}]*line-height: 20px;/)
    expect(text).toMatch(/\.dsh-wp-board-table tbody tr:hover > td \{[^}]*background: var\(--board-hover\)/)
    expect(text).toMatch(/button\.dsh-wp-work-entry:hover \{[^}]*background: var\(--board-hover\)/)
    expect(text).not.toContain('.dsh-wp-board-task:hover')
    expect(text).not.toContain('button.dsh-wp-work-pending-title:hover')
    expect(text).not.toMatch(/button\.dsh-wp-work-entry:hover \.dsh-wp-work-entry-name/)
    expect(text).not.toMatch(/:hover[^{]*\{[^}]*text-underline-offset/)
    expect(text).not.toContain('.dsh-wp-work-files-head')
    expect(text).not.toContain('.dsh-wp-work-scope-bar')
    expect(text).not.toContain('font-size: 15px')
    expect(text).not.toContain('font-weight: 600')
  })
})
