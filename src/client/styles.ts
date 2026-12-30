/**
 * Project-space DOM styles, injected once as a `<style>` tag (data-plugin
 * guarded). Attribute-scoped so nothing leaks into the rest of the GUI;
 * colors ride the dsh `--dsw-*` tokens so the entries follow the active
 * theme (light/dark/skins), mirroring the reference dsh-web-ui panels.
 *
 * Metrics follow DSH-PLUGIN-DESIGN-SYSTEM 2.0 (Native Metrics Revision):
 * UI Body 14/22, Secondary 13/20, Metadata 12/18, Standard Control 36px,
 * Nav Row 40px, Compact ObjectRow 48px, Layout Spacing Tokens 4/8/12/16/24/32.
 * Text sits on the Content Rail (16px page gutter); a row's Hover/Selected
 * surface bleeds 8px outward and never moves its text (2.0 §4.4).
 *
 * Metrics whose source is the host's own CSS modules are taken verbatim from
 * `@deepseek-ai/dsh-client-ui-primitives` (`Menu.module.css` item =
 * 34px/6px 8px/13px 20px/14px icon, `Button.module.css` md 36px + sm 28px,
 * `Modal.module.css` title 16/24/500, mask + prominent elevation), because the
 * 管理工作区 rows are injected INTO the host's own popup and must line up with
 * the host's rows beside them (2.0 §3.4, §28).
 * @module dsh-workplace-pro/client/styles
 */

/** The injected style tag's identity (idempotent injection). */
const TAG_ID = 'dsh-workplace-pro'

