import type { Context } from '@deepseek-ai/cordis';
import { type CalendarInspection } from './project-calendar-sync.ts';
import { type DidaInspection } from './project-dida-sync.ts';
declare const CLIS: readonly [{
    readonly id: "codex";
    readonly displayName: "Codex";
    readonly providerId: "codex-runtime";
    readonly binary: "codex";
}, {
    readonly id: "agy";
    readonly displayName: "AGY";
    readonly providerId: "agy-runtime";
    readonly binary: "agy";
}, {
    readonly id: "workbuddy";
    readonly displayName: "WorkBuddy";
    readonly providerId: "workbuddy-runtime";
    readonly binary: "codebuddy";
}];
type Cli = typeof CLIS[number];
type PathSource = 'PATH' | 'fallback';
type ReadStatus = 'ok' | 'missing' | 'error';
type ModelProvider = {
    id: string;
    name: string;
    modelCount: number;
};
export interface CliInspection {
    id: Cli['id'];
    displayName: string;
    providerId: Cli['providerId'];
    binaryNames: string[];
    localStatus: 'found' | 'missing' | 'timeout' | 'error';
    executablePath?: string;
    pathSource?: PathSource;
    version?: string;
    localError?: string;
    bridgeStatus: 'registered' | 'unregistered';
    bridgeModelCount: number;
    subagentRegistered: boolean;
}
export interface EnvironmentSnapshot {
    checkedAt: string;
    pluginVersion: string;
    platform: {
        os: NodeJS.Platform;
        arch: string;
        nodeVersion: string;
        timeZone: string;
    };
    dataPathOverridden: boolean;
    host: {
        modelStatus: ReadStatus;
        modelsAvailable: boolean;
        nativeModelCount: number;
        providerCount: number;
        modelCount: number;
        providers: ModelProvider[];
        subagentStatus: ReadStatus;
        subagentsAvailable: boolean;
        spawnProvider: boolean;
        subagentProviders: string[];
    };
    clis: CliInspection[];
    integrations: {
        dida: DidaInspection;
        appleCalendar: CalendarInspection;
    };
}
interface ProbeDependencies {
    platform: NodeJS.Platform;
    env: Partial<Record<'PATH' | 'PATHEXT' | 'APPDATA' | 'LOCALAPPDATA' | 'DSH_WORKPLACE_PRO_CONFIG' | 'DSH_CODEX_PROJECT_CONFIG', string>>;
    home: string;
    isExecutable(path: string, requireExecuteBit: boolean): Promise<boolean>;
    runVersion(path: string): Promise<{
        stdout: string;
        stderr: string;
    }>;
    now(): number;
    magpieGatewayEnabled(): boolean;
}
export type EnvironmentTestTarget = 'dida' | 'calendar';
export interface EnvironmentTestResult {
    ok: boolean;
    target: EnvironmentTestTarget;
    message: string;
    count?: number;
}
export declare function createEnvironmentProbe(ctx: Context, overrides?: Partial<ProbeDependencies>): (refresh?: boolean) => Promise<EnvironmentSnapshot>;
/** 按需只读连通测试：滴答清单走 list_projects，日历走 listCalendars，绝不执行写操作。 */
export declare function createEnvironmentTester(ctx: Context, options?: {
    magpieGatewayEnabled?: () => boolean;
}): (target: EnvironmentTestTarget) => Promise<EnvironmentTestResult>;
/** 诊断随插件本身挂卸，两个模块开关只撤销各自的注册。 */
export declare function mountEnvironmentHttp(ctx: Context, options?: {
    magpieGatewayEnabled?: () => boolean;
}): void;
export {};
