import { fetchEnvironment } from './api.ts';
import { type ModuleConfigForm } from './module-settings.tsx';
/** 路径中段截断：保留家目录缩写/盘符前缀与末尾两段；完整路径走 title 与键盘聚焦展开。 */
export declare function shortPath(path: string): string;
/** 宿主模块表单与诊断独立，接口失败时仍可保存开关。 */
export declare function PluginSettingsPage({ form, api }: {
    form: ModuleConfigForm;
    api?: typeof fetchEnvironment;
}): import("react").JSX.Element;