const CSS = `
.dsh-wp-module-settings {color:var(--dsw-alias-label-primary);font-size:14px;line-height:20px;display:flex;flex-direction:column;gap:16px;padding:16px;border:0.5px solid var(--dsw-alias-settings-card-stroke);border-radius:12px;background:var(--dsw-alias-settings-card-fill);}
.dsh-wp-module-settings h4 {font:inherit;font-weight:500;margin:0;}
.dsh-wp-module-settings-row {display:flex;align-items:center;gap:16px;min-height:48px;}
.dsh-wp-module-settings-row>div {flex:1;min-width:0;}
.dsh-wp-module-settings p {margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:18px;}

/* 插件设置页：全部类名用 ps- 前缀隔离在自身根容器内，避免与「管理工作区」的
   .dsh-wp-settings-row（Flex 行）串台。对标破产助理顶部 Header + 透明底横向 Tabs，
   字号层级固定 20/28、14/22、14/20、13/18、12/18。 */
.dsh-wp-plugin-settings {container-type:inline-size;container-name:ps-settings;display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:18px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
.dsh-wp-plugin-settings [hidden] {display:none!important;}
.dsh-wp-ps-header {display:grid;grid-template-columns:minmax(0,1fr);gap:8px;min-width:0;}
.dsh-wp-ps-title-group {display:grid;gap:4px;min-width:0;}
.dsh-wp-ps-title-group h1 {margin:0;font-size:20px;line-height:28px;font-weight:500;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-title-group p {margin:0;font-size:13px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-tabs {display:flex;gap:24px;border-bottom:1px solid var(--dsw-alias-border-l3, var(--dsw-alias-border-l2));overflow-x:auto;min-width:0;}
.dsh-wp-ps-tabs > button {appearance:none;position:relative;flex:0 0 auto;min-height:36px;padding:8px 0;border:0;border-radius:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:14px;line-height:20px;font-weight:400;white-space:nowrap;cursor:pointer;transition:color .15s ease;}
.dsh-wp-ps-tabs > button:hover {color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-tabs > button[aria-selected="true"] {color:var(--dsw-alias-label-primary);font-weight:500;}
.dsh-wp-ps-tabs > button[aria-selected="true"]::after {content:"";position:absolute;bottom:0;left:0;right:0;height:2px;background:var(--dsw-alias-label-primary);}
.dsh-wp-ps-tabs > button:focus-visible {outline:var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));outline-offset:-2px;border-radius:4px;}
.dsh-wp-ps-panel {display:grid;grid-template-columns:minmax(0,1fr);gap:24px;min-width:0;}
.dsh-wp-ps-group {display:grid;grid-template-columns:minmax(0,1fr);gap:8px;min-width:0;}
.dsh-wp-ps-group-head {display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:28px;padding:0 2px;min-width:0;}
.dsh-wp-ps-group-head h3 {margin:0;font-size:14px;line-height:22px;font-weight:500;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-group-aside {display:inline-flex;align-items:center;gap:10px;flex:none;}
.dsh-wp-ps-card {display:grid;grid-template-columns:minmax(0,1fr);min-width:0;padding:4px 16px;border-radius:12px;border:0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));background:var(--dsw-alias-bg-layer-1, var(--dsw-alias-settings-card-fill));box-shadow:none;}
.dsh-wp-ps-row {display:grid;grid-template-columns:140px minmax(0,1fr);align-items:baseline;align-content:center;gap:4px 16px;min-height:48px;padding:12px 0;min-width:0;}
.dsh-wp-ps-row + .dsh-wp-ps-row,
.dsh-wp-ps-status-row + .dsh-wp-ps-status-row,
.dsh-wp-ps-cli-row + .dsh-wp-ps-cli-row {border-top:1px solid var(--dsw-alias-border-l2);}
.dsh-wp-ps-row h4 {margin:0;font-size:14px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-row-value {display:block;min-width:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-status-row {display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-height:48px;padding:12px 0;min-width:0;align-content:center;}
.dsh-wp-ps-status-top {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;min-width:0;}
.dsh-wp-ps-status-main {display:grid;gap:2px;flex:1 1 240px;min-width:0;}
.dsh-wp-ps-status-title {font-size:14px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-status-copy {font-size:13px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-status-aside {display:inline-flex;align-items:center;gap:8px;flex:none;}
.dsh-wp-ps-test-result {margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-test-result[data-ok="false"] {color:var(--dsw-alias-state-error-primary, #dc2626);}
.dsh-wp-ps-guide {margin-top:2px;min-width:0;}
.dsh-wp-ps-guide > summary {display:inline-flex;align-items:center;gap:4px;font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-secondary);cursor:pointer;list-style:disclosure-closed;user-select:none;}
.dsh-wp-ps-guide[open] > summary {list-style:disclosure-open;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-guide > summary:hover {color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-guide-body {display:grid;gap:8px;margin-top:8px;padding-left:12px;border-left:2px solid var(--dsw-alias-border-l2);min-width:0;}
.dsh-wp-ps-guide-steps {margin:0;padding-left:18px;display:grid;gap:4px;font-size:13px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-guide-prompt {display:grid;gap:8px;min-width:0;}
.dsh-wp-ps-guide-prompt pre {margin:0;padding:8px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-2, var(--dsw-alias-interactive-bg-hover));font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);white-space:pre-wrap;word-break:break-word;}
.dsh-wp-ps-guide-actions {display:inline-flex;align-items:center;gap:8px;}
.dsh-wp-ps-guide-links {display:flex;flex-wrap:wrap;gap:12px;font-size:12px;line-height:18px;}
.dsh-wp-ps-guide-links a {color:var(--dsw-alias-label-primary);text-decoration:underline;text-underline-offset:2px;}
.dsh-wp-plugin-settings p {margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:18px;}
.dsh-wp-ps-hint {margin:0;padding:0 2px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-cli {display:grid;grid-template-columns:minmax(0,1fr);min-width:0;}
.dsh-wp-ps-cli-row {display:grid;grid-template-columns:minmax(0,1fr);gap:4px;min-width:0;min-height:48px;padding:12px 0;align-content:center;}
.dsh-wp-ps-cli-main {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;min-width:0;}
.dsh-wp-ps-cli-name {display:inline-flex;align-items:center;gap:6px;min-width:0;font-size:14px;line-height:20px;font-weight:500;}
.dsh-wp-ps-cli-name em {font-style:normal;font-size:12px;line-height:18px;font-weight:400;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-cli-state {display:inline-flex;align-items:center;gap:8px;flex:none;}
.dsh-wp-ps-row-copy {display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;min-width:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-cli-note {color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-badge {display:inline-flex;align-items:center;gap:6px;padding:2px 8px;border-radius:999px;font-size:12px;line-height:18px;font-weight:500;white-space:nowrap;}
.dsh-wp-ps-badge i {display:inline-block;width:6px;height:6px;border-radius:999px;flex:none;}
.dsh-wp-ps-badge[data-tone="ready"] {background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-badge[data-tone="ready"] i {background:var(--dsw-alias-state-success-primary, #16a34a);}
.dsh-wp-ps-badge[data-tone="pending"] {border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-badge[data-tone="pending"] i {border:1.5px solid var(--dsw-alias-state-warning-primary, #d97706);}
.dsh-wp-ps-badge[data-tone="muted"] {padding:0;color:var(--dsw-alias-label-secondary);font-weight:400;}
.dsh-wp-ps-badge[data-tone="warn"] {border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-badge .dsh-wp-ps-warn {width:12px;height:12px;margin-top:0;color:var(--dsw-alias-state-error-primary, #dc2626);}
.dsh-wp-ps-skeleton {display:grid;gap:0;min-width:0;}
.dsh-wp-ps-skeleton-row {display:flex;align-items:center;min-height:48px;padding:12px 0;min-width:0;}
.dsh-wp-ps-skeleton-row + .dsh-wp-ps-skeleton-row {border-top:1px solid var(--dsw-alias-border-l2);}
.dsh-wp-ps-skeleton-row i {display:block;height:14px;border-radius:6px;background:var(--dsw-alias-interactive-bg-hover);}
.dsh-wp-ps-pathline {display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-path,
.dsh-wp-ps-code {font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;font-size:12px;line-height:18px;padding:1px 6px;border-radius:4px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-path {display:inline-block;max-width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom;}
.dsh-wp-ps-source {font-style:normal;flex:none;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-path:focus-visible {white-space:normal;word-break:break-all;outline:var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));outline-offset:2px;border-radius:4px;}
.dsh-wp-ps-meta {color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;white-space:nowrap;}
.dsh-wp-ps-overview, .dsh-wp-ps-banner, .dsh-wp-ps-banner-blocked, .dsh-wp-ps-meta-bar {display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:12px;min-width:0;}
.dsh-wp-ps-banner-blocked {padding:12px 16px;border-radius:12px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);}
.dsh-wp-ps-banner {padding:12px 16px;border-radius:12px;background:var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1));border:0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));}
.dsh-wp-ps-meta-bar {align-items:center;min-height:40px;padding:8px 14px;border-radius:12px;background:var(--dsw-alias-bg-layer-2, var(--dsw-alias-interactive-bg-hover));font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-meta-bar-main {display:inline-flex;align-items:center;gap:8px;min-width:0;}
.dsh-wp-ps-meta-bar-actions, .dsh-wp-ps-banner-actions {display:inline-flex;align-items:center;gap:10px;flex:none;}
.dsh-wp-ps-summary {display:grid;gap:2px;flex:1 1 220px;min-width:0;}
.dsh-wp-ps-summary strong {font-size:14px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-dot {width:6px;height:6px;border-radius:999px;background:var(--dsw-alias-label-primary);flex:none;}
.dsh-wp-ps-dot[data-tone="ready"] {background:var(--dsw-alias-state-success-primary, #16a34a);}
.dsh-wp-ps-dot[data-tone="pending"] {margin-top:7px;background:var(--dsw-alias-state-warning-primary, #d97706);}
.dsh-wp-ps-warn {width:16px;height:16px;flex:none;margin-top:2px;color:var(--dsw-alias-state-error-primary, #dc2626);}
.dsh-wp-ps-notice {margin:0;padding:8px 12px;border-radius:12px;background:var(--dsw-alias-bg-layer-2);}
.dsh-wp-ps-fail {display:flex;align-items:center;gap:8px;min-height:48px;padding:12px 0;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-fail .dsh-wp-ps-action {margin-left:auto;}
.dsh-wp-ps-link {appearance:none;border:0;background:transparent;padding:4px 6px;border-radius:6px;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;font-weight:500;cursor:pointer;white-space:nowrap;}
.dsh-wp-ps-link:hover {color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover);}
.dsh-wp-ps-link:focus-visible {outline:var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));outline-offset:2px;}
.dsh-wp-ps-action {flex:none;height:28px;min-width:68px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;font-weight:500;cursor:pointer;}
.dsh-wp-ps-action:hover:not(:disabled) {background:var(--dsw-alias-interactive-bg-hover);}
.dsh-wp-ps-action:focus-visible {outline:var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));outline-offset:2px;}
.dsh-wp-ps-action:disabled {opacity:.5;cursor:not-allowed;}
.dsh-wp-plugin-settings .dsh-wp-module-settings[data-embedded] {gap:0;padding:4px 16px;border:0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));border-radius:12px;background:var(--dsw-alias-bg-layer-1, var(--dsw-alias-settings-card-fill));}
.dsh-wp-plugin-settings .dsh-wp-module-settings[data-embedded] .dsh-wp-module-settings-row {padding:12px 0;}
.dsh-wp-plugin-settings .dsh-wp-module-settings[data-embedded] .dsh-wp-module-settings-row > div > span {font-size:14px;line-height:20px;font-weight:500;}
.dsh-wp-plugin-settings .dsh-wp-module-settings[data-embedded] p {font-size:13px;line-height:18px;}
.dsh-wp-plugin-settings .dsh-wp-module-settings[data-embedded] > p {margin:0 0 12px;}
@container ps-settings (max-width:480px) {.dsh-wp-ps-tabs {gap:16px;} .dsh-wp-ps-row {grid-template-columns:minmax(0,1fr);}}

/* 按 DSH-PLUGIN-DESIGN-SYSTEM 2.0 统一语义，Canvas 交由宿主。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) {
  --plugin-surface-subtle: light-dark(#f7f7f7, #252525);
  --plugin-surface-control: light-dark(#ffffff, #181818);
  --plugin-interactive-hover: var(--dsw-alias-interactive-bg-hover);
  --plugin-interactive-selected: var(--dsw-alias-interactive-bg-active);
  --plugin-interactive-active: var(--dsw-alias-interactive-bg-active);
  --plugin-edge: var(--dsw-alias-border-l2);
  /* Layout Spacing Token（2.0 §8） */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  /* Radius（2.0 §11） */
  --radius-lg: 12px;
  --radius-md: 12px;
  --radius-sm: 12px;
  --radius-pill: 999px;
  /* Component Metric（2.0 §3.3–§4.6），不得当作通用间距使用 */
  --page-gutter: 16px;
  --bleed: 8px;
  --leading-size: 20px;
  --leading-gap: 12px;
  --control-height: 36px;
  /* Nav Row = 30px：2.0 §3.3 的修订值（2026-10-03，原 40px），依据是宿主 Files 面板
     实测行距 29.5px = 13px×1.5 + 上下 5px padding。取 30px = 本插件 14/22 正文 + 上下 4px，
     行距与宿主面板一致而字号仍按 2.0 的 UI Body。 */
  --nav-row: 30px;
  --object-row: 48px;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
  font-size: var(--dsh-content-font-size, 14px);
  line-height: 22px;
  color: var(--dsw-alias-label-primary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) *,
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) *::before {
  box-sizing: border-box;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(button, input) {
  font: inherit;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(button, input, [role="button"]):focus-visible {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) button:disabled {
  opacity: .4;
  cursor: default;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog]) :is(.dsh-wp-tab-error, .dsh-wp-panel-error, .dsh-wp-files-status-fail) {
  color: var(--dsw-alias-state-error-primary);
  border: 1px solid var(--plugin-edge);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
/* 注入宿主工作区菜单的行：取值逐条对齐宿主 Menu.item，插进去与原生行等高。 */
[data-dsh-workplace-menu-actions] .dsh-wp-menu-item {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 34px;
  padding: 6px 8px;
  border: none;
  border-radius: var(--dsw-radius-md, var(--radius-md));
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  text-align: left;
  cursor: pointer;
}
[data-dsh-workplace-menu-actions] .dsh-wp-menu-item:hover:not(:disabled),
[data-dsh-workplace-menu-actions] .dsh-wp-menu-item:focus-visible:not(:disabled) {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-menu-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-menu-icon, var(--dsw-alias-label-tertiary));
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-menu-icon svg {
  width: 14px;
  height: 14px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-menu-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 管理工作区：主目录一个 Surface，附加目录采用连续 ObjectRow。 */
[data-dsh-workplace-dialog].dsh-wp-dialog-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-5) var(--space-4);
  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, .35));
  backdrop-filter: var(--dsw-mask-blur, none);
}
[data-dsh-workplace-dialog] .dsh-wp-dialog {
  /* 720px: the unified dialog hosts the profile panels — at 688px content
     width the Skills grid gets its two columns (needs ~652px, measured in
     logs/dsh-workspace-profile.md). */
  width: min(100%, 720px);
  height: min(640px, calc(100dvh - 48px));
  max-height: calc(100dvh - 48px);
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-lg);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, var(--plugin-surface-control)));
  box-shadow: var(--dsw-elevation-prominent, none);
  overflow: hidden;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-4) var(--page-gutter) 0;
  flex: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-headtext {
  display: flex;
  flex-direction: column;
  gap: 4px; /* Title → Context: 4px (Design System §0.3) */
  min-width: 0;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-title {
  /* Page Title (Design System §0.2): the dialog is the page. */
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
  min-width: 0;
  overflow-wrap: anywhere;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-context {
  /* Header Context (§0.2): 13/18 Secondary, one line. */
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #61666b);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* The tab strip's container: Context/Title → Tabs 8px (§0.2); the strip's own
   bottom rule (from the profile stylesheet) is the header/content divider, so
   this box adds none of its own. */
[data-dsh-workplace-dialog] .dsh-wp-dialog-tabs {
  flex: none;
  margin-top: 8px;
  padding: 0 var(--page-gutter);
}
.dsh-wp-dialog-tabs [role="tablist"] {
  border-bottom-width: 1px;
  gap: 16px;
  overflow-x: auto;
  scrollbar-width: thin;
}
.dsh-wp-dialog-tabs [role="tab"] { flex: none; white-space: nowrap; }
.dsh-wp-dialog-tabs [role="tab"][aria-selected="true"] { font-weight: 500; }
.dsh-wp-dialog-tabs [role="tab"][aria-selected="true"]::after { bottom: 0; }
.dsh-wp-dialog-tabs [role="tab"]:focus-visible { outline-offset: -2px; }
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-gutter: stable;
  padding: 16px var(--page-gutter) var(--page-gutter);
}
[data-dsh-workplace-dialog] .dsh-wp-dialog-picking {
  display: flex;
}
[data-dsh-workplace-dialog] .dsh-wp-dialog-picking .dsh-wp-folder-picker-list {
  flex: 1 1 160px;
  min-height: 80px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-section {
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
  margin: var(--space-1) 0 0;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-primary-directory {
  background: var(--plugin-surface-subtle);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
}
/* ObjectRow 序列：行内文字落 Content Rail，Surface 只向外扩。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-rows {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--object-row);
  /* 两行内容的 ObjectRow：6px 上下让行落在 48–56 的 Compact 区间（实高 54）。 */
  padding: 6px var(--bleed);
  margin-inline: calc(-1 * var(--bleed));
  border-radius: var(--radius-md);
  min-width: 0;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-row:hover {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-root-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-root-label {
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-root-path {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-dialog-empty, .dsh-wp-dialog-hint, .dsh-wp-folder-picker-hint, .dsh-wp-tab-hint) {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-empty {
  padding: var(--space-4) 0;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-add {
  align-self: flex-start;
  min-height: 40px;
  border-radius: var(--radius-md);
}
/* Icon Button（2.0 §12.5）：28px，与宿主 Modal 的关闭键同尺寸。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-icon-btn, .dsh-wp-tab-icon-btn) {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-icon-btn, .dsh-wp-tab-icon-btn) svg {
  width: 16px;
  height: 16px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-icon-btn, .dsh-wp-tab-icon-btn):hover:not(:disabled) {
  background: var(--plugin-interactive-hover);
  color: var(--dsw-alias-label-primary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-icon-btn, .dsh-wp-tab-icon-btn):active:not(:disabled) {
  background: var(--plugin-interactive-active);
}
/* 目录选择器共用于弹窗与侧栏。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-height: 0;
  flex: 1;
}
[data-dsh-workplace-tab] > .dsh-wp-folder-picker {
  overflow-y: auto;
  overflow-x: hidden;
  padding: var(--space-4) var(--page-gutter);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-path {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--plugin-surface-subtle);
  min-width: 0;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-path svg {
  flex: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-crumb {
  min-width: 0;
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-label {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-jump {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
/* Standard Control（2.0 §12.1）：36px / 14px / 12px radius。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-input {
  flex: 1;
  min-width: 0;
  width: 100%;
  height: var(--control-height);
  padding: 0 var(--space-3);
  border: 1px solid var(--plugin-edge);
  border-radius: var(--radius-md);
  background: var(--plugin-surface-control);
  color: inherit;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-busy {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-list {
  flex: 1 0 auto;
  min-height: 120px;
  max-height: 280px;
  overflow-y: auto;
  overflow-x: hidden;
  /* 列表自己也外扩 8px，否则 overflow 会把行的 Surface Bleed 裁掉，
     行文字只能内缩，落不到 Content Rail。 */
  margin-inline: calc(-1 * var(--bleed));
  padding: var(--space-1) var(--bleed);
}
/* Nav Row：目录行是导航行，30px（贴齐宿主 Files 面板的实测 29.5px）、正文 14/22，
   文字落 Content Rail。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-row {
  display: flex;
  align-items: center;
  gap: var(--leading-gap);
  min-height: var(--nav-row);
  padding: var(--space-1) var(--bleed);
  margin-inline: calc(-1 * var(--bleed));
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  cursor: pointer;
  text-align: left;
  align-self: stretch;
  width: 100%;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-row > svg {
  flex: none;
  width: var(--leading-size);
  height: 16px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-row:hover:not(:disabled) {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-row:active:not(:disabled) {
  background: var(--plugin-interactive-active);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--plugin-edge);
  flex: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-hint {
  flex-basis: 100%;
}
/* Primary Action（2.0 §12.2）：40px，与弹窗内的主操作同高。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-confirm {
  min-height: 40px;
  border-radius: var(--radius-md);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog]) .dsh-wp-folder-picker-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
/* Object List：搜索独占一行，QuietAction 独立排列，320px 不挤压输入。 */
[data-dsh-workplace-tab] {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  height: 100%;
  min-height: 0;
  min-width: 0;
  /* 限宽只收右边（2.0 §18）：左基线始终落在 Page Rail。 */
  max-width: 600px;
  width: 100%;
  margin-left: 0;
  margin-right: auto;
  overflow: hidden;
  container-type: inline-size;
}
.dsh-wp-files-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-1);
  padding: var(--space-1) var(--page-gutter);
  flex: none;
  background: var(--dsw-alias-bg-base, var(--plugin-surface-control));
}
/* 四个 QuietAction 一个整体：始终与搜索同一行（窄栏由搜索让位，不让键换行）。 */
.dsh-wp-files-tools {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  flex: none;
}
/* Search（2.0 §25）：Compact 36px / 13px / 12px radius。
   与四个 QuietAction 永远同处一行（工具栏高 44px）：
   - flex-basis 取 0，否则输入框的内在宽度会先把整行吃掉；
   - **min-width 取 0**，否则换行算法会在窄栏下把四个键整组推到第二行
     （2026-10-03 实测：291px 侧栏 + min-width 140px 时工具栏 76px、搜索独占一行）。
     搜索框可以缩到很窄，四个键 28px × 4 + 间隔 12 + 间距 4 = 128px 是不可压缩的下限。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: var(--control-height);
  padding: 0 var(--space-3);
  border: 1px solid var(--plugin-edge);
  border-radius: var(--radius-md);
  background: var(--plugin-surface-control);
  color: var(--dsw-alias-label-tertiary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search:focus-within {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
/* 窄面板（≤300px）：只收搜索框自己的内部留白（省 12px），把宽度让给四个操作键，
   仍不换行、不动 Page Rail。 */
@container (max-width: 300px) {
  .dsh-wp-files-search {
    gap: var(--space-1);
    padding: 0 var(--space-2);
  }
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search > svg {
  flex: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-input {
  flex: 1;
  min-width: 0;
  width: 100%;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  outline: none;
}
[data-dsh-workplace-tab] .dsh-wp-files-search-input:focus-visible {
  outline: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-spin {
  flex: none;
  font-size: 12px;
  line-height: 18px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tab-tree, .dsh-wp-files-search-results) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-gutter: stable;
  padding: var(--space-1) var(--page-gutter) var(--space-4);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-results {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
/* Nav Row：30px（贴齐宿主 Files 面板），Surface 向外扩 8px，文字仍落 Content Rail。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-row, .dsh-wp-files-search-row) {
  display: flex;
  align-items: center;
  gap: var(--leading-gap);
  min-height: var(--nav-row);
  min-width: 0;
  padding: var(--space-1) var(--bleed);
  margin-inline: calc(-1 * var(--bleed));
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
/* 搜索结果行承载两个字段（文件名 + 相对路径），按 Compact ObjectRow 给高。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-row {
  flex: none;
  min-height: var(--object-row);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-row, .dsh-wp-files-search-row):hover {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-row, .dsh-wp-files-search-row):active {
  background: var(--plugin-interactive-active);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-row, .dsh-wp-files-search-row)[aria-pressed="true"] {
  background: var(--plugin-interactive-selected);
  font-weight: 500;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-tree-missing {
  cursor: default;
  color: var(--dsw-alias-label-secondary);
}
/* Leading Rail（2.0 §4.6）：固定 20px 前导列 + 12px 间距。树行与搜索结果行共用。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-icon, .dsh-wp-leading) {
  flex: none;
  width: var(--leading-size);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-label-tertiary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-name, .dsh-wp-files-search-name) {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-name {
  display: flex;
  flex-direction: column;
  text-align: left;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-title {
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-path {
  font-size: 12px;
  line-height: 18px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-tree-symlink {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-row-copied {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-note, .dsh-wp-tab-note) {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  padding: var(--space-3) 0;
  overflow-wrap: anywhere;
}
.dsh-wp-split {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
/* 工作区总览：4.0 主 Rail、原生主题色与单一页级分隔线。 */
.dsh-wp-board {
  --board-canvas: var(--dsw-alias-bg-layer-1);
  --board-surface: color-mix(in srgb, var(--dsw-alias-label-primary, #18181b) 3%, var(--dsw-alias-bg-layer-1, #ffffff));
  --board-well: color-mix(in srgb, var(--dsw-alias-label-primary, #18181b) 5.5%, var(--dsw-alias-bg-layer-1, #ffffff));
  --board-card: var(--dsw-alias-bg-layer-1, #ffffff);
  --board-card-border: color-mix(in srgb, var(--dsw-alias-label-primary, #18181b) 8%, transparent);
  --board-card-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  --board-edge: var(--dsw-alias-border-l2);
  --board-divider: var(--dsw-alias-border-l1);
  --board-hover: var(--dsw-alias-interactive-bg-hover);
  --board-selected: var(--dsw-alias-interactive-bg-active);
  --board-secondary: var(--dsw-alias-label-secondary);
  --board-max: 1160px;
  --board-pad: 24px;
  --board-gutter: max(var(--board-pad), (100% - var(--board-max)) / 2);
  --board-embedded-bottom: 156px;
  container: workplace-overview / inline-size;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  min-width: 0;
  background: var(--board-canvas);
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: 20px;
}
.dsh-wp-board *, .dsh-wp-board *::before { box-sizing: border-box; }
.dsh-wp-board[data-variant="embedded"] { padding-block-start: 4px; box-sizing: border-box; }
@container workplace-overview (max-width: 600px) {
  .dsh-wp-board { --board-pad: 16px; }
}
.dsh-wp-board-titlebar {
  box-sizing: border-box;
  flex: none;
  display: flex;
  align-items: center;
  height: 76px;
  padding-top: 16px;
  padding-inline: max(var(--board-gutter), var(--dsh-frame-leading-clearance, 0px)) var(--board-gutter);
  background: var(--board-canvas);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-board-titlebar h1 {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  letter-spacing: normal;
}
/* 案件身份胶囊（同名去重 + 菜单收拢更换案件/查看概况/解除关联）。 */
.dsh-wp-paper-identity { min-width:0; display:flex; align-items:center; margin-left:auto; flex:0 1 auto; }
.dsh-wp-paper-identity-btn {
  display:inline-flex; align-items:center; gap:5px; max-width:300px; min-width:0;
  height:28px; padding:0 9px; border-radius:7px;
  border:1px solid var(--board-card-border);
  background:var(--board-surface); color:var(--board-secondary);
  font:inherit; font-size:12px; line-height:18px; white-space:nowrap; overflow:hidden; cursor:pointer;
}
.dsh-wp-paper-identity-btn:hover:not(:disabled),
.dsh-wp-paper-identity-btn[aria-expanded="true"] {
  background:var(--board-well); color:var(--dsw-alias-label-primary);
}
.dsh-wp-paper-identity-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dsh-wp-paper-identity-btn > svg { flex:none; width:12px; height:12px; color:var(--board-secondary); }
.dsh-wp-board-header:has(.dsh-wp-paper-identity) .dsh-wp-board-breadcrumb { overflow:visible; }
.dsh-wp-board-content[data-paper] { display:flex; flex-direction:column; }
.dsh-wp-board-content[data-paper] .dsh-wp-board-project-header { flex:none; }
.dsh-wp-board-content[data-paper] .dsh-wp-board-project-body { display:flex; flex-direction:column; flex:1; min-height:0; padding-block:0; }
.dsh-wp-board-content[data-paper] .dsh-wp-board-project-body > .cb-panel { min-height:0; flex:1; overflow:auto; display:flex; flex-direction:column; }
/* 会话内嵌模式下避让宿主底部悬浮输入框（含统计条约 132–140px）。 */
.dsh-wp-board[data-variant="embedded"] .dsh-wp-board-content:not([data-paper]) .dsh-wp-board-project-body {
  padding-block-end: var(--board-embedded-bottom);
}
.dsh-wp-board[data-variant="embedded"] .cb-book .cb-catalog,
.dsh-wp-board[data-variant="embedded"] .cb-book .cbw-reading {
  padding-bottom: var(--board-embedded-bottom);
}
@container workplace-overview (max-width:720px) {
  .dsh-wp-paper-identity-btn { max-width:180px; }
}
.dsh-wp-board-breadcrumb {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1 1 0;
  min-width: 0;
}
.dsh-wp-board-select.dsh-wp-board-crumb-ws {
  width: auto;
  max-width: 180px;
  height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--board-secondary);
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-board-select.dsh-wp-board-crumb-ws:hover:not(:disabled) {
  background: var(--board-hover);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-board-select.dsh-wp-board-crumb-ws[aria-expanded="true"] {
  background: var(--board-selected);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-board-slash {
  color: var(--board-secondary);
  opacity: 0.45;
  font-size: 13px;
  user-select: none;
  flex: none;
}
.dsh-wp-board-crumb-project-wrap {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
  max-width: min(420px, 60cqw);
}
.dsh-wp-board-crumb-project {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-width: 0;
  height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  cursor: pointer;
}
.dsh-wp-board-crumb-project:hover:not(:disabled) {
  background: var(--board-hover);
}
.dsh-wp-board-crumb-project[aria-expanded="true"] {
  background: var(--board-selected);
}
.dsh-wp-board-crumb-project > svg { flex: none; }
.dsh-wp-board-crumb-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  flex: none;
  background: var(--board-state, var(--dsw-alias-state-warn-primary, #d97706));
}
.dsh-wp-board-crumb-icon {
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--board-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  cursor: pointer;
}
.dsh-wp-board-crumb-icon:hover:not(:disabled) {
  background: var(--board-hover);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-board-crumb-icon[aria-pressed="true"],
.dsh-wp-board-crumb-icon[aria-expanded="true"] {
  background: var(--board-selected);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-board-project-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 40;
  width: min(340px, 80cqw);
  max-height: 360px;
  overflow: auto;
  padding: 6px;
  border-radius: 10px;
  border: 1px solid var(--board-card-border);
  background: var(--board-card);
  box-shadow: var(--dsw-alias-shadow-m, 0 12px 32px rgba(15, 23, 42, 0.14));
}
.dsh-wp-board-project-menu .dsh-wp-board-project-list {
  padding: 0;
}
.dsh-wp-board-project-menu .dsh-wp-board-project-list button[aria-pressed="true"] {
  background: var(--board-well);
  border-color: transparent;
  box-shadow: none;
}
.dsh-wp-board-project-drawer {
  background: var(--board-surface);
  border-top: 1px solid var(--board-card-border);
  border-bottom: 1px solid var(--board-card-border);
  padding: 10px 20px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(186px, 1fr));
  gap: 8px;
  flex: none;
}
.dsh-wp-board-drawer-card {
  display: grid;
  gap: 3px;
  min-width: 0;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--board-card-border);
  background: var(--board-card);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  text-align: start;
  cursor: pointer;
}
.dsh-wp-board-drawer-card:hover:not(:disabled) {
  background: var(--board-hover);
}
.dsh-wp-board-drawer-card[aria-pressed="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 8%, var(--board-card));
}
.dsh-wp-board-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.dsh-wp-board-drawer-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-weight: 500;
}
.dsh-wp-board-drawer-title svg { flex: none; }
.dsh-wp-board-register-bar {
  padding: 10px 20px;
  border-top: 1px solid var(--board-card-border);
  border-bottom: 1px solid var(--board-card-border);
  background: var(--board-surface);
  flex: none;
}
.dsh-wp-board-register-bar .dsh-wp-board-form {
  max-width: 460px;
  gap: 10px;
  padding: 12px 14px;
  background: var(--board-card);
}
.dsh-wp-board-register-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.dsh-wp-board-tabs-inner { display: flex; align-items: center; }
.dsh-wp-board :is(button, input):focus-visible {
  outline: 2px solid var(--dsw-alias-focus-ring, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dsh-wp-board-select, .dsh-wp-board-form input:not([type=checkbox]) {
  min-width: 0;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--board-edge);
  border-radius: 8px;
  background: var(--board-canvas);
  color: inherit;
  font: inherit;
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-board-select:hover:not(:disabled) { background: var(--board-hover); }
.dsh-wp-board-select:disabled { opacity: .48; }
.dsh-wp-association-host { display:inline-flex; align-items:center; white-space:nowrap; }
.dsh-wp-association-host:empty { display:none; }
.dsh-wp-board-header-actions { display: flex; flex: none; align-items: center; gap: 6px; }
.dsh-wp-board-workspace { flex: 1; }
.dsh-wp-board-more { flex: none; width: 32px; height: 32px; padding: 0; }
.dsh-wp-board-options [role="option"] { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsh-wp-board-options [role="option"]:hover:not([aria-selected="true"]) {
  background: var(--dsw-alias-interactive-bg-hover) !important;
}
.dsh-wp-board-layout {
  flex: 1;
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  grid-template-columns: clamp(208px, 24cqw, 280px) minmax(0, 1fr);
  min-height: 0;
}
.dsh-wp-board-projects {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--board-surface);
  border-inline-end: 1px solid var(--board-card-border);
}
.dsh-wp-board-projects-heading, .dsh-wp-board-progress-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.dsh-wp-board-projects-heading { align-items: center; min-height: 28px; padding: 10px 12px 6px; }
.dsh-wp-board-index-heading { padding: 0; }
.dsh-wp-board-projects-heading h3 {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  color: var(--board-secondary);
}
.dsh-wp-board-progress h4 {
  margin: 0;
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
}
.dsh-wp-board-project-list {
  overflow: auto;
  list-style: none;
  padding: 2px 8px 12px;
  margin: 0;
}
.dsh-wp-board-project-list li + li { margin-top: 2px; }
.dsh-wp-board-project-list button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 34px;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  text-align: start;
  cursor: pointer;
}
.dsh-wp-board-project-list button:hover:not(:disabled) { background: var(--board-hover); }
.dsh-wp-board-project-list button[aria-pressed="true"] {
  background: var(--board-card);
  border-color: var(--board-card-border);
  box-shadow: var(--board-card-shadow);
}
.dsh-wp-board-project-list button:disabled { cursor: default; }
.dsh-wp-board-project-list button[data-subdirectory] { padding-inline-start: 10px; }
.dsh-wp-board-bind-prompt { display: grid; gap: 8px; min-width: 0; max-width: 560px; }
.dsh-wp-board-bind-prompt > p { margin: 0; color: var(--board-secondary); font-size: 13px; line-height: 20px; overflow-wrap: anywhere; }
.dsh-wp-board-bind-prompt > .dsh-wp-board-project-list { padding: 0; }
.dsh-wp-board-project-options [role="option"] + [role="option"] { text-indent: 8px; }
.dsh-wp-board-project-list svg, .dsh-wp-board-project-identity svg { flex: none; }
.dsh-wp-board-project-label { display: grid; gap: 2px; flex: 1; min-width: 0; }
.dsh-wp-board-project-name {
  display: block;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsh-wp-board-project-name-text {
  display: inline-block;
  will-change: transform;
}
.dsh-wp-board-project-name[data-marquee="true"] {
  text-overflow: clip;
  mask-image: linear-gradient(to right, #000 0%, #000 88%, transparent 100%);
  -webkit-mask-image: linear-gradient(to right, #000 0%, #000 88%, transparent 100%);
}
.dsh-wp-board-project-name[data-marquee="true"] .dsh-wp-board-project-name-text {
  animation: dsh-wp-marquee var(--marquee-duration, 3.2s) ease-in-out infinite alternate;
}
@keyframes dsh-wp-marquee {
  0%, 15% { transform: translateX(0); }
  85%, 100% { transform: translateX(var(--marquee-shift, 0px)); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-wp-board-project-name[data-marquee="true"] .dsh-wp-board-project-name-text { animation: none; }
}
.dsh-wp-board-project-list button[aria-pressed="true"] .dsh-wp-board-project-name { font-weight: 500; }
.dsh-wp-board-meta { color: var(--board-secondary); font-size: 12px; line-height: 18px; }
.dsh-wp-board-ratio { flex: none; font-variant-numeric: tabular-nums; }
.dsh-wp-board-project-picker { display: none; }
.dsh-wp-board-content {
  container: workplace-content / inline-size;
  flex: 1;
  overflow: auto;
  min-width: 0;
  min-height: 0;
  scroll-padding-block-start: 56px;
  background: var(--board-canvas);
}
.dsh-wp-board-inner { width: min(100%, calc(var(--board-max) + var(--board-pad) * 2)); padding-inline: var(--board-pad); }
.dsh-wp-board-project-header {
  position: sticky;
  inset-block-start: 0;
  z-index: 2;
  background: var(--board-canvas);
}
.dsh-wp-board-project-intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
  min-height: 42px;
  padding-block: 10px 0;
}
.dsh-wp-board-project-identity { display: flex; align-items: center; gap: 8px; flex: 1 1 200px; min-width: 0; }
.dsh-wp-board-project-identity > div { min-width: 0; }
.dsh-wp-board-project-intro h3 {
  margin: 0;
  font-size: 17px;
  line-height: 24px;
  font-weight: 500;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}
.dsh-wp-board-project-intro p { margin: 1px 0 0; font-size: 12px; line-height: 16px; color: var(--board-secondary); }
.dsh-wp-board-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.dsh-wp-board-actions > button { max-width: 100%; }
.dsh-wp-board-project-body { display: grid; gap: 12px; align-content: start; padding-block: 12px 20px; }
.dsh-wp-work-tabs {
  margin-block-start: 0;
  position: relative;
  display: flex;
  gap: 18px;
  flex: 1;
  min-width: 0;
  border-bottom: 0;
  overflow-x: auto;
  scrollbar-width: thin;
}
.dsh-wp-work-tabs > button {
  min-height: 34px;
  flex: none;
  padding: 0 0 1px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--board-secondary);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-wp-work-tabs > button:hover, .dsh-wp-work-tabs > button[aria-current] { color: var(--dsw-alias-label-primary); }
.dsh-wp-work-tabs > button[aria-current] { font-weight: 500; }
.dsh-wp-work-tabs:not([data-indicator]) > button[aria-current] { border-bottom-color: var(--dsw-alias-label-primary); }
.dsh-wp-work-tabs > button:focus-visible { outline-offset: -2px; }
.dsh-wp-work-tab-indicator {
  position: absolute;
  inset-block-end: 0;
  inset-inline-start: 0;
  height: 2px;
  background: var(--dsw-alias-label-primary);
  pointer-events: none;
}
.dsh-wp-work-tab-indicator[data-animated="true"] {
  transition: transform 200ms cubic-bezier(0.2, 0, 0, 1), width 200ms cubic-bezier(0.2, 0, 0, 1);
}
@media (prefers-reduced-motion: reduce) {
  .dsh-wp-work-tab-indicator[data-animated="true"] { transition: none; }
}
.dsh-wp-board-layout.dsh-wp-board-single { grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
.dsh-wp-board-projects > .dsh-wp-board-form { margin: 0 16px 16px; }
.dsh-wp-work-action-row { display: flex; align-items: center; gap: 8px; }
.dsh-wp-work-action-row > .dsh-wp-work-entry { flex: 1; min-width: 0; }
.dsh-wp-main-files.dsh-wp-tab { max-width: none; height: auto; overflow: visible; }
.dsh-wp-main-files[data-dsh-workplace-tab] :is(.dsh-wp-files-toolbar, .dsh-wp-tab-tree, .dsh-wp-files-search-results) { padding-inline: 0; }
.dsh-wp-main-files[data-dsh-workplace-tab] :is(.dsh-wp-tab-tree, .dsh-wp-files-search-results) { overflow: visible; scrollbar-gutter: auto; }
.dsh-wp-main-files .dsh-wp-files-toolbar { background: transparent; padding-block: 0 8px; }
.dsh-wp-main-files[data-dsh-workplace-tab] :is(.dsh-wp-tree-row, .dsh-wp-files-search-row) { margin-inline: 0; }
.dsh-wp-main-files .dsh-wp-file-line { display: flex; align-items: center; gap: 4px; border-radius: 6px; }
.dsh-wp-main-files .dsh-wp-file-line:hover { background: var(--board-hover); }
.dsh-wp-main-files[data-dsh-workplace-tab] .dsh-wp-file-line > :is(.dsh-wp-tree-row, .dsh-wp-files-search-row) { flex: 1; }
.dsh-wp-main-files[data-dsh-workplace-tab] .dsh-wp-tree-row { min-height: 28px; font-size: 13px; }
.dsh-wp-main-files .dsh-wp-file-more { flex: none; opacity: 0; }
.dsh-wp-main-files :is(.dsh-wp-file-line:hover, .dsh-wp-file-line:focus-within) .dsh-wp-file-more,
.dsh-wp-main-files .dsh-wp-file-more[aria-expanded="true"] { opacity: 1; }
@media (hover: none) { .dsh-wp-main-files .dsh-wp-file-more { opacity: 1; } }
.dsh-wp-file-meta {
  display: flex;
  flex: none;
  align-items: center;
  gap: 10px;
  color: var(--board-secondary);
  font-size: 12px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.dsh-wp-file-meta time { min-width: 82px; text-align: end; }
.dsh-wp-file-size { min-width: 52px; text-align: end; }
/* DSH 4.0：主 Rail 由工作台内框提供，内容按语义分组。 */
.dsh-wp-work-stack { display: grid; gap: 12px; min-width: 0; }
.dsh-wp-work-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.dsh-wp-work-section { min-width: 0; }
.dsh-wp-work-section > header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.dsh-wp-work-section > header + * { margin-block-start: 10px; }
.dsh-wp-work-summaries > .dsh-wp-work-section, .dsh-wp-work-lead {
  padding: 12px;
  border: 1px solid var(--board-divider);
  border-radius: 12px;
}
.dsh-wp-work-lead, .dsh-wp-work-dispatch-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}
.dsh-wp-work-lead-copy { display: grid; flex: 1 1 180px; min-width: 0; gap: 4px; }
.dsh-wp-work-lead h4 { margin: 0; font-size: 14px; line-height: 22px; font-weight: 500; overflow-wrap: anywhere; }
.dsh-wp-work-lead-meta, .dsh-wp-work-dispatch-meta, .dsh-wp-work-artifacts {
  display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px;
}
.dsh-wp-work-lead-control { display: grid; gap: 8px; }
.dsh-wp-work-dispatches { display: grid; gap: 8px; }
.dsh-wp-work-history > summary { padding-block: 8px; color: var(--board-secondary); cursor: pointer; }
.dsh-wp-work-dispatch { display: grid; gap: 4px; padding-block: 8px; }
.dsh-wp-work-dispatch-row { min-height: 32px; }
.dsh-wp-work-dispatch-title { display: flex; flex: 1 1 140px; align-items: center; gap: 8px; min-width: 0; }
.dsh-wp-work-dispatch-title button { overflow-wrap: anywhere; }
.dsh-wp-work-runtime { flex: none; }
.dsh-wp-work-dispatch-actions { margin-inline-start: auto; }
.dsh-wp-work-dispatch-actions:empty { display: none; }
.dsh-wp-work-callback {
  margin: 0; color: var(--board-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.dsh-wp-work-artifacts > button { min-width: 0; max-width: 100%; height: auto; white-space: normal; overflow-wrap: anywhere; }
.dsh-wp-work-artifacts > button > span { min-width: 0; white-space: normal; }
.dsh-wp-work-lead-meta > :first-child { border-radius: 999px; }
@container workplace-content (max-width: 640px) {
  .dsh-wp-work-columns { grid-template-columns: minmax(0, 1fr); }
}
.dsh-wp-dialog-header:has(+ .dsh-wp-dialog-picking) { min-height: 60px; padding-block: 16px; border-bottom: 1px solid var(--plugin-divider, var(--dsw-alias-line-tertiary)); }
.dsh-wp-dialog-orchestration:not([hidden]) { margin-block-end: 24px; }
.dsh-wp-dialog-skill-section { min-width: 0; }
.dsh-wp-orchestration { display: grid; min-width: 0; gap: 16px; container-type: inline-size; }
.dsh-wp-orchestration h4, .dsh-wp-dialog-profile > h4, .dsh-wp-dialog-skill-section h4 {
  margin: 0; font-size: 14px; line-height: 22px; font-weight: 500;
}
.dsh-wp-dialog-profile > h4 { margin-block-end: 16px; }
.dsh-wp-dialog-skill-section { margin-block-start: 8px; }
.dsh-wp-orchestration-form {
  --board-canvas: var(--dsw-alias-bg-layer-2);
  --board-edge: var(--dsw-alias-settings-card-stroke);
  --board-divider: var(--board-edge);
  --board-hover: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-orchestration-checks { display: flex; flex-wrap: wrap; gap: 4px 16px; }
.dsh-wp-orchestration-routes { display: grid; gap: 8px; }
.dsh-wp-orchestration-routes h5 { margin: 0; font-size: 14px; line-height: 20px; font-weight: 500; }
.dsh-wp-orchestration-routes p { margin: 0; }
.dsh-wp-orchestration-route { display: grid; gap: 4px; min-width: 0; padding: 0; margin: 0; border: 0; }
.dsh-wp-orchestration-route legend { padding: 0; font-size: 13px; font-weight: 500; }
.dsh-wp-orchestration-route > div { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.dsh-wp-orchestration-route label { display: grid; gap: 4px; min-width: 0; font-size: 12px; }
@container (max-width: 440px) {
  .dsh-wp-orchestration-route > div { grid-template-columns: minmax(0, 1fr); }
}
.dsh-wp-work-section h4, .dsh-wp-work-edit h4 { margin: 0; font-size: 13px; line-height: 18px; font-weight: 500; }
.dsh-wp-work-entry {
  display: flex;
  align-items: center;
  min-height: 40px;
  width: 100%;
  gap: 8px;
  padding: 6px 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: start;
}
button.dsh-wp-work-entry {
  cursor: pointer;
  padding: 6px 8px;
  margin-inline: -8px;
  width: calc(100% + 16px);
  border-radius: 8px;
  transition: background 0.12s ease;
}
button.dsh-wp-work-entry:hover { background: var(--board-hover); }
.dsh-wp-work-action-row > button.dsh-wp-work-entry {
  padding: 6px 0;
  margin-inline: 0;
  width: 100%;
  background: transparent;
}
.dsh-wp-work-entry svg { flex: none; color: var(--board-secondary); }
.dsh-wp-work-entry-copy { display: grid; flex: 1; min-width: 0; gap: 1px; overflow-wrap: anywhere; }
.dsh-wp-work-entry-title {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
}
.dsh-wp-work-entry-badge { margin-inline-start: 0; }
.dsh-wp-work-entry-copy small { color: var(--board-secondary); font-size: 11px; line-height: 16px; }
.dsh-wp-work-empty { margin: 0; padding-block: 4px; color: var(--board-secondary); font-size: 13px; line-height: 18px; }
.dsh-wp-work-lead-sub { padding-left: 23px; font-size: 12px; line-height: 16px; color: var(--board-secondary); }
.dsh-wp-work-pending-check { width: 15px; height: 15px; margin: 0; flex: none; accent-color: var(--dsw-alias-state-business-primary, #4D6BFE); cursor: pointer; }
.dsh-wp-work-lead-slot { flex: 0 0 16px; width: 16px; height: 20px; display: inline-flex; align-items: center; justify-content: center; }
.dsh-wp-work-lead-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--board-state, var(--board-secondary)); }
.dsh-wp-work-pending-title {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  text-align: start;
  overflow-wrap: anywhere;
}
button.dsh-wp-work-pending-title { cursor: pointer; }
.dsh-wp-work-pending-title[data-done="true"] { color: var(--board-secondary); text-decoration: line-through; }
.dsh-wp-work-pending-full {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-wp-work-pending-full[data-done="true"] { color: var(--board-secondary); text-decoration: line-through; }
.dsh-wp-work-pending-list { display: grid; gap: 0; }
.dsh-wp-work-pending-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 8px;
  margin-inline: -8px;
  border-radius: 8px;
  min-width: 0;
}
.dsh-wp-work-pending-item + .dsh-wp-work-pending-item {
  border-top: 1px solid var(--border-card, var(--board-card-border));
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}
.dsh-wp-work-pending-item:hover { background: var(--board-hover); }
.dsh-wp-work-pending-item .dsh-wp-work-pending-check { margin-top: 2.5px; }
.dsh-wp-work-pending-copy { flex: 1; min-width: 0; display: grid; gap: 3px; }
.dsh-wp-work-section-head-actions { display: inline-flex; align-items: center; gap: 2px; flex: none; }
.dsh-wp-work-task-actions { margin-block-start: 4px; }
.dsh-wp-work-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; }
.dsh-wp-work-search {
  flex: 1 1 176px;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-inline: 10px;
  min-height: 32px;
  height: 32px;
  border: 1px solid var(--board-card-border);
  border-radius: 8px;
  background: var(--board-card);
  color: var(--board-secondary);
  font-size: 13px;
}
.dsh-wp-work-search svg { flex: none; }
.dsh-wp-work-search input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; }
.dsh-wp-work-search:focus-within { outline: 2px solid var(--dsw-alias-focus-ring, var(--dsw-alias-state-business-primary)); }
.dsh-wp-work-search input:focus-visible { outline: none; }
.dsh-wp-work-scope { display: flex; flex-wrap: wrap; gap: 4px 16px; }
.dsh-wp-work-scope > button, .dsh-wp-work-quiet {
  min-height: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  cursor: pointer;
}
.dsh-wp-work-quiet {
  font-size: 13px;
  white-space: nowrap;
  padding: 2px 6px;
  margin-inline: -6px;
  border-radius: 6px;
  transition: background 0.12s ease, color 0.12s ease;
}
.dsh-wp-work-scope > button { color: var(--board-secondary); }
.dsh-wp-work-scope > button:hover, .dsh-wp-work-scope > button[aria-pressed="true"] { color: var(--dsw-alias-label-primary); }
.dsh-wp-work-quiet[aria-pressed="true"] { font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsh-wp-work-quiet:hover:not(:disabled) { background: var(--board-well); color: var(--dsw-alias-label-primary); }
.dsh-wp-work-quiet:disabled { opacity: .48; cursor: default; }
.dsh-wp-work-calendar-page { display: grid; gap: 16px; }
.dsh-wp-work-calendar {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0;
  border: 1px solid var(--board-divider);
  border-radius: 12px;
  overflow: hidden;
}
.dsh-wp-work-calendar .dsh-wp-work-weekday {
  padding: 6px 4px;
  border-bottom: 1px solid var(--board-divider);
  text-align: center;
  color: var(--board-secondary);
  font-size: 12px;
}
.dsh-wp-work-calendar > button {
  display: grid;
  align-content: start;
  gap: 4px;
  min-width: 0;
  min-height: 76px;
  padding: 6px 8px;
  border: none;
  border-right: 1px solid var(--board-divider);
  border-bottom: 1px solid var(--board-divider);
  border-radius: 0;
  color: inherit;
  background: transparent;
  font: inherit;
  font-variant-numeric: tabular-nums;
  text-align: start;
  cursor: pointer;
}
.dsh-wp-work-calendar > button:nth-child(7n) { border-right: none; }
.dsh-wp-work-calendar > button:nth-last-child(-n+7) { border-bottom: none; }
.dsh-wp-work-calendar > button:hover { background: var(--board-hover); }
.dsh-wp-work-calendar > button[data-outside] { color: var(--board-secondary); }
.dsh-wp-work-calendar > button[aria-current] { box-shadow: inset 0 0 0 1px var(--board-edge); font-weight: 500; }
.dsh-wp-work-calendar > button[aria-pressed="true"] { background: var(--board-selected); }
.dsh-wp-work-calendar-event, .dsh-wp-work-calendar-count {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 16px;
}
.dsh-wp-work-calendar-event {
  padding-inline: 4px;
  border-radius: 999px;
  background: var(--board-hover);
}
.dsh-wp-work-calendar-count { color: var(--board-secondary); padding-inline: 4px; }
.dsh-wp-work-edit label, .dsh-wp-work-sync label { display: grid; min-width: 0; gap: 4px; }
.dsh-wp-work-date-trigger { display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; }
.dsh-wp-work-date-cell { display: flex; align-items: center; }
.dsh-wp-work-date-cell .dsh-wp-work-date-inline {
  padding: 2px 6px;
  margin-inline: -6px;
  border-radius: 6px;
  border: 0;
  background: none;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease;
}
.dsh-wp-work-date-cell[data-empty="true"] .dsh-wp-work-date-inline { color: var(--board-secondary); }
.dsh-wp-work-date-cell .dsh-wp-work-date-inline:hover:not(:disabled) { background: var(--board-well); color: var(--dsw-alias-label-primary); }
.dsh-wp-work-date-cell .dsh-wp-work-date-inline:disabled { cursor: default; opacity: .5; }
.dsh-wp-work-date-picker {
  z-index: 2147483646;
  width: 248px;
  box-sizing: border-box;
  padding: 8px;
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.12));
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-alias-shadow-m, 0 12px 32px rgba(15, 23, 42, 0.14));
}
.dsh-wp-work-date-picker :is(header, footer) { display: flex; justify-content: space-between; align-items: center; gap: 4px; }
.dsh-wp-work-date-picker header button { width: 28px; min-width: 28px; height: 28px; padding: 0; }
.dsh-wp-work-date-picker footer button { flex: 1; }
.dsh-wp-work-date-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; margin-block: 8px; text-align: center; }
.dsh-wp-work-date-grid span { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-wp-work-date-grid button {
  height: 30px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 12px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.dsh-wp-work-date-grid button[data-outside] { color: var(--dsw-alias-label-secondary); }
.dsh-wp-work-date-grid button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-wp-work-date-grid button[aria-current]:not([aria-pressed="true"]) { border-color: var(--dsw-alias-border-l2); }
.dsh-wp-work-date-grid button[aria-pressed="true"] { background: var(--dsw-alias-interactive-bg-active); }
.dsh-wp-work-date-picker button:focus-visible { outline: 2px solid var(--dsw-alias-focus-ring, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }
.dsh-wp-board-progress {
  display: grid;
  gap: 8px;
  padding-block: 8px 4px;
}
.dsh-wp-board-progress-heading > span { color: var(--board-secondary); font-size: 13px; font-variant-numeric: tabular-nums; }
.dsh-wp-board-progress-heading strong { color: var(--dsw-alias-label-primary); font-weight: 500; }
.dsh-wp-board-progress progress {
  appearance: none;
  display: block;
  width: 100%;
  height: 5px;
  border: 0;
  overflow: hidden;
  border-radius: 999px;
  background: var(--board-well);
}
.dsh-wp-board-progress progress::-webkit-progress-bar { background: var(--board-well); }
.dsh-wp-board-progress progress::-webkit-progress-value { background: var(--dsw-alias-state-success-primary); border-radius: 999px; }
.dsh-wp-board-progress-meta { display: flex; flex-wrap: wrap; gap: 8px 16px; }
.dsh-wp-board [data-task-state="todo"] { --board-state: var(--dsw-alias-state-idle-primary); }
.dsh-wp-board [data-task-state="active"] { --board-state: var(--dsw-alias-state-business-primary); }
.dsh-wp-board [data-task-state="review"] { --board-state: var(--dsw-alias-state-warn-primary); }
.dsh-wp-board [data-task-state="done"] { --board-state: var(--dsw-alias-state-success-primary); }
.dsh-wp-board-project-review, .dsh-wp-board-progress-meta > span { display: inline-flex; align-items: center; gap: 6px; }
.dsh-wp-board-project-review::before, .dsh-wp-board-progress-meta > span::before, .dsh-wp-board-state::before {
  content: '';
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--board-state, var(--board-secondary));
}
.dsh-wp-board-lead, .dsh-wp-board-form {
  border: 1px solid var(--board-divider);
  border-radius: 12px;
  padding: 12px;
}
.dsh-wp-board-lead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 16px;
  background: var(--board-canvas);
}
.dsh-wp-board-lead-copy { display: grid; gap: 4px; flex: 1 1 164px; min-width: 0; }
.dsh-wp-board-lead-copy .dsh-wp-board-meta { word-break: keep-all; overflow-wrap: anywhere; }
.dsh-wp-board-lead-copy button { display: inline-flex; gap: 8px; align-items: center; justify-self: start; }
.dsh-wp-board-lead-copy svg { flex: none; color: var(--board-secondary); }
.dsh-wp-board-unset { color: var(--board-secondary); }
.dsh-wp-board-form { display: grid; gap: 16px; }
.dsh-wp-board-fields { display: grid; gap: 12px; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
.dsh-wp-board-fields > label, .dsh-wp-board-field { display: grid; gap: 4px; min-width: 0; }
.dsh-wp-board-check { display: inline-flex; align-items: center; gap: 8px; width: fit-content; min-height: 32px; }
.dsh-wp-board-check input { width: 16px; height: 16px; margin: 0; }
.dsh-wp-board-roles { display: flex; flex-wrap: wrap; gap: 4px 16px; min-width: 0; margin: 0; padding: 4px 12px; border: 1px solid var(--board-divider); border-radius: 12px; }
.dsh-wp-board-form-actions { justify-content: flex-end; }
.dsh-wp-board-empty {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 8px;
  min-height: 148px;
  padding: 24px 16px;
  color: var(--board-secondary);
  text-align: center;
  overflow-wrap: anywhere;
}
.dsh-wp-board-empty p { margin: 0; }
.dsh-wp-board > .dsh-wp-board-empty { flex: 1; }
.dsh-wp-board-notice { margin: 0; padding: 12px; border: 1px solid var(--board-divider); border-radius: 12px; color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }
.dsh-wp-board-table-scroll { overflow-x: auto; margin-inline: -8px; }
.dsh-wp-board-table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; text-align: start; }
.dsh-wp-board-table :is(th, td) { padding: 8px 8px; overflow-wrap: anywhere; }
.dsh-wp-board-table :is(th, td):first-child { padding-inline-start: 8px; }
.dsh-wp-board-table :is(th, td):last-child { padding-inline-end: 8px; }
.dsh-wp-board-table th { color: var(--board-secondary); font-size: 13px; line-height: 18px; font-weight: 500; text-align: start; border-bottom: 1px solid var(--board-edge); }
.dsh-wp-board-table .dsh-wp-board-model-column { width: 20%; color: var(--board-secondary); }
.dsh-wp-board-table .dsh-wp-board-state-column { width: 120px; }
.dsh-wp-board-table .dsh-wp-board-due-column { width: 112px; font-variant-numeric: tabular-nums; }
.dsh-wp-board-table .dsh-wp-board-sync-column { width: 88px; }
.dsh-wp-work-sync-target { display: block; }
.dsh-wp-board-table td { height: 42px; padding: 6px 8px; font-size: 13px; transition: background 0.12s ease; }
.dsh-wp-board-table tbody td:first-child { border-radius: 8px 0 0 8px; }
.dsh-wp-board-table tbody td:last-child { border-radius: 0 8px 8px 0; }
.dsh-wp-board-table tbody tr:hover > td { background: var(--board-hover); }
.dsh-wp-board-task, .dsh-wp-board-task-name {
  display: inline-block;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 400;
  line-height: 20px;
  text-align: start;
  overflow-wrap: anywhere;
}
.dsh-wp-board-task { border-radius: 4px; cursor: pointer; }
.dsh-wp-board-task-meta { margin-top: 2px; }
.dsh-wp-board-task-error { margin-top: 4px; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; }
.dsh-wp-board-model-inline, .dsh-wp-board-due-inline { display: none; }
.dsh-wp-board-state { position: relative; }
.dsh-wp-board-state::before { position: absolute; inset-inline-start: 12px; top: 50%; transform: translateY(-50%); pointer-events: none; z-index: 1; }
.dsh-wp-board-state-select { padding-left: 26px !important; padding-inline-start: 26px !important; }
.dsh-wp-board-state-label { padding-inline-start: 26px; }
.dsh-wp-board-state-label { display: block; padding-block: 8px; font-size: 13px; }
@container workplace-overview (width < 680px) {
  .dsh-wp-board-layout { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .dsh-wp-board-projects { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 16px; border-inline-end: 0; border-bottom: 1px solid var(--board-divider); }
  .dsh-wp-board-projects-heading { flex: none; padding: 0; }
  .dsh-wp-board-projects > .dsh-wp-board-form { flex: 1 0 100%; margin: 8px 0; }
  .dsh-wp-board-project-list:not(.dsh-wp-board-project-index) { display: none; }
  .dsh-wp-board-project-picker { display: block; flex: 1; min-width: 0; }
  .dsh-wp-board-content { scroll-padding-block-start: 0; }
  .dsh-wp-board-project-header { position: static; }
  .dsh-wp-work-tabs > button { min-height: 40px; }
}
@container workplace-content (width < 560px) {
  .dsh-wp-board-table .dsh-wp-board-model-column { display: none; }
  .dsh-wp-board-model-inline { display: inline; }
}
@container workplace-content (width < 460px) {
  .dsh-wp-board-table .dsh-wp-board-due-column { display: none; }
  .dsh-wp-board-due-inline { display: block; }
  .dsh-wp-board-table .dsh-wp-board-sync-column { width: 64px; }
  .dsh-wp-file-meta { flex-direction: column; align-items: end; gap: 0; }
}
@container workplace-overview (width < 425px) {
  .dsh-wp-board-project-identity { flex-basis: 100%; }
  .dsh-wp-work-calendar > button { padding-inline: 2px; }
  .dsh-wp-board-fields { grid-template-columns: minmax(0, 1fr); }
}
.dsh-wp-split-header {
  box-sizing: border-box;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 60px;
  padding-inline: max(16px, var(--dsh-frame-leading-clearance, 0px)) 16px;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-split-header .dsh-wp-split-back {
  flex: none;
  width: 32px;
  height: 32px;
  padding: 0;
  border-radius: 12px;
}
.dsh-wp-split-header h2 {
  min-width: 0;
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 两个工作区入口共用内容宽度、选择器和页签。 */
.dsh-wp-board .dsh-wp-board-inner { margin-inline: auto; }
.dsh-wp-split-header.dsh-wp-board-header {
  justify-content: space-between;
  background: var(--board-canvas);
  min-height: 40px;
  height: 44px;
  padding: 0 var(--board-gutter);
  border-bottom: 0;
}
.dsh-wp-board :is(.dsh-wp-board-project-drawer, .dsh-wp-board-register-bar) {
  padding-inline: var(--board-gutter);
}
.dsh-wp-board .dsh-wp-board-crumb-ws {
  margin-inline-start: -8px;
  max-width: min(180px, 28cqw);
  font-size: 14px;
  font-weight: 400;
}
.dsh-wp-board .dsh-wp-board-crumb-project-wrap {
  flex-shrink: 0;
  max-width: calc(100% - min(180px, 28cqw) - 14px);
}
.dsh-wp-board .dsh-wp-board-crumb-project {
  height: 32px;
  font-size: 16px;
  line-height: 22px;
}
.dsh-wp-board .dsh-wp-board-crumb-project > svg:last-child {
  width: 14px;
  height: 14px;
  color: var(--board-secondary);
}
.dsh-wp-board .dsh-wp-board-project-menu { width: min(340px, 100cqw - min(180px, 28cqw) - 60px); }
.dsh-wp-board .dsh-wp-board-header-actions { gap: 4px; }
.dsh-wp-board .dsh-wp-board-header-actions .dsh-wp-board-more {
  width: 28px;
  height: 28px;
  min-width: 0;
  padding: 0;
  color: var(--board-secondary);
}
.dsh-wp-board .dsh-wp-board-header-actions svg { width: 16px; height: 16px; }
.dsh-wp-board .dsh-wp-work-tabs {
  gap: 36px;
  box-shadow: inset 0 -1px var(--board-card-border);
}
.dsh-wp-board .dsh-wp-work-tabs > button { min-height: 44px; font-size: 14px; }
.dsh-wp-board-command-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
@container workplace-overview (max-width: 640px) {
  .dsh-wp-board .dsh-wp-work-tabs { gap: 28px; }
}
@container workplace-overview (max-width: 420px) {
  .dsh-wp-board .dsh-wp-work-tabs { gap: 20px; }
}
.dsh-wp-split-header.dsh-wp-board-header h2 {
  flex: 1;
  font-size: 16px;
  line-height: 22px;
  font-weight: 500;
  letter-spacing: -0.01em;
}
.dsh-wp-split-body {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  min-width: 0;
  min-height: 0;
  flex: 1;
}
.dsh-wp-split-pane {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding-inline: 12px;
}
.dsh-wp-split-pane + .dsh-wp-split-pane {
  border-inline-start: 1px solid var(--dsw-alias-border-l2);
}
/* 每栏工具条：会话下拉 + 新对话 + 全屏（可选的交接到对侧）恒为一横排。
   flex:1 + min-width:0 让下拉吃掉剩余宽度，按钮组用 flex:none 不被压扁。 */
.dsh-wp-split-toolbar {
  box-sizing: border-box;
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 4px 8px;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
}
.dsh-wp-split-select {
  box-sizing: border-box;
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-split-action {
  box-sizing: border-box;
  flex: none;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-wp-split-action:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-split-action:disabled {
  cursor: default;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-split-icon-btn {
  box-sizing: border-box;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
}
.dsh-wp-split-icon-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-split-icon-btn:disabled {
  cursor: default;
  opacity: .5;
}
.dsh-wp-split-error {
  flex: none;
  padding: 8px 4px 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-state-error-primary);
}
/* 右栏空白新建态：单会话开双列时的引导，不画卡片不叠阴影。 */
.dsh-wp-split-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 0;
  padding: 24px 16px;
  text-align: center;
}
.dsh-wp-split-empty-title {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-split-empty-note {
  margin: 0;
  max-width: 280px;
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-split-empty-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}
/* 一级入口「双列对话」：与 + 新建会话 同高（28px）并排，图标 14px 留 6px 间隙。 */
.dsh-wp-board-split {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 12px;
  line-height: 18px;
}
/* 「会话」页每行的「右栏对照」：紧凑次级动作，不与主按钮抢视觉重量。 */
.dsh-wp-work-compare,
.dsh-wp-work-handoff {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--board-card-border, var(--dsw-alias-border-l2));
  border-radius: 6px;
  background: var(--board-card, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-wp-work-compare:hover:not(:disabled),
.dsh-wp-work-handoff:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-work-compare:disabled,
.dsh-wp-work-handoff:disabled {
  opacity: 0.48;
  cursor: default;
}
.dsh-wp-split-select:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-split-options [role="option"] {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsh-wp-split-options [role="option"]:hover:not([aria-selected="true"]) {
  background: var(--dsw-alias-interactive-bg-hover) !important;
}
.dsh-wp-split-chat {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}
.dsh-wp-split-chat > [data-conversation-content] {
  height: 100%;
  min-width: 0;
}
.dsh-wp-handoff-modal {
  box-sizing: border-box;
  width: min(440px, calc(100vw - 32px));
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
  box-shadow: var(--dsw-elevation-modal, 0 12px 32px rgba(0, 0, 0, 0.16));
}
.dsh-wp-handoff-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dsh-wp-handoff-title {
  margin: 0;
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-handoff-note {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-handoff-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-handoff-field input[type="text"],
.dsh-wp-handoff-field textarea {
  box-sizing: border-box;
  width: 100%;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-handoff-field input[type="text"]:focus-visible,
.dsh-wp-handoff-field textarea:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}
.dsh-wp-handoff-field textarea {
  min-height: 68px;
  resize: vertical;
}
.dsh-wp-handoff-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 2px;
}
.dsh-wp-handoff-check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: fit-content;
  min-height: 22px;
  margin: 0;
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  user-select: none;
}
.dsh-wp-handoff-check input[type="checkbox"] {
  width: 14px;
  height: 14px;
  margin: 0;
  flex: none;
  accent-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-label-primary));
  cursor: pointer;
}
.dsh-wp-handoff-error {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-state-error-primary, var(--dsw-alias-state-error, #d93025));
}
.dsh-wp-handoff-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 4px;
}
.dsh-wp-dispatch-op-btn {
  height: 26px;
  padding: 0 8px;
  font-size: 12px;
  line-height: 18px;
  border-radius: 6px;
}
/* 文件夹会话：单一标题区分隔线，正文与控件共享 16px 主布局线。 */
[data-dsh-workplace-tab] .dsh-wp-folder-sessions {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
}
.dsh-wp-folder-sessions-header {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-2) var(--page-gutter);
  border-bottom: 1px solid var(--plugin-edge);
}
.dsh-wp-folder-sessions-header > div { min-width: 0; }
.dsh-wp-folder-sessions-header h2 {
  font-size: 16px;
  line-height: 22px;
  font-weight: 500;
  margin: 0;
}
.dsh-wp-folder-sessions-header p {
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-wp-folder-sessions-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-2) var(--page-gutter);
  overflow: auto;
}
.dsh-wp-folder-sessions-tools, .dsh-wp-folder-sessions-form form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
[data-dsh-workplace-tab] .dsh-wp-folder-sessions-tools .dsh-wp-folder-session-create {
  height: 24px;
  min-height: 24px;
  padding: 0 6px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 18px;
}
.dsh-wp-folder-sessions-form {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-folder-sessions-form form { width: 100%; }
.dsh-wp-folder-sessions-form :is(input, select) {
  flex: 1 1 156px;
  min-width: 0;
  max-width: 100%;
  height: 28px;
  padding: 0 var(--space-2);
  border: 1px solid var(--plugin-edge);
  border-radius: 8px;
  background: var(--dsw-alias-bg-primary);
  color: inherit;
  font: inherit;
}
.dsh-wp-folder-sessions-meta {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-wp-folder-sessions-error {
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.dsh-wp-folder-session-list {
  padding: 0;
  margin: 0;
  list-style: none;
}
.dsh-wp-folder-session-list li {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  min-height: var(--object-row);
  margin-inline: calc(-1 * var(--space-2));
  padding-inline: var(--space-2);
  border-radius: 8px;
}
.dsh-wp-folder-session-list li:hover,
.dsh-wp-folder-session-list li:focus-within { background: var(--plugin-interactive-hover); }
.dsh-wp-folder-session-list li[data-current] { background: var(--plugin-interactive-selected); }
.dsh-wp-folder-session-title {
  flex: 1;
  min-width: 0;
  align-self: stretch;
  border: none;
  padding: 0;
  background: transparent;
  color: inherit;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
  cursor: pointer;
}
.dsh-wp-folder-session-list .dsh-wp-tab-icon-btn { flex: none; }
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-status {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  padding: var(--space-2) var(--space-3);
  margin: 0 var(--page-gutter) var(--space-3);
  overflow-wrap: anywhere;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-refresh-spinning svg {
  animation: dsh-wp-refresh-spin .5s linear infinite;
}
@keyframes dsh-wp-refresh-spin {to {
  transform: rotate(360deg);
} }
/* 刷新闪烁只改透明度，不动布局与文字坐标（2.0 §2.4）。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-tree-flash {
  animation: dsh-wp-tree-flash .5s ease-out;
}
@keyframes dsh-wp-tree-flash {from {
  opacity: .55;
} }
@media (prefers-reduced-motion: reduce) {:is(.dsh-wp-refresh-spinning svg, .dsh-wp-tree-flash) {
  animation: none;
} }
/* 宿主 Files 标题栏入口维持宿主尺寸；胶囊图标继承文件图标原色。 */
.dsh-wp-files-entry {
  display: contents;
}
.dsh-wp-files-tool {
  width: 28px;
  height: 28px;
  padding: 4px;
  border: none;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  font: inherit;
}
.dsh-wp-files-tool svg {
  width: 16px;
  height: 16px;
}
.dsh-wp-files-tool:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-files-tool:focus-visible {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
.dsh-wp-orchestration-builtin {
  display: grid;
  gap: 4px;
  padding: 10px 12px;
  border: 0;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
}
/* 主工作台：微灰画布 + 纯白卡片层级 + 语义状态胶囊 + 居中模态弹窗 */
.dsh-wp-board .dsh-wp-board-crumb-project > svg,
.dsh-wp-board .dsh-wp-board-drawer-card svg,
.dsh-wp-board .dsh-wp-board-project-list button > svg,
.dsh-wp-board .dsh-wp-board-project-identity > svg,
.dsh-wp-board .dsh-wp-main-files .dsh-wp-tree-dir > .dsh-wp-tree-icon > svg {
  filter: saturate(0.45) brightness(0.95);
}
.dsh-wp-work-section {
  background: var(--board-card, var(--dsw-alias-bg-layer-1, #ffffff));
  border: 1px solid var(--board-card-border, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08)));
  border-radius: 10px;
  padding: 12px 14px;
  box-shadow: none;
}
.dsh-wp-work-sessions-list {
  margin-top: 10px;
  display: grid;
  gap: 0;
}
.dsh-wp-work-sessions-list .dsh-wp-work-action-row {
  padding: 0 8px;
  margin-inline: -8px;
  gap: 6px;
  border-radius: 8px;
  transition: background 0.12s ease;
}
.dsh-wp-work-sessions-list .dsh-wp-work-action-row + .dsh-wp-work-action-row {
  border-top: 1px solid var(--board-card-border);
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}
.dsh-wp-work-sessions-list .dsh-wp-work-action-row:hover,
.dsh-wp-work-sessions-list .dsh-wp-work-action-row:focus-within {
  background: var(--board-hover);
}
.dsh-wp-work-sessions-list .dsh-wp-work-compare,
.dsh-wp-work-sessions-list .dsh-wp-work-handoff,
.dsh-wp-work-sessions-list .dsh-wp-work-entry-arrow {
  opacity: 0;
  transition: opacity 0.12s ease;
}
.dsh-wp-work-sessions-list .dsh-wp-board-more {
  opacity: 0.45;
  transition: opacity 0.12s ease;
}
.dsh-wp-work-sessions-list :is(.dsh-wp-work-action-row:hover, .dsh-wp-work-action-row:focus-within) :is(.dsh-wp-work-compare, .dsh-wp-work-handoff, .dsh-wp-work-entry-arrow, .dsh-wp-board-more) {
  opacity: 1;
}
@media (hover: none) {
  .dsh-wp-work-sessions-list :is(.dsh-wp-work-compare, .dsh-wp-work-handoff, .dsh-wp-work-entry-arrow, .dsh-wp-board-more) {
    opacity: 1;
  }
}
.dsh-wp-work-lead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #18181b) 4%, var(--dsw-alias-bg-layer-1, #ffffff));
  border: 1px solid transparent;
  border-radius: 10px;
  padding: 10px 14px;
  box-shadow: none;
}
.dsh-wp-work-lead-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-wp-work-lead-control {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex: none;
}
.dsh-wp-mode-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--board-card-border, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1)));
  background: var(--board-well, var(--dsw-alias-bg-layer-2, #f3f4f6));
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background .15s ease, border-color .15s ease, color .15s ease;
}
.dsh-wp-mode-pill:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-mode-pill[data-lead-mode="lead"] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 10%, transparent);
  color: var(--dsw-alias-state-business-primary, #4D6BFE);
}
.dsh-wp-mode-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: currentColor;
}
.dsh-wp-work-dispatches {
  display: grid;
  gap: 0;
}
.dsh-wp-work-dispatch {
  display: grid;
  gap: 5px;
  padding: 9px 8px;
  margin-inline: -8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  transition: background .15s ease;
}
.dsh-wp-work-dispatch + .dsh-wp-work-dispatch {
  border-top: 1px solid var(--board-card-border, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07)));
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}
.dsh-wp-work-dispatch:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.025));
}
.dsh-wp-work-dispatch-row {
  min-height: 26px;
  gap: 6px 10px;
}
.dsh-wp-work-dispatch-title button {
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-work-carrier {
  font-size: 11px;
  color: var(--board-secondary);
  opacity: 0.85;
}
.dsh-wp-dispatch-accept-btn {
  color: #15803d;
  border-color: rgba(21, 128, 61, 0.28);
  background: rgba(34, 197, 94, 0.09);
}
.dsh-wp-dispatch-accept-btn:hover:not(:disabled) {
  background: rgba(34, 197, 94, 0.16);
  border-color: rgba(21, 128, 61, 0.42);
}
.dsh-wp-state-pill {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
  color: var(--board-secondary);
}
.dsh-wp-state-pill[data-task-state="active"] {
  color: var(--dsw-alias-state-business-primary, #4D6BFE);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 10%, transparent);
  border-color: transparent;
}
.dsh-wp-state-pill[data-task-state="review"] {
  color: #b45309;
  background: rgba(245, 158, 11, 0.14);
  border-color: transparent;
}
.dsh-wp-state-pill[data-task-state="done"] {
  color: #15803d;
  background: rgba(34, 197, 94, 0.13);
  border-color: transparent;
}
/* 待答复是「整条流水线卡在律师身上」的状态，用琥珀色与运行中的蓝区分；色值走警告 Token。 */
.dsh-wp-state-pill[data-task-state="waiting"] {
  color: var(--dsw-alias-state-warning-primary, #b45309);
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 18%, transparent);
  border-color: transparent;
}
.dsh-wp-state-pill[data-task-state="blocked"],
.dsh-wp-state-pill[data-task-state="interrupted"],
.dsh-wp-state-pill[data-task-state="cancelled"] {
  color: var(--board-secondary);
  background: var(--dsw-alias-bg-layer-2, #f2f3f5);
  border-color: transparent;
}
/* 交付版本沿用原批次徽标，批次号移至任务类型提示。 */
.dsh-wp-run-badge {
  flex: none;
  font-size: 11px;
  line-height: 16px;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--board-well);
  color: var(--board-secondary);
  font-family: ui-monospace, monospace;
}
.dsh-wp-work-question {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 26%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 7%, transparent);
}
.dsh-wp-work-question-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-wp-work-question-text {
  margin: 0;
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.dsh-wp-work-question-options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dsh-wp-work-question-options > button {
  min-height: 26px;
  max-width: 100%;
  padding: 2px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 18px;
  white-space: normal;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.dsh-wp-work-question-options > button:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-work-question-reply {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-wp-work-question-reply > input {
  flex: 1 1 180px;
  min-width: 0;
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
}
.dsh-wp-work-file-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-height: 24px;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid var(--board-card-border, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.09)));
  background: var(--board-surface, var(--dsw-alias-bg-layer-1, #ffffff));
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 16px;
  cursor: pointer;
}
.dsh-wp-work-file-chip:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  border-color: var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.16));
}
.dsh-wp-work-file-chip-icon { flex: none; color: var(--board-secondary); }
.dsh-wp-work-schedule-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}
.dsh-wp-work-calendar-card {
  display: grid;
  gap: 10px;
}
.dsh-wp-work-calendar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-wp-work-calendar-nav {
  display: flex;
  align-items: center;
  gap: 10px;
}
.dsh-wp-work-calendar-nav-group {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  padding: 2px;
  border-radius: 7px;
  background: var(--board-well);
}
.dsh-wp-work-calendar-nav-btn {
  height: 24px !important;
  min-height: 24px !important;
  padding: 0 8px !important;
  border-radius: 5px !important;
  font-size: 12px !important;
}
.dsh-wp-work-calendar-day {
  display: grid;
  gap: 6px;
  padding-top: 10px;
  border-top: 1px solid var(--board-card-border, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07)));
}
.dsh-wp-work-calendar-day h5 {
  margin: 0;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-work-calendar {
  border-color: var(--board-card-border);
  border-radius: 8px;
}
.dsh-wp-work-calendar > button {
  min-height: 42px;
  padding: 5px 6px;
  font-size: 12px;
  gap: 3px;
}
.dsh-wp-work-calendar > button[data-outside] {
  opacity: 0.42;
}
.dsh-wp-work-calendar-daynum {
  display: inline-block;
  font-size: 12px;
  line-height: 16px;
}
.dsh-wp-work-calendar > button[aria-current="date"] {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 14%, var(--board-card));
  color: var(--dsw-alias-state-business-primary, #4D6BFE);
  font-weight: 500;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 28%, transparent);
}
.dsh-wp-work-calendar > button[aria-current="date"]:hover {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 19%, var(--board-card));
}
.dsh-wp-work-calendar > button[aria-current="date"][aria-pressed="true"] {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 18%, var(--board-card));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 42%, transparent);
}
.dsh-wp-work-calendar > button[aria-current="date"] .dsh-wp-work-calendar-event {
  color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--board-card) 82%, transparent);
}
.dsh-wp-work-calendar > button[aria-pressed="true"]:not([aria-current="date"]) {
  background: var(--board-well);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-label-primary, #18181b) 18%, transparent);
}
.dsh-wp-work-calendar-event {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--board-well);
  font-size: 11px;
  line-height: 15px;
}
.dsh-wp-board-state-column {
  min-width: 120px;
}
.dsh-wp-board-state-select {
  min-width: 108px;
}
.dsh-wp-work-scope {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 32px;
  padding: 2px;
  border-radius: 8px;
  background: var(--board-well);
}
.dsh-wp-work-scope > button {
  height: 28px;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 18px;
  color: var(--board-secondary);
  text-decoration: none !important;
}
.dsh-wp-work-scope > button[aria-pressed="true"] {
  background: var(--board-card);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}
.dsh-wp-work-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(2px);
}
.dsh-wp-work-modal-backdrop > .dsh-wp-board-form,
.dsh-wp-work-modal-card {
  width: min(500px, 100%);
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 20px 22px;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.16);
}
/* 管理工作区：macOS 设置风（微灰画布 + 纯白分组卡片 + 分段控件 + 品牌蓝 Switch） */
.dsh-wp-dialog-body:not(.dsh-wp-dialog-picking) {
  background: var(--dsw-alias-bg-layer-2, #f4f5f7);
}
.dsh-wp-settings-stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 18px;
}
.dsh-wp-settings-group {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 8px;
}
.dsh-wp-settings-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 2px;
  min-height: 28px;
  min-width: 0;
}
.dsh-wp-settings-group-head h4,
.dsh-wp-dialog-body .dsh-wp-dialog-profile > h4,
.dsh-wp-dialog-body .dsh-wp-dialog-skill-section h4 {
  margin: 0;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-dialog-body .dsh-wp-dialog-profile > h4 {
  padding: 0 2px;
  margin-block-end: 8px;
}
.dsh-wp-dialog-body .dsh-wp-dialog-skill-section h4 {
  padding: 0 2px;
}
/* 方案 B：管理工作区内的 Profile 卡片统一为外置分组标题 + 纯白无横线卡片 */
.dsh-wp-dialog-body .wsp7k_card:has(> .wsp7k_cardHead) {
  background: transparent;
  border: 0;
  padding: 0;
  border-radius: 0;
  display: grid;
  gap: 8px;
}
.dsh-wp-dialog-body .wsp7k_card:has(> .wsp7k_cardHead) > .wsp7k_cardHead {
  padding: 0 2px;
  border-bottom: 0;
  min-height: 20px;
}
.dsh-wp-dialog-body .wsp7k_card:has(> .wsp7k_cardHead) > .wsp7k_cardHead .wsp7k_cardTitle {
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-dialog-body .wsp7k_card:has(> .wsp7k_cardHead) > .wsp7k_cardBody {
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07));
  border-radius: 12px;
  padding: 16px 18px;
}
.dsh-wp-dialog-body .wsp7k_card:not(:has(> .wsp7k_cardHead)) {
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07));
  border-radius: 12px;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.dsh-wp-dialog-body .wsp7k_cardBody {
  min-width: 0;
}
.dsh-wp-settings-card {
  display: grid;
  gap: 12px;
  padding: 16px 18px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
}
.dsh-wp-settings-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.dsh-wp-settings-card-head h4 {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-settings-divider {
  height: 1px;
  background: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.06));
}
.dsh-wp-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 16px;
}
.dsh-wp-settings-row-copy {
  display: grid;
  gap: 2px;
  flex: 1 1 200px;
  min-width: 0;
}
.dsh-wp-settings-row-label {
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-settings-row-desc {
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-settings-control-fit {
  flex: 0 1 260px;
  min-width: 180px;
}
.dsh-wp-settings-group-body {
  display: grid;
  gap: 10px;
}
.dsh-wp-settings-archive {
  display: grid;
  gap: 8px;
  justify-items: start;
}
.dsh-wp-settings-empty-inline {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-wp-settings-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}
.dsh-wp-segmented {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, 0.07));
  border: 0;
}
.dsh-wp-segmented-item {
  height: 28px;
  padding: 0 12px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background .15s ease, color .15s ease, box-shadow .15s ease;
}
.dsh-wp-segmented-item:hover:not(:disabled):not([aria-pressed="true"]) {
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-segmented-item[aria-pressed="true"] {
  background: var(--dsw-alias-label-primary, #18181b);
  color: var(--dsw-alias-bg-layer-1, #ffffff);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.14);
  cursor: default;
}
.dsh-wp-orchestration-rule-list {
  display: grid;
  gap: 0;
}
.dsh-wp-orchestration-rule-card {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 12px 0;
  border: 0;
  background: transparent;
}
.dsh-wp-orchestration-rule-card + .dsh-wp-orchestration-rule-card {
  border-top: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07));
}
.dsh-wp-orchestration-rule-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dsh-wp-orchestration-scenario {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.12));
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
}
.dsh-wp-orchestration-rule-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}
.dsh-wp-orchestration .dsh-wp-board-select {
  height: 34px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.12));
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1, #ffffff);
}
.dsh-wp-dialog-add-compact {
  height: 28px !important;
  min-height: 28px !important;
  padding: 0 10px !important;
  font-size: 12px !important;
  border-radius: 8px !important;
}
.dsh-wp-subagent-add-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.14));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  cursor: pointer;
}
.dsh-wp-subagent-add-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-subagent-add-btn:disabled { opacity: .48; cursor: default; }
.dsh-wp-dialog-body .wsp7k_card:not(:has(> .wsp7k_cardHead)) > .wsp7k_cardBody {
  padding: 4px 18px !important;
  min-width: 0;
}
.dsh-wp-dialog-body .wsp7k_subCard {
  border: 0 !important;
  border-radius: 0 !important;
  padding: 12px 0 !important;
  background: transparent !important;
}
.dsh-wp-dialog-body .wsp7k_subCard + .wsp7k_subCard {
  border-top: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07)) !important;
}
.dsh-wp-dialog-body .wsp7k_toggleSwitch {
  width: 34px !important;
  height: 20px !important;
  border: 0 !important;
  background: var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.18)) !important;
  transition: background .18s ease !important;
}
.dsh-wp-dialog-body .wsp7k_toggleSwitch[aria-checked="true"] {
  background: var(--dsw-alias-label-primary, #18181b) !important;
}
.dsh-wp-dialog-body .wsp7k_toggleSwitch::after {
  width: 16px !important;
  height: 16px !important;
  background: var(--dsw-alias-bg-layer-1, #ffffff) !important;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2) !important;
  transition: transform .18s ease !important;
}
.dsh-wp-dialog-body .wsp7k_toggleSwitch[aria-checked="true"]::after {
  transform: translateX(14px) !important;
}
.dsh-wp-dialog-tabs {
  position: relative;
}
.dsh-wp-dialog-tabs[data-indicator="ready"] [role="tab"][aria-selected="true"]::after {
  opacity: 0 !important;
}
.dsh-wp-dialog-tab-indicator {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 2px;
  border-radius: 999px;
  background: var(--dsw-alias-label-primary, #18181b);
  pointer-events: none;
}
.dsh-wp-dialog-tab-indicator[data-animated="true"] {
  transition: transform .22s cubic-bezier(.2, .8, .2, 1), width .22s cubic-bezier(.2, .8, .2, 1);
}
@media (prefers-reduced-motion: reduce) {
  .dsh-wp-dialog-tab-indicator { transition: none !important; }
}
/* 会话面板「新建与接续」分栏（方案 2A）：全部类名走 dsh-wp-sp-* 作用域，
   不覆盖宿主 .panel 或 [data-session-panel-row] 全局样式；行本体继承宿主原生行几何。 */
.dsh-wp-sp-root {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.dsh-wp-sp-segment {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px;
  box-sizing: border-box;
  height: 28px;
  padding: 2px;
  margin: 2px 6px 6px;
  border-radius: 8px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.06));
}
.dsh-wp-sp-seg-btn {
  height: 24px;
  min-width: 0;
  border: 0;
  border-radius: 6px;
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.dsh-wp-sp-seg-btn[aria-pressed="true"] {
  background: var(--dsw-alias-label-primary);
  color: var(--dsw-alias-label-primary-foreground, #ffffff);
}
.dsh-wp-sp-seg-btn:disabled { opacity: 0.5; cursor: default; }
.dsh-wp-sp-seg-btn:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color); outline-offset: -2px; }
.dsh-wp-sp-info {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex: none;
  border-radius: 50%;
  font-size: 12px;
  line-height: 14px;
  font-weight: 400;
}
.dsh-wp-sp-group {
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  color: var(--dsw-alias-label-tertiary);
  padding: 6px 8px 2px;
}
.dsh-wp-sp-row { min-width: 0; }
.dsh-wp-sp-body:disabled { cursor: default; }
.dsh-wp-sp-disabled { opacity: 0.45; }
.dsh-wp-sp-trailing {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
  max-width: 96px;
  min-width: 0;
}
.dsh-wp-sp-trailing-text {
  display: block;
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-wp-sp-quota {
  font-size: 11px;
  line-height: 15px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-wp-sp-quota[data-tone="low"] {
  color: var(--dsw-alias-state-warning-primary, #b45309);
}
.dsh-wp-sp-quota[data-tone="critical"] {
  color: var(--dsw-alias-state-error-primary, #dc2626);
}
.dsh-wp-sp-chevron { flex: none; color: var(--dsw-alias-label-tertiary); font-size: 14px; line-height: 14px; }
.dsh-wp-sp-expand {
  position: relative;
  z-index: 1;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-xs);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font-size: 14px;
  line-height: 14px;
  cursor: pointer;
}
.dsh-wp-sp-expand[aria-expanded="true"] { transform: rotate(90deg); }
.dsh-wp-sp-expand:focus-visible { outline-offset: -2px; }
.dsh-wp-sp-expand:disabled { opacity: 0.45; cursor: default; }
.dsh-wp-sp-models {
  display: flex;
  flex-direction: column;
  padding-left: 24px;
  padding-bottom: 2px;
}
.dsh-wp-sp-model {
  display: flex;
  align-items: center;
  height: 26px;
  min-width: 0;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  text-align: start;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-wp-sp-model:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-wp-sp-model:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color); outline-offset: -2px; }
.dsh-wp-sp-model:disabled { opacity: 0.45; cursor: default; }
.dsh-wp-sp-error {
  margin: 4px 8px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-state-error-primary, var(--dsw-alias-state-error, #d93025));
}
.dsh-wp-sp-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 28px;
  margin-top: 6px;
  padding: 6px 8px 0;
  border-top: 1px solid var(--dsw-alias-border-l2);
}
.dsh-wp-sp-footer > button {
  border: 0;
  background: transparent;
  padding: 2px 4px;
  border-radius: 6px;
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dsh-wp-sp-footer > button:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
.dsh-wp-sp-footer > button:disabled { opacity: 0.45; cursor: default; }
.dsh-wp-sp-footer > button:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color); outline-offset: -2px; }
.dsh-wp-sp-note {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 4px 8px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-sp-link {
  border: 0;
  background: transparent;
  padding: 2px 4px;
  border-radius: 6px;
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary);
  text-decoration: underline;
  cursor: pointer;
}
.dsh-wp-sp-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(2px);
}
.dsh-wp-sp-modal-backdrop > .dsh-wp-handoff-modal { position: relative; z-index: 2147483000; }

`

