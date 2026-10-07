/**
 * Type shim for the profile half's client module (`src/client/profile/index.js`).
 *
 * Plain JS by inheritance (the former dsh-workspace-profile client bundle);
 * `allowJs` stays off, so this declaration is what tsc sees when the merged
 * client entry imports it. Keep in sync with the JS exports.
 */
import type { ComponentType, ReactNode } from 'react'

/** Options the manage dialog passes to the Workspace Composition panels. */
export interface WorkspaceCompositionSectionProps {
  remote: any
  locale: any
  validateRoute: (provider: string, model: string, reasoningEffort?: string) => Promise<unknown>
  /** Dialog mode: pin the panels to one workspace (hides the picker header). */
  fixedWorkspaceId?: string
  /** Dialog mode: the dialog's tab strip decides which panel shows. */
  controlledTab?: 'workspace' | 'skills' | 'subagents'
}

/** Mount the always-on client runtime (Remote namespace + locale dictionaries). */
export function mountProfileRuntime(ctx: any): void
/** Mount the `@子代理` mention source (profile feature on). */
export function mountProfileMentions(ctx: any): () => void

export const WorkspaceCompositionSection: ComponentType<WorkspaceCompositionSectionProps>
export const SectionBoundary: ComponentType<{ children?: ReactNode }>
/** The platform-styled horizontal tab strip (transparent, accent underline). */
export const SectionTabs: ComponentType<{
  tabs: ReadonlyArray<{ id: string; label: string; dot?: boolean }>
  activeId: string
  onSelect: (id: string) => void
}>

export function unwrap(result: any): any
export function failureOf(error: unknown): { message: string }
export function labelOf(vocabulary: ReadonlyArray<{ id: string; label: string }>, id: string): string
export const DICTS: Record<string, Record<string, string>>
export const TYPERT_REMOTE: unknown
export const INVOCATIONS: readonly string[]
export const SUBAGENT_TEMPLATES: ReadonlyArray<Record<string, unknown>>
export function templateFormPatch(template: any): Record<string, unknown>
export function subagentFormPayload(form: any, mode: string): Record<string, unknown>
export function resolveTemplateRoute(template: any, models: any): any
export function matchModelSpec(models: any, provider: string, model: string): any
export function createMentionSource(deps: any): any
export function mentionRows(snapshot: any): any[]
export function matchMentionReference(line: string): any
export function parseMentionLine(line: string): any
export function mentionMatches(query: string, rows: any[]): any[]
export function invalidateMentions(): void
export const MENTION_SOURCE_NAME: string
export const MENTION_TRIGGER: string

export const Select: ComponentType<any>
