import type { Context } from '@deepseek-ai/cordis';
/** Create through the native Workspace, then set the new Agent's effective directory. */
export declare function folderSessionCreator(ctx: Context): ((workspaceId: string, path: string) => Promise<string>) | undefined;
