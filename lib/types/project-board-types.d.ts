/** Workspace-relative key for the root itself. It cannot collide with a child name. */
export declare const WORKSPACE_ROOT_FOLDER = ".";
export type ProjectTaskState = 'todo' | 'active' | 'review' | 'done';
export interface ProjectTask {
    id: string;
    title: string;
    source: 'manual' | 'team' | 'delegated';
    state: ProjectTaskState;
    sessionId?: string;
    child?: {
        parentSessionId: string;
        childSessionId: string;
        mode: 'continuable';
    };
    revision?: number;
    teamRoot?: string;
    model?: string;
    error?: string;
}
export interface ProjectBoardFolder {
    folder: string;
    path: string;
    members: string[];
    lead?: string;
    strictRoles: boolean;
    roleKeys?: string[];
    teamEnabled: boolean;
    tasks: ProjectTask[];
    teamError?: string;
}
export interface ProjectBoardSnapshot {
    folders: ProjectBoardFolder[];
    models: {
        provider: string;
        model: string;
        label: string;
    }[];
    canCreate: boolean;
    canRestrict: boolean;
    roles: {
        key: string;
        name: string;
    }[];
}
export type ProjectBoardChange = {
    action: 'lead';
    sessionId: string;
    strictRoles: boolean;
    roleKeys?: string[];
} | {
    action: 'bind';
    sessionId: string;
} | {
    action: 'create';
    id: string;
    title: string;
    provider?: string;
    model?: string;
} | {
    action: 'enable-team';
} | {
    action: 'state';
    id: string;
    state: ProjectTaskState;
    revision?: number;
    teamRoot?: string;
};
