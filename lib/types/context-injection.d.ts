/**
 * Session context reminder: make the model aware of the additional
 * writable-dir record it works under. Folded into the step that claims the
 * session's user messages, and only when the effective writable set CHANGED
 * since the last reminder this plugin put on the session surface — a fresh
 * session gets one seeding reminder, then nothing further until a directory
 * is added (add-dir) or removed (the manage dialog), which changes the text
 * and thus re-folds on the next user message. No change event is needed: the
 * reminder text is derived purely from the directory set, so a changed set
 * necessarily produces changed text.
 *
 * The reminder carries one short `<system-reminder>` block listing the
 * workspace's main path plus its additional writable directories, and a note
 * that the additional directories are governed by the same workspace-write
 * permission as the main workspace (the plugin grants a workspace-level SID
 * on every surviving root — additional dirs never exceed the main root's
 * boundary, so the model can treat them uniformly). A vanished dir is
 * skipped silently. AGENTS.md summaries are NOT injected: file content is
 * the model's own tool work.
 *
 * Dedup: `hasIdenticalInjection` walks the model-visible derived history
 * (`Session.deriveMessages()`) for the newest plugin reminder from this plugin
 * and compares its content. A resumed session whose surface already carries an
 * identical reminder is not re-seeded; one carrying a stale (different) list
 * gets the current text folded after its next user message. Plain, identical
 * messages between user turns do not stack.
 * @module dsh-workplace-pro/context-injection
 */
import type { PreStepDecision } from '@deepseek-ai/dsh-agent';
import type { Message, UserMessage } from '@deepseek-ai/dsh-llm';
import type { WorkspaceDirs } from './dirs-config.ts';
/** The plugin's identity in injected message sources. */
export declare const PLUGIN_NAME = "dsh-workplace-pro";
/**
 * The producer-declared source kind of this plugin's injected reminders.
 *
 * 0.1.7-rc.1 retired `dsh-llm`'s shared catch-all `plugin` wrapper: the durable
 * message-source vocabulary is now producer-owned, and **native V4 admission
 * REFUSES `source.kind === 'plugin'`** (`dsh-session-format-v3-to-v4`,
 * "Producer attribution": an interpreted message slot requires a nonempty,
 * non-`plugin` kind — enforced while decoding every committed row in
 * `dsh-session-persistence-jsonl`). A reminder written under the old wrapper
 * therefore makes its whole session UNRESTORABLE, which is what a session that
 * lists normally but opens as a blank page looks like from the GUI.
 *
 * `plugin:dsh-multi-project` is the exact kind the released V3→V4 conversion
 * assigns to this plugin's legacy `{ kind: 'plugin', plugin: 'dsh-multi-project' }`
 * source (`plugin:` + the complete original name), so choosing it keeps both
 * properties at once: V4-legal writes, and dedup continuity for reminders that
 * were already durable before the upgrade.
 *
 * It deliberately does NOT follow the package name: sessions persisted by the
 * former dsh-multi-project carry this kind, and renaming it would break dedup
 * (the merge into dsh-workplace-pro, 2026-10, keeps it as an external contract).
 */
export declare const REMINDER_SOURCE_KIND = "plugin:dsh-multi-project";
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        'plugin:dsh-multi-project': {
            kind: 'plugin:dsh-multi-project';
        };
    }
}
/**
 * The minimal live-session face the fold reads: header cwd and the
 * model-visible derived history. Structural mirror of the real `Session`
 * (`agent.session`).
 *
 * The derived history is the non-deprecated read face. 0.1.7-rc.1 deprecates
 * the synchronous per-event readers (`Session.eventAt` / `snapshotEvents` /
 * `ownEvents` — host `dsh-session` README, "Read the log"), while
 * `deriveMessages()` is the documented, incrementally cached projection of the
 * surface into the `Message[]` the model sees. For a `user/message` node that
 * projection is the stored message itself (`deriveEventMessage` returns
 * `event.data`), so this plugin's own reminders appear with their `source`
 * intact — exactly the set the old `surface.nodes` + `eventAt` walk produced.
 * Tests build a fixture with the same shape, so a bug here cannot hide behind
 * a fake-only field.
 */
export interface InjectionSession {
    readonly header: {
        readonly cwd?: string;
    };
    /** The model-visible derived history, oldest first (real `Session.deriveMessages`). */
    deriveMessages(): readonly Message[];
}
/**
 * The model-facing `<system-reminder>` text describing one workspace's
 * writable set: the main workspace path plus every additional dir, then a
 * sentence noting the additional dirs are governed by the same permission as
 * the main workspace. Roots are shown in their configured (canonical-ish)
 * spelling; the current-workspace marker compares canonical forms. Directory
 * list plus the permission hint — no file contents, missing dirs silently
 * skipped. English copy on purpose — the reminder is model-facing prompt
 * text.
 * @param workspaceId - the owning workspace.
 * @param record - the workspace's persisted record.
 * @param canonicalWorkspace - the canonical session workspace.
 * @returns the reminder text, one `<system-reminder>` block.
 */
export declare function composeWorkspaceContextText(workspaceId: string, record: WorkspaceDirs, canonicalWorkspace: string): string;
/**
 * Whether the session already carries this exact reminder as the MOST RECENT
 * injection from this plugin. Walks the model-visible derived history from the
 * tail backwards and stops at the first plugin `user/message` tagged with
 * `PLUGIN_NAME`, comparing its content. Because the reminder text is a pure
 * function of the directory set, an identical newest reminder means the
 * directory set did not change since the last injection → skip; a different
 * one (a stale list on a resumed session, or a set that changed after
 * add-dir / the manage dialog) means the model is out of date → fold again.
 * @param session - the live session (real `Session`: derived messages, not `eventAt`).
 * @param message - the reminder message about to be folded in.
 * @returns true when an equivalent reminder is already the newest one.
 */
export declare function hasIdenticalInjection(session: InjectionSession, message: UserMessage): boolean;
/**
 * Build the reminder for a session cwd, or `undefined` when the workspace is
 * outside every record / has no surviving additional dir.
 * @param cwd - the session's working directory.
 * @returns the reminder user message, or undefined when nothing applies.
 */
export declare function computeWorkspaceReminder(cwd: string | undefined): UserMessage | undefined;
/**
 * Fold the reminder into a proposed step, right after the claimed batch, but
 * only when the directory set changed since the last injection — i.e. the
 * reminder differs from the newest plugin reminder already on the surface.
 * A fresh session seeds once; an unchanged set across later user messages is
 * a no-op; add-dir or the manage dialog changes the set and the next user
 * message re-folds. No-op when the step is rejected, claims no user
 * messages, no record matches, or the identical reminder is already the
 * newest one.
 * @param decision - the pre-step decision produced so far.
 * @param claimed - the messages this step claimed from the inbox.
 * @param session - the live session (dedup via `deriveMessages`).
 * @returns the (possibly rewritten) decision.
 */
export declare function foldWorkspaceContext(decision: PreStepDecision, claimed: readonly UserMessage[], session: InjectionSession): PreStepDecision;
