/**
 * 编排双向通信总线：回合尾 `dsh-orch` 协议块解析 + 编排往来日志。
 *
 * 独立项目会话与项目主会话可能跑在**纯 CLI** 的执行器里（Codex / AGY /
 * WorkBuddy 运行时），那里没有本插件的原生工具。回落到唯一双方都具备的通用
 * 面：Markdown 代码块。任何一端在回复末尾写一个语言标记为 `dsh-orch` 的块，
 * 宿主在 `turn/end` 解析它，把动作交给 `ProjectBoardHost` 执行：
 *
 * - `ask`：子会话向主会话提问（主会话被唤醒，可答复或转请律师确认）；
 * - `reply`：主会话答复子会话的提问（子会话被唤醒并继续执行）；
 * - `delegate`：主会话新开一个独立项目会话；
 * - `send`：主会话向已有独立会话原地追加指令。
 *
 * 解析是纯函数、绝不抛错：非法 JSON、未知 action、越界字段一律跳过，一次最多
 * 取 5 条 —— 编排协议块只是「可选的加速通道」，它坏了不能拖垮一轮对话。
 *
 * @module dsh-workplace-pro/project-orchestration-bus
 */
import type { ProjectDispatchLog, ProjectTask } from './project-board-types.ts';
/** 回复末尾 `dsh-orch` 块里能执行的一个动作。 */
export type OrchDirective = {
    action: 'ask';
    question: string;
    options?: string[];
    task_key?: string;
} | {
    action: 'reply';
    askId?: string;
    task_key?: string;
    answer: string;
} | {
    action: 'delegate';
    task_key: string;
    title: string;
    task: string;
    provider?: string;
    model?: string;
    reasoningEffort?: string;
    expectedArtifacts?: string[];
    run_id?: string;
    session_id?: string;
} | {
    action: 'send';
    task_key?: string;
    session_id?: string;
    message: string;
    expectedArtifacts?: string[];
};
/** 单个回复最多执行的动作数（超出部分静默丢弃）。 */
export declare const orchDirectiveLimit = 5;
/** 编排往来日志在存储里的 `kind` 标记；任务列表读入时一律过滤掉。 */
export declare const dispatchLogKind = "dispatch-log";
/** 编排往来日志的保留条数。 */
export declare const dispatchLogLimit = 200;
/**
 * 解析一条回复里所有 `dsh-orch` 协议块。
 *
 * 支持单对象与数组两种 JSON 形态；非法 JSON、未知 action、字段越界一律跳过；
 * 累计到 {@link orchDirectiveLimit} 条即停止。
 * @param reply - 助手回复正文。
 * @returns 可执行的动作序列（可能为空）。
 */
export declare function parseOrchDirectives(reply: string): OrchDirective[];
/** 本轮编排批次标识：`run-YYYYMMDD-HHmm`（本地时间，避免跨时区误读）。 */
export declare function newRunId(now?: Date): string;
/**
 * 子会话提问时交给主会话的唤醒上下文。
 * @param task - 提问任务。
 * @param question - 子会话的问题。
 * @param options - 可选建议答案。
 */
export declare function askContext(task: ProjectTask, question: string, options?: string[]): string;
/**
 * 主会话答复后交给子会话的唤醒上下文。
 * @param task - 提问任务。
 * @param answer - 主会话（或律师）的答复。
 */
export declare function replyContext(task: ProjectTask, answer: string): string;
/**
 * 主会话向已有独立会话追加指令时下发的正文。
 * @param task - 目标任务。
 * @param message - 追加指令。
 */
export declare function sendBrief(task: ProjectTask, message: string): string;
/**
 * 追加一条编排往来日志，并保留最近 {@link dispatchLogLimit} 条。
 * @param workspaceId - 工作区 id。
 * @param folder - 项目文件夹键。
 * @param log - 日志内容（`id` 由调用方生成）。
 */
export declare function appendDispatchLog(workspaceId: string, folder: string, log: ProjectDispatchLog): void;
/**
 * 读取编排往来日志（新的在前），与普通任务记录严格隔离。
 * @param workspaceId - 工作区 id。
 * @param folder - 项目文件夹键。
 */
export declare function readDispatchLogs(workspaceId: string, folder: string): ProjectDispatchLog[];
