import type { Context } from '@deepseek-ai/cordis';
import type { DirsStore, WorkspaceRegistryFace } from './dirs-store.ts';
import type { ProjectBoardHost } from './project-board-host.ts';
export declare const DIRS_HTTP_PATHS: string[];
/** connection 缺席时不发布接口；注销该 fiber 会撤销全部精确路由。 */
export declare function mountDirsHttp(ctx: Context, store: DirsStore, registry: WorkspaceRegistryFace, projectBoard: ProjectBoardHost): {
    dispose(): void;
};
