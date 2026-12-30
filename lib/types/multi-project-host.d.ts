import type { Context } from '@deepseek-ai/cordis';
/** A switchable plugin half. */
interface FeatureGate {
    setActive(active: boolean): void;
    isActive(): boolean;
}
export declare function mountMultiProjectHost(ctx: Context, options?: {
    magpieGatewayEnabled?: () => boolean;
}): FeatureGate;
export {};
