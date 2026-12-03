import type { ClientSidebarRightService, Context } from './context.ts';
/**
 * Services required before mounting. `slots` / `sidebarRightTabs` /
 * `sidebarRight` are the product's composition and right-sidebar services;
 * `remote` / `locale` are what the profile half's runtime and panels read.
 */
export declare const inject: string[];
/**
 * Client plugin body.
 * @param ctx - the client cordis context (workspaces, slots, right sidebar, remote, locale).
 */
export declare function apply(ctx: Context): void;
export declare function waitForProjectSidebar(store: NonNullable<ClientSidebarRightService['mounted']>, sessionId: string, signal: AbortSignal): Promise<boolean>;
