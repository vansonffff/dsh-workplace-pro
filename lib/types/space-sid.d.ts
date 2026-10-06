/**
 * The workspace's write SID derivation. Kept apart from `dirs-config.ts`
 * (which the seam and the fs provider import) so those bundles never pull
 * in the windows-acl/koffi dependency — only the confinement runner needs
 * the SID.
 * @module dsh-workplace-pro/space-sid
 */
/**
 * The workspace's write SID: derived from the config file's canonical
 * directory plus the workspace id — a distinct identity per workspace that
 * never collides with any single root's workspace SID (a core session
 * granted only its own workspace SID cannot follow a workspace root's ACE
 * into another root of the recorded set).
 */
export declare function workspaceDirsWriteSid(workspaceId: string): string;
