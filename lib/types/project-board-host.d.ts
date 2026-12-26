import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Session } from '@deepseek-ai/dsh-session';
import type { SessionEvent } from '@deepseek-ai/dsh-session/types';
import { type UserMessage } from '@deepseek-ai/dsh-llm';
import type { WorkspaceRegistryFace } from './dirs-store.ts';
import type { ProjectActivity, ProjectBoardSnapshot, ProjectCalendarEvent, ProjectDispatchLog, ProjectFile, ProjectTaskState, ProjectSyncResult } from './project-board-types.ts';
import type { ProjectLeadMode, ProjectModelRoute, ProjectOrchestration } from './project-board-types.ts';
import type { SessionHandoffRequest, SessionHandoffResult } from './session-handoff.ts';
type Route = ProjectModelRoute;
type LaunchRequest = {
    id: string;
    title: string;
    source: 'manual' | 'delegated';
    route?: Route;
    brief?: string;
    targetSessionId?: string;
    parentMainSessionId?: string;
    expectedArtifacts?: string[];
    runId?: string;
    /** 前置任务键（`task_key` 或 `launch:<task_key>`）：全部 done 且放行后才派发。 */
    dependsOn?: string[];
    /** 派发时是否设法律决策门（落库为 `decisionGate: { required, status: 'pending' }`）。 */
    decisionGate?: boolean;
    /** 验收标准：随完工回执一并送回主会话。 */
    acceptanceCriteria?: string;
};
/** 只有项目路径、没有会话身份的调用方（律师在工作台代答）。 */
export interface ProjectScope {
    workspaceId: string;
    folder: string;
}
/** 双向通信的调用方：项目会话的 Agent、会话 id、项目作用域，或未传。 */
export type OrchestrationActor = Agent | string | ProjectScope | undefined;
/** 子会话向主会话提问的结果。 */
export interface ProjectAskResult {
    taskId: string;
    taskKey: string;
    askId: string;
    leadSessionId: string;
    woken: boolean;
    message: string;
}
/** 主会话（或律师）答复子会话提问的结果。 */
export interface ProjectReplyResult {
    taskId: string;
    taskKey: string;
    sessionId?: string;
    woken: boolean;
    message: string;
}
/** 向已有独立任务会话追加指令的结果。 */
export interface ProjectSendResult {
    taskId: string;
    taskKey: string;
    sessionId: string;
    runId: string;
    message: string;
}
/** 取消一个项目任务的结果。 */
export interface ProjectCancelResult {
    taskId: string;
    taskKey: string;
    sessionId?: string;
    state: ProjectTaskState;
    message: string;
}
/** 一次编排状态快照（`project_status` / `dsh-orch` 状态查询的返回体）。 */
export interface ProjectOrchestrationStatus {
    workspaceId: string;
    folder: string;
    runId?: string;
    leadSessionId?: string;
    tasks: {
        taskId: string;
        taskKey: string;
        title: string;
        state: ProjectTaskState;
        sessionId?: string;
        route?: string;
        runId?: string;
        waiting?: string;
    }[];
    logs: ProjectDispatchLog[];
    text: string;
}
export declare class ProjectBoardHost {
    private readonly ctx;
    private readonly registry;
    private launching;
    private readonly delegatedTurns;
    /** 未被派发认领的轮次（主会话）也要保留助手正文：`dsh-orch` 协议块在 turn/end 解析。 */
    private readonly turnText;
    /** 本轮最后一条助手消息的完整文本：`dsh-orch` 协议块只解析这一段，不重放先前的动作。 */
    private readonly lastTurnText;
    /** 答复唤醒后的下一轮仍算同一笔派发：`sessionId -> callbackRequestId`。 */
    private readonly rearmedDelegations;
    /** `sessionId#turn` 去重集合：重复的 turn/end 不允许二次执行 `dsh-orch` 动作。 */
    private readonly orchTurns;
    private readonly flushing;
    private cachedRuntimes;
    /** `/lead <cli>` 只切执行器不派任务时，当前主会话的手动首选执行器。 */
    private readonly leadPreferredProvider;
    private catalogRefreshAt;
    private catalogLoading?;
    private disposed;
    private calendar;
    private dida;
    constructor(ctx: Context, registry: WorkspaceRegistryFace, options?: {
        magpieGatewayEnabled?: () => boolean;
    });
    private controller;
    /**
     * 把会话的原生工作目录同步到项目目录（或解绑后回到工作区根）。
     * 右上角「环境」与原生文件工具读取的是会话 cwd，而不是插件绑定表；
     * 绑定变更若只写 SQLite，环境仍会显示旧项目。
     */
    syncSessionDirectory(sessionId: string, path: string): Promise<void>;
    private modelController;
    private refreshRuntimeCatalog;
    private roles;
    private workspace;
    dispose(): void;
    private activeLead;
    setLeadMode(sessionId: string, leadMode: ProjectLeadMode): void;
    /** 记录或清除当前主会话的手动首选执行器（`/lead <cli>` / `/lead auto`）。 */
    setLeadPreferredProvider(sessionId: string, provider?: string): void;
    leadPrompt(sessionId: string): string;
    /** 源会话的消息列表；宿主无会话服务或读取失败时安全回退为空列表。 */
    private sessionMessages;
    /** 读取源会话的可见标题；宿主无会话服务或未记录标题时返回 undefined。 */
    private sessionTitle;
    /** 当前会话所在的项目文件夹（single 模式固定为根项目）。 */
    private handoffTarget;
    /**
     * 把源会话的核心内容交接给同项目的新会话：生成纪要、（可选）落盘、
     * 创建并重命名新会话、（可选）切模型与自动发送交接提示。
     */
    handoffSession(input: SessionHandoffRequest): Promise<SessionHandoffResult>;
    /** `/handoff` 命令入口：按当前会话所在项目发起交接。 */
    handoffFromAgent(agent: Agent, rawInput?: string): Promise<SessionHandoffResult>;
    private delegatedRequest;
    claimDelegatedMessage(session: Session, message: UserMessage): void;
    discardDelegatedMessage(session: Session, message: UserMessage): Promise<void>;
    sessionEvent(session: Session, event: SessionEvent): Promise<void>;
    /**
     * 处理一条回复末尾的 `dsh-orch` 协议块。
     *
     * 独立项目会话（子会话）只允许 `ask`：提问唤醒主会话，或按普通完工回执处理；其余动作在
     * 子会话里一律忽略。主会话允许 `reply` / `send` / `delegate`，并在「派发前确认」开启时
     * 拦截未经用户确认的 `delegate`。任何一条动作失败都只影响它自己，不能拖垮这一轮对话。
     * @param session - 结束本轮的会话。
     * @param reply - 本轮助手正文。
     * @returns 是否已把本轮当作提问处理（是则跳过普通完工回执）。
     */
    private handleOrchDirectives;
    /** 宿主能否打开某个会话；打不开时返回 undefined。 */
    private agentOf;
    /** 本会话作为独立任务会话时，它所在的项目与任务记录。 */
    private locateTask;
    /** 按任务记录 id、任务键或会话 id 定位项目内的一条任务记录（不含编排日志）。 */
    private locateStoredTask;
    /**
     * 取消一条任务：尽力中断它的原生会话，清掉待回流与待答复，落库为已取消。
     * @param workspaceId - 工作区 id。
     * @param folder - 项目文件夹键。
     * @param stored - 已定位到的任务记录。
     */
    private cancelStoredTask;
    /**
     * 按调用方身份取消一个项目任务（`project_cancel` 工具入口）。
     * @param actor - 项目会话、会话 id 或项目作用域。
     * @param input - 目标任务（任务键或记录 id）。
     */
    cancelTask(actor: OrchestrationActor, input: {
        id?: string;
        taskKey?: string;
    }): Promise<ProjectCancelResult>;
    /** 单项目并发上限（设置里越界或缺失时回退到 2）。 */
    private concurrencyLimit;
    /** 当前项目正在运行的受托任务数（`state === 'active'`）。 */
    private activeDelegatedCount;
    /**
     * 前置任务是否全部放行。
     *
     * 前置键支持任务键本身、`launch:<task_key>` 与 `session:<id>`；每条前置必须已完成，
     * 且自身设了决策门时门必须已批准 —— 待批准或已驳回都不放行下游。
     */
    private dependenciesReady;
    /** 落库为等待前置/等待并发名额；不创建原生会话，也不下派任何指令。 */
    private blockTask;
    /** 把一条已落库的任务记录还原成可重新派发的请求；缺交办正文时无法重新派发。 */
    private relaunchRequest;
    /**
     * 释放所有已就绪的等待任务（先入先出）：
     * 依赖全部放行、且活跃受托任务数未达并发上限时，按落库顺序逐个正式启动。
     * @param workspaceId - 工作区 id。
     * @param folder - 项目文件夹键。
     */
    private releaseReadyTasks;
    /**
     * 把已经没有人跑的活跃任务标成中断。
     *
     * 只有「本轮不在这笔派发里、且会话本身也没在运行」才算中断：仍在本轮流式执行
     * （`delegatedTurns`）或 Agent 状态为 running 的任务保留原样。
     *
     * 判断的前提是宿主真有 `agents` 服务。没有这套服务（无 agent 插件、或极简测试桩）时
     * 「会话是否还在跑」根本无从得知，此时一律不标注 —— 否则每次 `read()` 都会把仍在
     * 运行的派发误标成 interrupted。
     * @param workspaceId - 工作区 id。
     * @param folder - 项目文件夹键。
     */
    private reconcileInterruptedTasks;
    private completeDelegation;
    flushCallbacks(agent: Agent): Promise<void>;
    private projections;
    private model;
    private folder;
    leadsSummary(): {
        [sessionId: string]: ProjectLeadMode;
    };
    read(workspaceId: string, selected?: string, includeModels?: boolean): Promise<ProjectBoardSnapshot>;
    detail(workspaceId: string, projectId: string, directory?: string): Promise<{
        events: ProjectCalendarEvent[];
        activity: ProjectActivity[];
        files: ProjectFile[];
        fileError: string | undefined;
        canSyncCalendar: boolean;
        syncResults: ProjectSyncResult[];
        canSyncDida: boolean;
        leadMode: ProjectLeadMode;
        confirmBeforeDispatch: boolean;
        autoCallback: boolean;
        maxConcurrency?: number;
        defaultRoutes?: globalThis.Record<string, ProjectModelRoute>;
    }>;
    calendarTargets(workspaceId?: string, projectId?: string): Promise<{
        id: string;
        label: string;
    }[]>;
    private didaAgent;
    change(workspaceId: string, path: string, input: {
        [key: string]: unknown;
    }): Promise<{
        sessionId?: string;
        folder?: string;
        orchestration?: ProjectOrchestration;
    }>;
    /**
     * 独立任务会话向主会话提问：任务置为等待答复，并把问题唤醒到主会话。
     * @param childAgent - 提问的独立任务会话。
     * @param input - 问题、可选建议答案与可选任务键（用于校验会话归属）。
     */
    askLead(childAgent: Agent, input: {
        question: string;
        options?: string[];
        taskKey?: string;
    }): Promise<ProjectAskResult>;
    /**
     * 答复子会话的提问：清空待答复、唤醒子会话继续执行。
     *
     * 调用方可以是主会话（Agent）、某个会话 id，或项目作用域（律师在工作台代答）；
     * 只有主会话与项目作用域能答复，独立任务会话不能代自己答复。
     * @param actor - 答复方。
     * @param input - 目标任务、可选 askId（幂等校验）与答复正文。
     */
    replyQuestion(actor: OrchestrationActor, input: {
        id?: string;
        taskId?: string;
        taskKey?: string;
        askId?: string;
        answer: string;
        workspaceId?: string;
        folder?: string;
    }): Promise<ProjectReplyResult>;
    /**
     * 向已有独立任务会话原地追加指令（不新建会话）。
     * @param leadAgent - 项目主会话。
     * @param input - 目标任务（任务键或会话 id）与追加指令。
     * @param signal - 取消信号。
     */
    sendToTask(leadAgent: Agent, input: {
        taskKey?: string;
        sessionId?: string;
        message: string;
        expectedArtifacts?: string[];
        runId?: string;
    }, signal?: AbortSignal): Promise<ProjectSendResult>;
    /**
     * 读取一条编排状态快照：任务、待答复问题与最近往来日志。
     * @param sessionId - 任意项目会话（主会话看整个项目，子会话看自己所在项目）。
     * @param runId - 可选批次过滤（`run-YYYYMMDD-HHmm`）。
     */
    orchestrationStatus(sessionId: string, runId?: string): Promise<ProjectOrchestrationStatus>;
    /**
     * 答复时定位目标任务。
     *
     * 项目作用域（律师在工作台代答）按传入的 workspaceId + folder 定位；其余调用方必须是
     * 项目主会话 —— 独立任务会话不能答复自己的提问（它只能向主会话提问）。
     */
    private replyTarget;
    delegate(agent: Agent, request: Omit<LaunchRequest, 'source'> & {
        brief: string;
    }, signal: AbortSignal): Promise<string>;
    delegateWithRoute(agent: Agent, request: Omit<LaunchRequest, 'source'> & {
        brief: string;
    }, signal: AbortSignal): Promise<{
        sessionId: string;
        provider?: string;
        model?: string;
        reasoningEffort?: string;
        runId: string;
    }>;
    private launch;
    private resolveDelegatedRoute;
    private selectDelegatedModel;
    private launchOnce;
}
export {};
