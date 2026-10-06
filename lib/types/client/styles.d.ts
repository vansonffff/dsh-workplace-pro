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
/** Inject the styles once; a repeated call is a no-op. */
export declare function injectStyles(): () => void;
