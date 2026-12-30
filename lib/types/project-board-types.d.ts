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
    /** 单项目同时运行的受托任务上限（1..5，缺省 2）。 */
    maxConcurrency?: number;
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
export type ProjectTaskState = 'todo' | 'active' | 'waiting' | 'review' | 'done' | 'blocked' | 'interrupted' | 'cancelled';
export interface ProjectTask {
    id: string;
    title: string;
    source: 'manual' | 'team' | 'delegated';
    /** 仅在客户端展示的庭审准备行，不进入项目持久化或交办通道。 */
    hearingId?: string;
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
    /** 超长回执在项目内的无损全文落盘路径（`Agents/过程稿/callbacks/…`）。 */
    callbackFullPath?: string;
    parentMainSessionId?: string;
    childSessionId?: string;
    routeDiagnostic?: string;
    /** 编排批次：同一次派发/追问回合共用的短标识（`run-YYYYMMDD-HHmm`）。 */
    runId?: string;
    /** 最近一次派发/追问/答复日志的 id（见 `ProjectDispatchLog`）。 */
    lastDispatchId?: string;
    /** 子会话正在等待主会话（或用户）答复的问题；有值即表示任务处于 `waiting`。 */
    pendingQuestion?: {
        id: string;
        text: string;
        options?: string[];
        askedAt: string;
    };
    /** 该任务连续失败（派发失败或独立会话异常结束）的次数。 */
    failureCount?: number;
    /** 前置任务键（`task_key` 或 `launch:<task_key>`）：全部 done 且放行后才派发。 */
    dependsOn?: string[];
    /** 人工确认：需人工批准后才能放行下游，rejected 时退回修改。 */
    decisionGate?: {
        required: boolean;
        status: 'pending' | 'approved' | 'rejected';
        note?: string;
    };
    /** 验收标准：随完工回执一并送回主会话，便于逐项验收。 */
    acceptanceCriteria?: string;
}
/**
 * 一次编排往来（派发 / 追问 / 提问 / 答复 / 回执 / 取消）的审计记录。
 *
 * 与任务记录同表存放，但以 `kind: 'dispatch-log'` 标记，读任务列表时一律过滤掉。
 */
export interface ProjectDispatchLog {
    id: string;
    runId?: string;
    taskId: string;
    kind: 'delegate' | 'send' | 'ask' | 'reply' | 'callback' | 'cancel';
    fromSessionId: string;
    toSessionId?: string;
    summary: string;
    createdAt: string;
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
    route?: ProjectModelRoute;
} | {
    action: 'enable-team';
} | {
    action: 'state';
    id: string;
    state: ProjectTaskState;
    revision?: number;
    teamRoot?: string;
} | {
    action: 'reply-question';
    id: string;
    askId?: string;
    answer: string;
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
    action: 'approve-gate';
    id: string;
    revision: number;
    note?: string;
} | {
    action: 'reject-gate';
    id: string;
    revision: number;
    note: string;
} | {
    action: 'cancel-task';
    id: string;
} | {
    action: 'resume-task';
    id: string;
    note?: string;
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
