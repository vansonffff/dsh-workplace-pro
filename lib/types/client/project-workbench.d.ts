import { type ReactNode } from 'react';
import type { ProjectSyncResult, ProjectBoardChange, ProjectLeadMode, ProjectTask, ProjectWorkbench } from '../project-board-types.ts';
import type { createProjectBoardApi } from './api.ts';
import type { CaseDashboardData } from './project-cases.ts';
export declare const projectPages: readonly [readonly ["command", "指挥台"], readonly ["sessions", "会话"], readonly ["files", "文件"], readonly ["schedule-tasks", "日程与任务"]];
export type ProjectPage = typeof projectPages[number][0] | 'workpaper';
declare const types: {
    event: string;
    deadline: string;
    task: string;
};
export type AgendaItem = {
    id: string;
    title: string;
    date: string;
    time?: string;
    kind: keyof typeof types;
    basis?: string;
    teamRoot?: string;
};
export declare function today(): string;
export declare function activityTime(value: string | number): string;
export declare function taskTitle(task: ProjectTask, sessionName: (id: string) => string): string;
export declare function Block({ title, header, button, children }: {
    title?: string;
    header?: ReactNode;
    button?: ReactNode;
    children: ReactNode;
}): import("react").JSX.Element;
interface PageProps {
    page: ProjectPage;
    detail?: ProjectWorkbench;
    detailError?: string;
    tasks: ProjectTask[];
    lead?: string;
    leadStatus?: string;
    leadMode: ProjectLeadMode;
    toggleLeadMode(): void;
    calendarDate: string;
    onCalendarDate(date: string): void;
    sessions: {
        id: string;
        title: string;
        updatedAt?: number;
        runtimeProvider?: string;
    }[];
    configureLead(id: string, trigger?: HTMLButtonElement): void;
    unlinkSession?(id: string): void;
    busy: boolean;
    sessionName(id: string): string;
    openSession(id: string): void;
    /** 「右栏对照」：以该会话作右栏直接开双列；宿主没接双列时不渲染该动作。 */
    compareSession?(id: string): void;
    /** 「交接」：把该会话交接成同项目的新会话（弹窗）；宿主没接交接时不渲染该动作。 */
    handoffSession?(id: string): void;
    changePage(page: ProjectPage): void;
    editTask(task?: ProjectTask): void;
    canUpdateTask(task: ProjectTask): boolean;
    editEvent(event?: AgendaItem, date?: string): void;
    editReview(): void;
    syncEvent(item: AgendaItem): void;
    openFile?(path: string): void;
    openTask?(task: ProjectTask): void;
    acceptTask?(task: ProjectTask): void;
    /** 工作台代答的子会话提问（`reply-question`）；宿主没接变更入口时不渲染答复框。 */
    change?(action: ProjectBoardChange): Promise<boolean> | void;
    files: ReactNode;
    newEvent: ReactNode;
    taskList: ReactNode;
    sessionActions: ReactNode;
    leadControl: ReactNode;
    projectMeta?: ReactNode;
    splitButton?: ReactNode;
    newSession?: ReactNode;
    caseDashboard?: CaseDashboardData;
    openCasePending?(): void;
}
export declare function WorkbenchPages(props: PageProps): import("react").JSX.Element;
export declare function WorkbenchDateField({ value, label, required, disabled, change, compact }: {
    value: string;
    label: string;
    required: boolean;
    disabled: boolean;
    change(date: string): void;
    compact?: boolean;
}): import("react").JSX.Element;
export type ProjectEditor = {
    kind: 'task';
    id: string;
    task?: ProjectTask;
} | {
    kind: 'event';
    id: string;
    event?: AgendaItem;
    date?: string;
} | {
    kind: 'review';
    id: string;
};
export declare function WorkbenchEditor({ editor, members, sessionName, onSave, onClose, busy }: {
    editor: ProjectEditor;
    members: string[];
    sessionName(id: string): string;
    onSave(action: ProjectBoardChange): void;
    onClose(): void;
    busy: boolean;
}): import("react").JSX.Element;
export declare function WorkbenchSync({ item, api, scope, busy, change, close, results }: {
    item: {
        id: string;
        title: string;
        date?: string;
        item: 'event' | 'task';
        teamRoot?: string;
    };
    api: ReturnType<typeof createProjectBoardApi>;
    scope: {
        workspaceId: string;
        projectId: string;
    };
    busy: boolean;
    change(action: ProjectBoardChange): Promise<boolean>;
    close(): void;
    results?: ProjectSyncResult[];
}): import("react").JSX.Element;
export {};
