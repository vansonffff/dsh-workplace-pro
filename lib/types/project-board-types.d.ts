/** Workspace-relative key for the root itself. It cannot collide with a child name. */
export declare const WORKSPACE_ROOT_FOLDER = ".";
export type WorkspaceProjectMode = 'single' | 'multiple';
export interface WorkspaceProjectSettings {
    mode: WorkspaceProjectMode | null;
    archived: {
        folder: string;
        projectId: string;
        tasks: ProjectTask[];
        lead?: string;
        members: string[];
        missing?: boolean;
    }[];
    candidates: {
        folder: string;
        path: string;
    }[];
}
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
    dueDate?: string;
    implicit?: boolean;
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
    projectId?: string;
    missing?: boolean;
    workbench?: ProjectWorkbench;
}
export interface ProjectCalendarEvent {
    id: string;
    title: string;
    date: string;
    time?: string;
    kind: 'event' | 'deadline';
    basis?: string;
}
export interface ProjectActivity {
    id: string;
    title: string;
    at: string;
    kind: 'task' | 'calendar' | 'review';
    target?: string;
}
export interface ProjectFile {
    name: string;
    path: string;
    directory: boolean;
    modifiedAt?: string;
}
export interface ProjectSyncResult {
    item: string;
    method: 'calendar' | 'dida';
    target: string;
    targetLabel?: string;
    at: string;
    ok: boolean;
    message: string;
}
export declare const projectTaskSyncKey: (task: Pick<ProjectTask, "id" | "teamRoot">) => string;
export interface ProjectWorkbench {
    events: ProjectCalendarEvent[];
    activity: ProjectActivity[];
    files: ProjectFile[];
    fileError?: string;
    canSyncCalendar: boolean;
    canSyncDida?: boolean;
    syncResults?: ProjectSyncResult[];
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
    settings?: WorkspaceProjectSettings;
    roles: {
        key: string;
        name: string;
    }[];
}
export type ProjectBoardChange = {
    action: 'configure';
    mode: WorkspaceProjectMode;
} | {
    action: 'register-project';
} | {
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
    action: 'new-session';
} | {
    action: 'enable-team';
} | {
    action: 'state';
    id: string;
    state: ProjectTaskState;
    revision?: number;
    teamRoot?: string;
} | {
    action: 'save-task';
    id: string;
    title: string;
    dueDate?: string;
    sessionId?: string;
} | {
    action: 'start-task';
    id: string;
} | {
    action: 'save-event';
    id: string;
    title: string;
    date: string;
    time?: string;
    kind: ProjectCalendarEvent['kind'];
    basis?: string;
} | {
    action: 'record-review';
    id: string;
    title: string;
} | {
    action: 'reattach';
    projectId: string;
    destination: string;
} | {
    action: 'sync-calendar';
    id: string;
    calendarId: string;
    item?: 'event' | 'task';
    teamRoot?: string;
} | {
    action: 'sync-dida';
    id: string;
    item: 'event' | 'task';
    teamRoot?: string;
    listId: string;
};
