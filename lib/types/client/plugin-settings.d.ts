import { fetchEnvironment } from './api.ts';
import { type ModuleConfigForm } from './module-settings.tsx';
/** 宿主模块表单与诊断独立，接口失败时仍可保存开关。 */
export declare function PluginSettingsPage({ form, api }: {
    form: ModuleConfigForm;
    api?: typeof fetchEnvironment;
}): import("react").JSX.Element;
