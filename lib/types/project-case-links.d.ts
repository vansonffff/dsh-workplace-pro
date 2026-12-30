import { projectCase, type CaseLocator } from './dirs-config.ts';
import type { WorkspaceRegistryFace } from './dirs-store.ts';
interface Scope {
    workspaceId: string;
    projectId: string;
    sessionId?: string;
}
interface Project {
    path: string;
    sessionId: string | undefined;
    binding: ReturnType<typeof projectCase>;
    moved: boolean;
    replace(expected: string | null, target: CaseLocator | null): ReturnType<typeof projectCase>;
}
/** 只向同宿主的 CaseBench 开放。按项目串行，排队后重新解析身份。 */
export declare function caseProjects(registry: WorkspaceRegistryFace): {
    version: number;
    run<T>({ workspaceId, projectId, sessionId }: Scope, action: (project: Project) => T | Promise<T>): Promise<T>;
};
export {};
