import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Context } from '@deepseek-ai/cordis';
/** 不可用时的统一说明，界面与宿主两侧共用，便于用户按提示自查。 */
export declare const DIDA_UNAVAILABLE = "\u5F53\u524D\u9879\u76EE\u4F1A\u8BDD\u6CA1\u6709\u53EF\u7528\u7684\u6EF4\u7B54\u6E05\u5355\u5DE5\u5177\uFF1A\u8BF7\u786E\u8BA4 Magpie \u5DF2\u8FDE\u63A5 dida365\uFF0C\u4E14\u8BE5\u4F1A\u8BDD\u53EF\u4F7F\u7528 MCP \u5DE5\u5177";
export declare class ProjectDidaSync {
    private readonly ctx;
    private running;
    constructor(ctx: Context);
    private tools;
    discoverable(): boolean;
    /** 本会话实际可走的调用路径；都没有则说明滴答清单不可用。 */
    private route;
    available(agent: Agent): boolean;
    private call;
    targets(agent: Agent): Promise<{
        id: string;
        label: string;
    }[]>;
    sync(agent: Agent, projectId: string, item: {
        id: string;
        title: string;
        date?: string;
        time?: string;
    }, listId: string, previousTaskId?: string): Promise<string>;
}
