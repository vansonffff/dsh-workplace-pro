import type { Context } from '@deepseek-ai/cordis';
import type { ProjectBoardHost } from './project-board-host.ts';
export declare function registerProjectBoardTools(ctx: Context, board: ProjectBoardHost): () => void;
