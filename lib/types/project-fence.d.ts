/** 解析真实目标；拒绝相对路径、悬空链接和无法遍历的祖先。 */
export declare function canonicalProjectTarget(path: string): Promise<string | undefined>;
/** 返回允许根内的规范目标；调用方应操作返回值，不能再使用未检查的原路径。 */
export declare function fencedProjectTarget(path: string, roots: readonly string[]): Promise<string | undefined>;
/** Resolve an existing directory and its binding key within the primary workspace. */
export declare function resolveWorkspaceFolder(root: string, path: string): Promise<{
    path: string;
    folder: string;
} | undefined>;
