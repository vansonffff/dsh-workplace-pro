import type { createProjectBoardApi } from './api.ts';
import type { ClientSlotsService } from './context.ts';
export declare const LEADS_CHANGED_EVENT = "dsh-workplace-pro:leads-changed";
export declare function notifyProjectLeadsChanged(): void;
/**
 * Mounts a 14px Scheme-A lead-session mark in `sidebar.session.row.leading` (order 4):
 * - `/work` mode: neutral outline 4-point star
 * - `/lead` mode: brand-blue solid 4-point star
 */
export declare function mountLeadSessionMark(slots: ClientSlotsService, api: ReturnType<typeof createProjectBoardApi>): () => void;
