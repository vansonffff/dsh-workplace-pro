/** Workspace-relative key for the root itself. It cannot collide with a child name. */
export declare const WORKSPACE_ROOT_FOLDER = ".";
export type WorkspaceProjectMode = 'single' | 'multiple';
export type ProjectLeadMode = 'work' | 'lead';
export type ProjectDispatchMode = 'session' | 'subagent';
export interface ProjectModelRoute {
    provider: string;
    model: string;
    reasoningEffort?: string;
    dispatchMode?: ProjectDispatchMode;
}
export interface ProjectOrchestration {
    leadMode: ProjectLeadMode;
    confirmBeforeDispatch: boolean;
    autoCallback: boolean;
    defaultRoutes?: Record<string, ProjectModelRoute>;
}
export interface ProjectOrchestrationChange extends Partial<Omit<ProjectOrchestration, 'defaultRoutes'>> {
    defaultRoutes?: ProjectOrchestration['defaultRoutes'] | null;
}
export interface WorkspaceProjectSettings {
    mode: WorkspaceProjectMode | null;
    archived: (Pick<ProjectBoardFolder, 'folder' | 'tasks' | 'lead' | 'members' | 'missing'> & Partial<ProjectOrchestration> & {
        projectId: string;
    })[];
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
    dispatchKind?: 'session' | 'subagent' | 'manual';
    runtimeProvider?: string;
    runtimeModel?: string;
    runtimeEffort?: string;
    artifactsJson?: string[];
    callbackPending?: 0 | 1;
    callbackSummary?: string;
    parentMainSessionId?: string;
    childSessionId?: string;
    routeDiagnostic?: string;
}
export interface ProjectBoardFolder extends Partial<ProjectOrchestration> {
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
export interface ProjectWorkbench extends Partial<ProjectOrchestration> {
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
        providerLabel?: string;
        model: string;
        label: string;
        efforts?: {
            id: string;
            name: string;
        }[];
        defaultEffort?: string;
    }[];
    canCreate: boolean;
    canRestrict: boolean;
    settings?: WorkspaceProjectSettings;
    roles: {
        key: string;
        name: string;
    }[];
}
export type ProjectBoardChange = ({
    action: 'configure-orchestration';
} & ProjectOrchestrationChange) | {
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
    action: 'set-task-due';
    id: string;
    dueDate?: string;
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
    title?: string;
} | {
    action: 'sync-dida';
    id: string;
    item: 'event' | 'task';
    teamRoot?: string;
    listId: string;
    title?: string;
};
