import type { Context } from '@deepseek-ai/cordis';
import '@deepseek-ai/dsh-tools';
import '@deepseek-ai/dsh-user-approval';
import type { WorkspaceRegistryFace } from './dirs-store.ts';
/** Plugin identity for cordis.yml rows. */
export declare const name = "dsh-workplace-pro";
/**
 * Services this row reads directly: the webserver route surface, the workspace
 * registry, and the approval seam. `tools` is deliberately NOT here — the
 * tool runtime is acquired through `ctx.inject(['tools'], …)` below, so a
 * composition without a tool runtime still gets the routes, the seam and the
 * fs patch instead of a permanently refused context (see AGENTS.md "工具与服务").
 */
export declare const inject: string[];
/** Structural mirror of the workspace registry (see dirs-store.ts). */
declare module '@deepseek-ai/cordis' {
    interface Context {
        workspaceRegistry: WorkspaceRegistryFace;
    }
}
/**
 * Plugin body: migrate legacy spaces once, serve the /codex-project/api
 * routes, refresh the session reminder (text-idempotent), register the
 * add-dir tool, and wrap the sandbox confine.
 * @param ctx - the host cordis context (webServer, sessions, workspaceRegistry, tools, approval).
 */
export declare function apply(ctx: Context): void;
