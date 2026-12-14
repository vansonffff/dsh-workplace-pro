/** 多目录模块的 HTTP 适配器：复用宿主认证，精确注册既有路径。 */
import type { IncomingMessage } from 'node:http';
import type { Context } from '@deepseek-ai/cordis';
import type { DirsStore, WorkspaceRegistryFace } from './dirs-store.ts';
import type { ProjectBoardHost } from './project-board-host.ts';
/** `multiProject` 半边路由表。 */
export declare const DIRS_HTTP_PATHS: string[];
/** 宿主 connection 的公开请求认证面；不读取或另存其凭据。 */
export interface ConnectionRequestGate {
    requestRejection?(request: IncomingMessage): number | undefined;
}
/**
 * Ask the host's connection gate, tolerating a host build that no longer has one.
 *
 * DSH 0.3.0-rc.1 moved HTTP admission into its webserver (`WebRoute.auth`, on by
 * default), so `connection.requestRejection` is not guaranteed to exist. Calling
 * it unguarded threw inside the handler, and the host answered the bare 400 the
 * workspace overview panel was showing; the webserver's own admission still
 * requires authentication, so skipping a missing gate only drops a duplicate check.
 */
export declare function connectionRejection(connection: unknown, request: IncomingMessage): number | undefined;
/** connection 缺席时不发布接口；注销该 fiber 会撤销全部精确路由。 */
export declare function mountDirsHttp(ctx: Context, store: DirsStore, registry: WorkspaceRegistryFace, projectBoard: ProjectBoardHost): {
    dispose(): void;
};
