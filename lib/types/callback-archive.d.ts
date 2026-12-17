/** 小于等于该长度的回复全文内联回传。 */
export declare const INLINE_FULL_LIMIT = 4000;
/** 长回复的结构化摘要上限。 */
export declare const STRUCTURED_SUMMARY_LIMIT = 4000;
/** 单个轮次保存在内存里的助手文本上限。 */
export declare const CALLBACK_MEMORY_LIMIT = 200000;
/**
 * 合并同一受托轮次内多步 `assistant/message` 的助手文本。
 *
 * - 相邻重复、前序前缀包容（流式片段被再次整段回报）时只留较长的一份；
 * - 段落级的首尾重叠也只保留一次；
 * - 其余按空行拼接，保留每一步的实质内容。
 */
export declare function mergeAssistantText(previous: string, next: string): string;
/** 内存上限保护：超过上限时保留头部与尾部，中间标注截断。 */
export declare function capCallbackText(text: string, limit?: number): string;
/** 提取 Markdown 1–3 级标题（跳过围栏代码块），带行首偏移。 */
export declare function extractHeadings(text: string): {
    level: number;
    title: string;
    start: number;
}[];
/**
 * 结构化摘要：头部标注原文长度与落盘相对路径，再给标题纲要与头尾重点节选。
 * 摘要总长不超过 {@link STRUCTURED_SUMMARY_LIMIT}。
 */
export declare function summarizeCallbackReply(reply: string, archiveRelPath?: string): string;
/** 超长回执在项目内的相对落盘目录。 */
export declare const CALLBACK_ARCHIVE_FOLDER = "Agents/\u8FC7\u7A0B\u7A3F/callbacks";
/**
 * 把超长回执无损落盘到 `<project>/Agents/过程稿/callbacks/`。
 *
 * 路径先经 {@link fencedProjectTarget} 围栏校验；写入采用 `wx`，重名时递增
 * `-2`、`-3`……绝不覆盖旧件。
 * @returns 相对项目根目录的落盘路径与供主会话使用的结构化摘要。
 */
export declare function archiveCallbackReply(project: string, taskKey: string, reply: string, now?: Date): Promise<{
    archiveRelPath: string;
    summary: string;
}>;
