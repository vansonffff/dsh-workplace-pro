import { type PathOpener } from './open-path.ts';
import type { DirsStore, WorkspaceRegistryFace } from './dirs-store.ts';
import type { ProjectBoardHost } from './project-board-host.ts';
import type { SessionHandoffRequest, SessionHandoffResult } from './session-handoff.ts';
/**
 * One API response: HTTP status plus a JSON body, optionally a raw byte
 * payload (the /file route) with its content type and extra headers.
 */
export interface ApiResponse {
    status: number;
    body: unknown;
    raw?: Buffer;
    contentType?: string;
    headers?: Record<string, string>;
}
/** Text reads are capped so a giant file cannot pin the GUI or the bridge. */
export declare const READ_CAP: number;
/** 可信权限根来源；仅由 host 传入，不能从 HTTP JSON 获取。 */
export interface DirsApiAuthority {
    projectBoard?: Pick<ProjectBoardHost, 'read' | 'change' | 'detail' | 'calendarTargets' | 'leadsSummary'>;
    sessionCwds?: () => readonly string[];
    createFolderSession?: (workspaceId: string, path: string) => Promise<string>;
    /** 把源会话核心内容交接给同项目的新会话。 */
    handoffSession?: (input: SessionHandoffRequest) => Promise<SessionHandoffResult>;
    /** 绑定/解绑后同步宿主会话的原生工作目录（右上角「环境」读取该路径）。 */
    setSessionDirectory?: (sessionId: string, path: string) => Promise<void>;
    /** 仅供宿主/测试注入，绝不读取 HTTP JSON 内的 opener。 */
    openPath?: PathOpener;
}
/** Read a text file up to READ_CAP bytes; longer files flag `truncated`. */
export declare function readProjectFile(path: string, maxBytes?: number): Promise<{
    content: string;
    truncated: boolean;
}>;
/** Read a raw file, fenced to a project's roots, as a byte response. */
export declare function readProjectFileRaw(path: string, download?: boolean): Promise<{
    raw: Buffer;
    contentType: string;
    headers: Record<string, string>;
}>;
/**
 * Dispatch one request.
 * @param store - the persisted store.
 * @param registry - the host workspace registry (path resolution for anchoring).
 * @param method - the HTTP method (uppercased).
 * @param pathname - the request path INCLUDING any query
 *   (`/workplace-pro/api/project/dirs?workspaceId=<id>`).
 * @param body - the parsed JSON body (PUT).
 * @returns the response.
 */
export declare function dirsApi(store: DirsStore, registry: WorkspaceRegistryFace, method: string, pathname: string, body: unknown, authority?: DirsApiAuthority): Promise<ApiResponse>;
