import type { Context } from '@deepseek-ai/cordis';
import '@deepseek-ai/dsh-tools';
import '@deepseek-ai/dsh-user-approval';
/** A switchable plugin half. */
interface FeatureGate {
    setActive(active: boolean): void;
    isActive(): boolean;
}
/**
 * The multi-root half, mountable and withdrawable as one unit. Every
 * registration it makes is collected and disposed on withdrawal, so the
 * volatile `features.multiProject` switch removes the routes, the tool, the
 * command, the seam, the fs grant, the reminder and the `workspaceDirs`
 * service together — and bringing them back is the same path as the first
 * mount.
 * @param ctx - the host cordis context (webServer, sessions, workspaceRegistry, tools, approval).
 */
export declare function mountMultiProjectHost(ctx: Context, options?: {
    magpieGatewayEnabled?: () => boolean;
}): FeatureGate;
export {};
