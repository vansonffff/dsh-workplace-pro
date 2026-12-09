import type { Agent } from '@deepseek-ai/dsh-agent';
import type { CommandDefinition } from '@deepseek-ai/dsh-commands';
import type { ProjectBoardHost } from './project-board-host.ts';
import type { ProjectOrchestration, ProjectTask } from './project-board-types.ts';
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        'plugin:dsh-workplace-pro': {
            kind: 'plugin:dsh-workplace-pro';
        };
    }
}
export declare function steerProjectAgent(agent: Agent, context: string, prompt: string): void;
/**
 * 把一段编排上下文唤醒到某个会话。
 *
 * 与 {@link steerProjectAgent} 的区别：宿主没提供 `inject` / `steer` 时不抛错，只报告
 * 未唤醒；会话正在运行时只注入上下文，不追加指令，避免打断用户正在进行的对话。
 * @param agent - 目标会话的 Agent。
 * @param context - 必须注入的上下文正文。
 * @param prompt - 可选：会话空闲时追加的一条指令。
 * @returns 是否至少注入了上下文。
 */
export declare function wakeProjectAgent(agent: Agent, context: string, prompt?: string): boolean;
export declare function projectModeCommands(board: ProjectBoardHost): CommandDefinition[];
export type RuntimeCatalogSummary = {
    provider: string;
    models: string[];
};
export declare function orchestrationPrompt(settings: ProjectOrchestration, strictRoles: boolean, availableRuntimes?: RuntimeCatalogSummary[]): string;
export declare function expectedProjectArtifacts(project: string, expected: string[] | undefined): Promise<string[] | undefined>;
export declare function delegationBrief(project: string, title: string, brief: string, expected: string[] | undefined, meta?: {
    runId?: string;
    taskKey?: string;
}): string;
export declare function collectProjectArtifacts(project: string, reply: string, expected?: string[]): Promise<string[]>;
/**
 * The 回执 handed back to the lead Session.
 *
 * Artifact links are **bare absolute paths** — `- [relPath](</abs/path>)` — not
 * `file:` URLs: the native model tends to echo the 回执 verbatim into the chat
 * box, and a `file://` link does not open there (some Runtimes also treat it as
 * an external link). The link shape stays markdown, so the UI resolves it as a
 * local path. `collectProjectArtifacts()` still accepts BOTH bare paths and
 * `file:` URLs, so 回执 already persisted remain parseable.
 */
export declare function callbackContext(task: ProjectTask, project: string, files: string[]): string;
