import { type ComponentType, type ReactNode } from 'react';
import type { ProjectPage } from './project-workbench.tsx';
export interface HearingList {
    binding: string;
    items: {
        id: string;
        title: string;
        done: boolean;
        due?: string;
    }[];
    visit?(): void;
    update(id: string, done: boolean): Promise<void>;
}
export interface CaseDashboardData {
    binding: string;
    pendingOpenCount: number;
    pendingItems: {
        id: string;
        title: string;
        issueRef?: string;
        due?: string;
        done?: boolean;
    }[];
    nextEvent?: {
        at: string;
        location?: string;
        title?: string;
    } | null;
    recentArtifacts: {
        id: string;
        title: string;
        kind?: string;
        at?: string;
        path?: string;
    }[];
    togglePending?(id: string, done: boolean): Promise<void>;
    openPending?(): void;
    openArtifact?(path: string): void;
    openIssues?(): void;
    openSwitchCase?(): void;
}
interface CaseProps {
    workspaceId?: string;
    panel?: string;
    projectId?: string;
    sessionId?: string;
    page?: ProjectPage;
    onLinked?(linked: boolean, identity?: {
        binding?: string;
        name: string;
        role: string;
        stage: string;
    }): void;
    onDashboard?(data?: CaseDashboardData): void;
    embeddedHeader?: boolean;
    renderAssociation?(label: string, open: () => void, disabled: boolean): ReactNode;
    picker?: ComponentType<any>;
    unlinkRequest?: number;
    onHearing?(list?: HearingList): void;
    navigate?(page: ProjectPage): void;
    openFile?(path: string): void;
    insert?(sessionId: string, prompt: string): boolean;
    children?: ReactNode;
}
/** 仅在工作台挂载成功后发布。组件和远程实现由 CaseBench 自己持有。 */
export declare function caseViews(): {
    version: number;
    attach(view: ComponentType<CaseProps>): () => void;
    subscribe(listener: () => void): () => void;
    snapshot: () => ComponentType<CaseProps> | undefined;
};
export declare function useCaseView(store?: {
    version: number;
    attach(view: ComponentType<CaseProps>): () => void;
    subscribe(listener: () => void): () => void;
    snapshot: () => ComponentType<CaseProps> | undefined;
}): ComponentType<CaseProps> | undefined;
export {};
