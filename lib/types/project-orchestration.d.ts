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
export declare function projectModeCommands(board: ProjectBoardHost): CommandDefinition[];
export type RuntimeCatalogSummary = {
    provider: string;
    models: string[];
};
export declare function orchestrationPrompt(settings: ProjectOrchestration, strictRoles: boolean, availableRuntimes?: RuntimeCatalogSummary[]): string;
export declare function expectedProjectArtifacts(project: string, expected: string[] | undefined): Promise<string[] | undefined>;
export declare function delegationBrief(project: string, title: string, brief: string, expected: string[] | undefined): string;
export declare function collectProjectArtifacts(project: string, reply: string, expected?: string[]): Promise<string[]>;
export declare function callbackContext(task: ProjectTask, project: string, files: string[]): string;
