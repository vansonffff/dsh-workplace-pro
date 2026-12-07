import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Context } from '@deepseek-ai/cordis';
export declare const DIDA_GATEWAY_TOOL = "mcp__magpie__call_tool";
export declare const DIDA_DIRECT_TOOLS: string[];
export declare const MAGPIE_FIND_TOOLS = "mcp__magpie__find_tools";
/** 不可用时的统一说明，界面与宿主两侧共用，便于用户按提示自查。 */
export declare const DIDA_UNAVAILABLE = "\u5F53\u524D\u9879\u76EE\u4F1A\u8BDD\u6CA1\u6709\u53EF\u7528\u7684\u6EF4\u7B54\u6E05\u5355\u5DE5\u5177\uFF1A\u8BF7\u5728 DSH \u63A5\u5165\u6EF4\u7B54\u6E05\u5355 MCP \u6216\u5F00\u542F Magpie \u7F51\u5173\uFF0C\u5E76\u786E\u8BA4\u4F1A\u8BDD\u53EF\u4F7F\u7528 MCP \u5DE5\u5177";
/** 一次可达的调用路径；`direct` 直连工具，`gateway` 经 Magpie 网关转发。 */
type Route = 'direct' | 'gateway';
export interface DidaInspection {
    status: 'direct' | 'gateway-unverified' | 'missing-mcp' | 'none' | 'no-runtime' | 'error';
    route?: Route;
    server?: string;
    gatewayEnabled: boolean;
    directToolsPresent: number;
    directToolsRequired: number;
    hasGatewayCallTool: boolean;
    hasGatewayFindTools: boolean;
    otherMcpCount: number;
    otherDidaTools: boolean;
    guidance?: string;
}
export declare class ProjectDidaSync {
    private readonly ctx;
    private readonly magpieGatewayEnabled;
    private running;
    constructor(ctx: Context, magpieGatewayEnabled?: () => boolean);
    private tools;
    /** 只查全局注册表。会话限制与网关背后的授权由实际同步验证。 */
    inspectGlobal(): DidaInspection;
    discoverable(): boolean;
    /** 本会话实际可走的调用路径；直连任意滴答 MCP 优先，网关受开关控制。 */
    private resolveRoute;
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
export {};
