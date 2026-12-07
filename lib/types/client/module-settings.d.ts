import { type ReactNode } from 'react';
interface FormState {
    value?: {
        features?: {
            profile?: boolean;
            multiProject?: boolean;
            magpieGateway?: boolean;
        };
    };
    writable: boolean;
    revision?: number;
}
/** 宿主 configForms.get 返回的公开读写面。 */
export interface ModuleConfigForm {
    getSnapshot(): FormState;
    subscribe(listener: () => void): () => void;
    mutate(ops: Array<{
        op: 'set';
        path: string[];
        value: boolean;
    }>, revision?: number): Promise<boolean>;
}
/** 插件详情页的模块开关，保存与 revision 围栏均由宿主表单负责。 */
export declare function ModuleSettings({ form, embedded }: {
    form: ModuleConfigForm;
    embedded?: boolean;
}): ReactNode;
export {};
