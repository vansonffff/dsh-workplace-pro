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
.dsh-cxp-module-settings {color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px;display:flex;flex-direction:column;gap:16px;padding:16px;border:0.5px solid var(--dsw-alias-settings-card-stroke);border-radius:12px;background:var(--dsw-alias-settings-card-fill);}
.dsh-cxp-module-settings h4 {font:inherit;font-weight:500;margin:0;}
.dsh-cxp-module-settings-row {display:flex;align-items:center;gap:16px;min-height:48px;}
.dsh-cxp-module-settings-row>div {flex:1;min-width:0;}
.dsh-cxp-module-settings p {margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px;}

/* 按 DSH-PLUGIN-DESIGN-SYSTEM 2.0 统一语义，Canvas 交由宿主。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) *,
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) *::before {
  box-sizing: border-box;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(button, input) {
  font: inherit;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(button, input, [role="button"]):focus-visible {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) button:disabled {
  opacity: .4;
  cursor: default;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog]) :is(.dsh-cxp-tab-error, .dsh-cxp-panel-error, .dsh-cxp-files-status-fail) {
  color: var(--dsw-alias-state-error-primary);
  border: 1px solid var(--plugin-edge);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
/* 注入宿主工作区菜单的行：取值逐条对齐宿主 Menu.item，插进去与原生行等高。 */
[data-dsh-codex-project-menu-actions] .dsh-cxp-menu-item {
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
[data-dsh-codex-project-menu-actions] .dsh-cxp-menu-item:hover:not(:disabled),
[data-dsh-codex-project-menu-actions] .dsh-cxp-menu-item:focus-visible:not(:disabled) {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-menu-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-menu-icon, var(--dsw-alias-label-tertiary));
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-menu-icon svg {
  width: 14px;
  height: 14px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-menu-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 管理工作区：主目录一个 Surface，附加目录采用连续 ObjectRow。 */
[data-dsh-codex-project-dialog].dsh-cxp-dialog-overlay {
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
[data-dsh-codex-project-dialog] .dsh-cxp-dialog {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-4) var(--page-gutter) 0;
  flex: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-headtext {
  display: flex;
  flex-direction: column;
  gap: 4px; /* Title → Context: 4px (Design System §0.3) */
  min-width: 0;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-title {
  /* Page Title (Design System §0.2): the dialog is the page. */
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
  min-width: 0;
  overflow-wrap: anywhere;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-context {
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
[data-dsh-codex-project-dialog] .dsh-cxp-dialog-tabs {
  flex: none;
  margin-top: 8px;
  padding: 0 var(--page-gutter);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-gutter: stable;
  padding: 16px var(--page-gutter) var(--page-gutter);
}
[data-dsh-codex-project-dialog] .dsh-cxp-dialog-picking {
  display: flex;
}
[data-dsh-codex-project-dialog] .dsh-cxp-dialog-picking .dsh-cxp-folder-picker-list {
  flex: 1 1 160px;
  min-height: 80px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-section {
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
  margin: var(--space-1) 0 0;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-primary-directory {
  background: var(--plugin-surface-subtle);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
}
/* ObjectRow 序列：行内文字落 Content Rail，Surface 只向外扩。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-rows {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-row {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-row:hover {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-root-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-root-label {
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-root-path {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-dialog-empty, .dsh-cxp-dialog-hint, .dsh-cxp-folder-picker-hint, .dsh-cxp-tab-hint) {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-empty {
  padding: var(--space-4) 0;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-add {
  align-self: flex-start;
  min-height: 40px;
  border-radius: var(--radius-md);
}
/* Icon Button（2.0 §12.5）：28px，与宿主 Modal 的关闭键同尺寸。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-icon-btn, .dsh-cxp-tab-icon-btn) {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-icon-btn, .dsh-cxp-tab-icon-btn) svg {
  width: 16px;
  height: 16px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-icon-btn, .dsh-cxp-tab-icon-btn):hover:not(:disabled) {
  background: var(--plugin-interactive-hover);
  color: var(--dsw-alias-label-primary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-icon-btn, .dsh-cxp-tab-icon-btn):active:not(:disabled) {
  background: var(--plugin-interactive-active);
}
/* 目录选择器共用于弹窗与侧栏。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-height: 0;
  flex: 1;
}
[data-dsh-codex-project-tab] > .dsh-cxp-folder-picker {
  overflow-y: auto;
  overflow-x: hidden;
  padding: var(--space-4) var(--page-gutter);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-path {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--plugin-surface-subtle);
  min-width: 0;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-path svg {
  flex: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-crumb {
  min-width: 0;
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-label {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-jump {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
/* Standard Control（2.0 §12.1）：36px / 14px / 12px radius。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-input {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-busy {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-list {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-row {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-row > svg {
  flex: none;
  width: var(--leading-size);
  height: 16px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-row:hover:not(:disabled) {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-row:active:not(:disabled) {
  background: var(--plugin-interactive-active);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--plugin-edge);
  flex: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-hint {
  flex-basis: 100%;
}
/* Primary Action（2.0 §12.2）：40px，与弹窗内的主操作同高。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-confirm {
  min-height: 40px;
  border-radius: var(--radius-md);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog]) .dsh-cxp-folder-picker-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
/* Object List：搜索独占一行，QuietAction 独立排列，320px 不挤压输入。 */
[data-dsh-codex-project-tab] {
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
.dsh-cxp-files-toolbar {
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
.dsh-cxp-files-tools {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search:focus-within {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
/* 窄面板（≤300px）：只收搜索框自己的内部留白（省 12px），把宽度让给四个操作键，
   仍不换行、不动 Page Rail。 */
@container (max-width: 300px) {
  .dsh-cxp-files-search {
    gap: var(--space-1);
    padding: 0 var(--space-2);
  }
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search > svg {
  flex: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-input {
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
[data-dsh-codex-project-tab] .dsh-cxp-files-search-input:focus-visible {
  outline: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-spin {
  flex: none;
  font-size: 12px;
  line-height: 18px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tab-tree, .dsh-cxp-files-search-results) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-gutter: stable;
  padding: var(--space-1) var(--page-gutter) var(--space-4);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-results {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
/* Nav Row：30px（贴齐宿主 Files 面板），Surface 向外扩 8px，文字仍落 Content Rail。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-row, .dsh-cxp-files-search-row) {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-row {
  flex: none;
  min-height: var(--object-row);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-row, .dsh-cxp-files-search-row):hover {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-row, .dsh-cxp-files-search-row):active {
  background: var(--plugin-interactive-active);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-row, .dsh-cxp-files-search-row)[aria-pressed="true"] {
  background: var(--plugin-interactive-selected);
  font-weight: 500;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-tree-missing {
  cursor: default;
  color: var(--dsw-alias-label-secondary);
}
/* Leading Rail（2.0 §4.6）：固定 20px 前导列 + 12px 间距。树行与搜索结果行共用。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-icon, .dsh-cxp-leading) {
  flex: none;
  width: var(--leading-size);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-label-tertiary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-name, .dsh-cxp-files-search-name) {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-name {
  display: flex;
  flex-direction: column;
  text-align: left;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-title {
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-path {
  font-size: 12px;
  line-height: 18px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-tree-symlink {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-row-copied {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-note, .dsh-cxp-tab-note) {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  padding: var(--space-3) 0;
  overflow-wrap: anywhere;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-status {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  padding: var(--space-2) var(--space-3);
  margin: 0 var(--page-gutter) var(--space-3);
  overflow-wrap: anywhere;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-refresh-spinning svg {
  animation: dsh-cxp-refresh-spin .5s linear infinite;
}
@keyframes dsh-cxp-refresh-spin {to {
  transform: rotate(360deg);
} }
/* 刷新闪烁只改透明度，不动布局与文字坐标（2.0 §2.4）。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-tree-flash {
  animation: dsh-cxp-tree-flash .5s ease-out;
}
@keyframes dsh-cxp-tree-flash {from {
  opacity: .55;
} }
@media (prefers-reduced-motion: reduce) {:is(.dsh-cxp-refresh-spinning svg, .dsh-cxp-tree-flash) {
  animation: none;
} }
/* 宿主 Files 标题栏入口维持宿主尺寸；胶囊图标继承文件图标原色。 */
.dsh-cxp-files-entry {
  display: contents;
}
.dsh-cxp-files-tool {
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
.dsh-cxp-files-tool svg {
  width: 16px;
  height: 16px;
}
.dsh-cxp-files-tool:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-cxp-files-tool:focus-visible {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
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
