/** 多目录模块的 HTTP 适配器：复用宿主认证，精确注册既有路径。 */
import type { IncomingMessage } from 'node:http';
import type { Context } from '@deepseek-ai/cordis';
import type { DirsStore, WorkspaceRegistryFace } from './dirs-store.ts';
import type { ProjectBoardHost } from './project-board-host.ts';
/** `multiProject` 半边路由表。 */
export declare const DIRS_HTTP_PATHS: string[];
/** 宿主 connection 的公开请求认证面；不读取或另存其凭据。 */
export interface ConnectionRequestGate {
    requestRejection(request: IncomingMessage): number | undefined;
}
/** connection 缺席时不发布接口；注销该 fiber 会撤销全部精确路由。 */
export declare function mountDirsHttp(ctx: Context, store: DirsStore, registry: WorkspaceRegistryFace, projectBoard: ProjectBoardHost): {
    dispose(): void;
};
