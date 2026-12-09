import type { EnvironmentSnapshot } from '../environment-probe.ts';
import { fetchEnvironment, testEnvironmentIntegration } from './api.ts';
import { type ModuleConfigForm } from './module-settings.tsx';
/**
 * 外部安装指引链接统一收口处。
 * `runtimeBridge` 待 dsh-runtime-bridge 公开建仓后填入真实仓库/Releases URL；留空时自动降级为纯文字步骤。
 */
export declare const GUIDE_LINKS: {
    readonly codex: "https://github.com/openai/codex";
    readonly agy: "";
    readonly workbuddy: "";
    readonly runtimeBridge: "https://github.com/vansonffff/dsh-runtime-bridge";
    readonly didaMcp: "https://dida365.com";
};
/** 路径中段截断：保留家目录缩写/盘符前缀与末尾两段；完整路径走 title 与键盘聚焦展开。 */
export declare function shortPath(path: string): string;
/** 生成不含任何本机路径、用户名或敏感信息的脱敏诊断摘要。 */
export declare function formatDiagnosticSummary(snapshot: EnvironmentSnapshot | undefined, flags: {
    profile: boolean;
    multiProject: boolean;
    magpieGateway: boolean;
}): string;
/** 宿主模块表单与诊断独立，接口失败时仍可保存开关。 */
export declare function PluginSettingsPage({ form, api, testApi, }: {
    form: ModuleConfigForm;
    api?: typeof fetchEnvironment;
    testApi?: typeof testEnvironmentIntegration;
}): import("react").JSX.Element;