/** Inject the styles once; a repeated call is a no-op. */
export function injectStyles(): () => void {
  if (typeof document === 'undefined') return () => {}
  if (document.querySelector(`style[data-plugin-css="${TAG_ID}"]`) !== null) return () => {}
  const tag = document.createElement('style')
  // Own the tag under the product's own bookkeeping rule.
  //
  // The 0.2.0-rc.1 client module kernel claims every UNTAGGED `<style>` element
  // when a module materializes (`claimStyles` in
  // `@deepseek-ai/dsh-client-modules/lib/client.js` stamps it with that module's
  // id) and then deletes `style[data-plugin=<id>]` whenever that module is
  // replaced, invalidated or pruned (`removeOwnedStyles`, called from
  // `replace()` / `reconcile()` / `prune()` and from `materialize()`'s error
  // path). `data-plugin-css` is only the inventory LABEL the kernel reads back
  // (`el.getAttribute("data-plugin-css") ?? id`) — it confers no ownership.
  //
  // This sheet is injected from `apply()`, i.e. AFTER this plugin's module was
  // materialized, so it stayed untagged and was adopted by whichever module
  // materialized next; when that unrelated module was pruned or replaced the
  // sheet went with it, leaving the pane mounted but unstyled (measured
  // 2026-09-29: raw UA buttons, default 16px text, no 38px toolbar). Stamping
  // our own id keeps the sheet out of every foreign inventory — the same thing
  // the profile's other two style-injecting plugins do
  // (`dsh-workspace-profile`, `dsh-markdown-editor`).
  tag.dataset.plugin = TAG_ID
  tag.dataset.pluginCss = TAG_ID
  tag.textContent = CSS
  document.head.appendChild(tag)
  return () => {
    tag.remove()
  }
}
