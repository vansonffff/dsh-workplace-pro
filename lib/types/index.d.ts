import type { Context } from '@deepseek-ai/cordis';
import Schema from '@deepseek-ai/schemastery';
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
/**
 * Row configuration.
 *
 * - `enabled` — the whole-plugin switch; off withdraws both halves while the
 *   stored configuration stays put. Non-volatile: flipping it remounts the
 *   plugin fiber.
 * - `features.profile` / `features.multiProject` — the per-half switches.
 *   VOLATILE on purpose: a volatile edit commits into the running fiber and
 *   fires `loader/volatile-update` instead of remounting it, so the plugin
 *   settings switches take effect without a restart. The dsh-settings write
 *   face (`mutate`) only accepts volatile paths, which is the same reason.
 * - `document` — the Workspace Composition policy document (volatile),
 *   inherited from dsh-workspace-profile. The settings namespace is the row
 *   id (`workplace-pro`); the install migration carries the old row's
 *   document over.
 */
export declare const Config: Schema<Schemastery.ObjectS<NoInfer<{
    /** Whether the plugin activates at all. */
    enabled: Schema<boolean, boolean, "defined">;
    /** Per-half runtime switches (volatile: applied live, no remount). */
    features: Schema<Schemastery.ObjectS<NoInfer<{
        /** Workspace Composition: prompt sections, workspace skill listing, subagent tool/commands, dialog tabs 2-4. */
        profile: Schema<boolean, boolean, "volatile-defined">;
        /** Multi-root sharing: routes, add_dir, /adddir, seam, fs grant, reminder, 目录 tab. */
        multiProject: Schema<boolean, boolean, "volatile-defined">;
        /** Magpie MCP gateway channel for Dida sync (volatile, default on). */
        magpieGateway: Schema<boolean, boolean, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        /** Workspace Composition: prompt sections, workspace skill listing, subagent tool/commands, dialog tabs 2-4. */
        profile: Schema<boolean, boolean, "volatile-defined">;
        /** Multi-root sharing: routes, add_dir, /adddir, seam, fs grant, reminder, 目录 tab. */
        multiProject: Schema<boolean, boolean, "volatile-defined">;
        /** Magpie MCP gateway channel for Dida sync (volatile, default on). */
        magpieGateway: Schema<boolean, boolean, "volatile-defined">;
    }>>, "plain">;
    /** Workspace policy document (volatile), served through dsh-settings. */
    document: Schema<any, any, "volatile">;
}>>, Schemastery.ObjectT<NoInfer<{
    /** Whether the plugin activates at all. */
    enabled: Schema<boolean, boolean, "defined">;
    /** Per-half runtime switches (volatile: applied live, no remount). */
    features: Schema<Schemastery.ObjectS<NoInfer<{
        /** Workspace Composition: prompt sections, workspace skill listing, subagent tool/commands, dialog tabs 2-4. */
        profile: Schema<boolean, boolean, "volatile-defined">;
        /** Multi-root sharing: routes, add_dir, /adddir, seam, fs grant, reminder, 目录 tab. */
        multiProject: Schema<boolean, boolean, "volatile-defined">;
        /** Magpie MCP gateway channel for Dida sync (volatile, default on). */
        magpieGateway: Schema<boolean, boolean, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        /** Workspace Composition: prompt sections, workspace skill listing, subagent tool/commands, dialog tabs 2-4. */
        profile: Schema<boolean, boolean, "volatile-defined">;
        /** Multi-root sharing: routes, add_dir, /adddir, seam, fs grant, reminder, 目录 tab. */
        multiProject: Schema<boolean, boolean, "volatile-defined">;
        /** Magpie MCP gateway channel for Dida sync (volatile, default on). */
        magpieGateway: Schema<boolean, boolean, "volatile-defined">;
    }>>, "plain">;
    /** Workspace policy document (volatile), served through dsh-settings. */
    document: Schema<any, any, "volatile">;
}>>, "plain">;
/** Structural mirror of the workspace registry (see dirs-store.ts). */
declare module '@deepseek-ai/cordis' {
    interface Context {
        workspaceRegistry: WorkspaceRegistryFace;
    }
}
/**
 * Plugin body: mount the always-on profile host, then apply the feature
 * flags — initially from the row config, later from `loader/volatile-update`
 * (the dsh-settings write face commits volatile edits into the running fiber
 * and emits that event).
 *
 * The flags are read through the volatile refs of the resolved config: a
 * volatile commit writes through the ref, so `get()` keeps answering the
 * current value and the handler never needs a second source.
 * @param ctx - the host cordis context.
 * @param config - the row configuration (validated against {@link Config}).
 */
export declare function apply(ctx: Context, config?: any): void;
