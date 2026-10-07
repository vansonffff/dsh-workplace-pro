// 工作区配置客户端公共入口：组件、运行时与提及源的物理装配。
export { Select } from './select.js';
export { mountProfileRuntime, mountProfileMentions } from './runtime.js';
export { WorkspaceCompositionSection } from './section.js';
export { SectionTabs, SectionBoundary, unwrap, failureOf, labelOf } from './helpers.js';
export { DICTS } from './copy.js';
export { TYPERT_REMOTE, INVOCATIONS } from '../../../typert.remote-client.js';
export { SUBAGENT_TEMPLATES, templateFormPatch, subagentFormPayload, resolveTemplateRoute, matchModelSpec } from './templates.js';
export { createMentionSource, mentionRows, matchMentionReference, parseMentionLine, mentionMatches, invalidateMentions, MENTION_SOURCE_NAME, MENTION_TRIGGER } from './mentions.js';
