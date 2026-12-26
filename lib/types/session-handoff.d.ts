import type { ProjectModelRoute } from './project-board-types.ts';
/** 会话交接请求（host 侧实现，Web 端只能传字段，不能指定权限根）。 */
export interface SessionHandoffRequest {
    workspaceId: string;
    folder: string;
    directory: string;
    sourceSessionId: string;
    title?: string;
    route?: ProjectModelRoute;
    note?: string;
    saveFile?: boolean;
    autoSend?: boolean;
}
/** 会话交接结果。 */
export interface SessionHandoffResult {
    sessionId: string;
    title: string;
    draftPrompt: string;
    handoffFile?: string;
}
/** 交接可接受的最小消息形状（与宿主 `Message` 结构兼容）。 */
export interface HandoffMessageLike {
    role: 'user' | 'assistant' | string;
    content: string | readonly {
        type: string;
        text?: string;
    }[];
    source?: {
        kind?: string;
    };
}
/** 交接纪要生成选项。 */
export interface SessionHandoffOptions {
    /** 原会话标题，缺省按「未命名会话」处理。 */
    title?: string;
    /** 原会话 ID，用于标题里的短 ID 与纪要来源追溯。 */
    sessionId?: string;
    /** 项目目录绝对路径（文件核验的围栏根）。 */
    projectPath: string;
    /** 用户附带的补充要求。 */
    note?: string;
    /** 保留的最近轮次，默认 8。 */
    maxTurns?: number;
    /** 纪要正文总字数上限，默认 6000。 */
    maxChars?: number;
}
/** 生成结果：Markdown 正文 + 核验过的项目内相对路径。 */
export interface SessionHandoffPacket {
    markdown: string;
    files: string[];
    title: string;
}
/** 默认保留轮次。 */
export declare const HANDOFF_DEFAULT_TURNS = 8;
/** 默认正文字符上限。 */
export declare const HANDOFF_DEFAULT_CHARS = 6000;
/** 核验路径上限。 */
export declare const HANDOFF_MAX_FILES = 20;
/** 交接纪要落盘目录（相对项目目录）。 */
export declare const HANDOFF_DIRECTORY: string;
/**
 * 核验文本里的项目内文件引用。
 * @param projectPath 项目目录（绝对、已规范）。
 * @param text 待扫描文本。
 * @returns 去重后的相对路径（最多 {@link HANDOFF_MAX_FILES} 条）。
 */
export declare function verifyHandoffFiles(projectPath: string, text: string): Promise<string[]>;
/**
 * 生成会话交接纪要。
 * @param messages 会话消息数组（宿主 `Message` 结构或测试替身）。
 * @param options 交接选项（项目目录必填）。
 * @returns Markdown 正文、核验文件列表与标题。
 */
export declare function buildSessionHandoffPacket(messages: readonly HandoffMessageLike[], options: SessionHandoffOptions): Promise<SessionHandoffPacket>;
/** 生成 `handoff-YYYYMMDD-HHMM.md`（本地时间）。 */
export declare function handoffFileStamp(now?: Date): string;
/**
 * 把交接纪要写入 `<项目>/Agents/过程稿/`。
 * 同名文件已存在时追加 `-2`、`-3`……，绝不覆盖旧纪要。
 * @param projectPath 项目目录绝对路径。
 * @param markdown 纪要正文。
 * @returns 相对项目目录的落盘路径（正斜杠）。
 */
export declare function saveHandoffMarkdown(projectPath: string, markdown: string): Promise<string>;
/**
 * 落盘/未落盘两种形态的交接提示词。
 * @param relPath 落盘返回的相对路径（未落盘时传 undefined）。
 * @param markdown 纪要正文（未落盘时作为提示词本体）。
 * @param note 用户补充要求。
 * @param sourceSessionId 原会话 ID（落盘模式下附加于引导语中）。
 */
export declare function handoffDraftPrompt(relPath: string | undefined, markdown: string, note?: string, sourceSessionId?: string): string;
