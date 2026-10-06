/**
 * dsh-workplace-pro client half (merged 2026-10).
 *
 * Always-on:
 * - the profile client runtime (the `workspaceProfile` Remote namespace +
 *   locale dictionaries) — the manage dialog reads feature flags and stored
 *   configuration through it even with a feature off;
 * - the 管理工作区 / 打开本地目录 entries in the native workspace 「…」 menu
 *   (DOM-level injection, self-healing) — the ONE configuration entry point;
 * - the manage dialog itself: four tabs (目录 | 配置 | 技能 | 子智能体) plus
 *   the two module switches in its header `⋯` menu.
 *
 * Gated by the volatile `features` row config (read once at boot through
 * `features()`; live flips take a page reload to reach these static surfaces,
 * while the dialog itself and every host seam apply immediately):
 * - **profile on**: the `@子代理` mention source;
 * - **multiProject on**: the 项目文件夹 right-sidebar tab type + guide capsule,
 *   the Files header `⋯` entry, and the `@` project file source.
 *
 * The right sidebar is the product's: this plugin registers ONE **tab type**
 * (`ctx.sidebarRightTabs`) plus the body that type dispatches to (a keyed
 * `sidebar.right.pane.tab` slot), and navigates through the controller
 * (`ctx.sidebarRight`). Files are not previewed here — a row opens the file at
 * the product's own address and the product's preview tab owns the reading.
 *
 * Failure policy: mounting problems are logged, never thrown — an external
 * plugin must not take the GUI down. Slot bodies are wrapped in an error
 * boundary (`guarded`) because the slot runtime swallows render exceptions.
 * @module dsh-workplace-pro/client
 */
import type { Context } from './context.ts';
/**
 * Services required before mounting. `slots` / `sidebarRightTabs` /
 * `sidebarRight` are the product's composition and right-sidebar services;
 * `remote` / `locale` are what the profile half's runtime and panels read.
 */
export declare const inject: string[];
/**
 * Client plugin body.
 * @param ctx - the client cordis context (workspaces, slots, right sidebar, remote, locale).
 */
export declare function apply(ctx: Context): void;
