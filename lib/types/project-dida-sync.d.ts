import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Context } from '@deepseek-ai/cordis';
export declare class ProjectDidaSync {
    private readonly ctx;
    private running;
    constructor(ctx: Context);
    private tools;
    discoverable(): boolean;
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
