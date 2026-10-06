import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { Message, UserMessage } from '@deepseek-ai/dsh-llm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  composeWorkspaceContextText,
  computeWorkspaceReminder,
  foldWorkspaceContext,
  hasIdenticalInjection,
  PLUGIN_NAME,
  REMINDER_SOURCE_KIND,
} from '../src/context-injection.ts'
import type { WorkspaceDirs } from '../src/dirs-config.ts'
import { seedDirs } from './helpers/dirs-test-db.ts'

/**
 * A minimal fake of the live-session face the fold reads: header cwd plus the
 * model-visible derived history (real `Session.deriveMessages`). The real
 * Session exposes NO `events` array, and 0.1.7-rc.1 deprecates the synchronous
 * per-event readers (`eventAt` / `snapshotEvents`), so the fake deliberately
 * offers NEITHER — the dedup has to work through `deriveMessages()` alone, and
 * a regression back to `eventAt` fails here instead of silently passing.
 */
function fakeSession(cwd: string | undefined, derived: readonly Message[] = []) {
  return {
    header: { cwd },
    deriveMessages: (): readonly Message[] => derived,
  }
}

/**
 * One derived user message tagged like a reminder from the given producer kind.
 * The default is the shipped kind, which is also the kind the released V3→V4
 * conversion assigns to this plugin's legacy `{kind:'plugin',plugin}` source.
 */
function injectedMessage(contentText: string, kind: string = REMINDER_SOURCE_KIND): UserMessage {
  return {
    id: `e-${contentText.length}-${kind}`,
    role: 'user',
    content: [{ type: 'text', text: contentText }],
    source: { kind },
  } as unknown as UserMessage
}

/** A bare user message shaped like `createUserMessage` output. */
function message(text: string): UserMessage {
  return {
    id: `m-${text.length}-${Math.random()}`,
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: 'plugin:dsh-multi-project' },
  } as unknown as UserMessage
}

/** An enter decision carrying the given messages. */
function enter(...messages: UserMessage[]) {
  return { kind: 'enter' as const, messages: [...messages] }
}

const dir = mkdtempSync(join(tmpdir(), 'dsh-workplace-pro-test-'))
const rootA = join(dir, 'root-a')
const rootB = join(dir, 'root-b')
const elsewhere = join(dir, 'elsewhere')
const configPath = join(dir, 'dirs.json')

const record = (path: string, dirs: string[]): WorkspaceDirs => ({ path, dirs })

function writeConfig(workspaces: Record<string, WorkspaceDirs>) {
  seedDirs(configPath, workspaces)
}

beforeEach(() => {
  mkdirSync(rootA, { recursive: true })
  mkdirSync(rootB, { recursive: true })
  mkdirSync(elsewhere, { recursive: true })
  process.env.DSH_CODEX_PROJECT_CONFIG = configPath
})

afterEach(() => {
  delete process.env.DSH_CODEX_PROJECT_CONFIG
})

describe('composeWorkspaceContextText', () => {
  it('renders a <system-reminder> block listing the workspace and every dir', () => {
    const text = composeWorkspaceContextText('w1', record(rootA, [rootB]), rootA)
    expect(text.startsWith('<system-reminder>')).toBe(true)
    expect(text.endsWith('</system-reminder>')).toBe(true)
    expect(text).toContain('Workspace sharing')
    expect(text).toContain('associated with these directories')
    expect(text).toContain(`${rootA} (current session workspace)`)
    expect(text).toContain(`- ${rootB}`)
  })

  it('marks the current workspace by canonical comparison, not configured spelling', () => {
    // The configured path is spelled in the wrong case; the canonical workspace
    // still wins the marker (Windows lookups are case-insensitive).
    const text = composeWorkspaceContextText('w1', record(rootA.toLowerCase(), [rootB]), rootA)
    expect(text).toContain(`- ${rootA.toLowerCase()} (current session workspace)`)
    expect(text).not.toContain(`- ${rootB.toLowerCase()} (current session workspace)`)
  })

  it('silently skips vanished dirs without a missing marker', () => {
    const vanished = join(dir, 'vanished')
    const text = composeWorkspaceContextText('w1', record(rootA, [vanished, rootB]), rootA)
    expect(text).toContain(`- ${rootB}`)
    expect(text).not.toContain(vanished)
    expect(text).not.toContain('missing')
  })

  it('notes the additional dirs share the main workspace permission', () => {
    // The reminder carries a permission hint: the additional dirs are governed
    // by the same workspace-write boundary as the main workspace. It equates
    // the additional dirs' permission with the main root's — it does NOT claim
    // elevation beyond that boundary.
    const text = composeWorkspaceContextText('w1', record(rootA, [rootB]), rootA)
    expect(text).toContain('same permissions as the main workspace')
    // Never over-claims: no read/write on arbitrary files, no full/unrestricted
    // access, and no claim that the extra dir is the workspace root.
    expect(text).not.toContain('读写权限')
    expect(text).not.toContain('可读写')
    expect(text).not.toContain('unrestricted')
    expect(text).not.toContain('full access')
  })

  it('never embeds file contents (AGENTS.md summaries are out of scope)', () => {
    const text = composeWorkspaceContextText('w1', record(rootA, [rootB]), rootA)
    expect(text).not.toContain('AGENTS')
    expect(text).not.toMatch(/```/)
  })
})

describe('hasIdenticalInjection', () => {
  const probe = message('same')

  it('detects an identical injection already in the derived history', () => {
    const session = fakeSession(rootA, [injectedMessage('same')])
    expect(hasIdenticalInjection(session, probe)).toBe(true)
  })

  it('returns false when the derived content differs', () => {
    const session = fakeSession(rootA, [injectedMessage('different')])
    expect(hasIdenticalInjection(session, probe)).toBe(false)
  })

  it('returns false when the derived message came from another plugin', () => {
    const session = fakeSession(rootA, [injectedMessage('same', 'plugin:other-plugin')])
    expect(hasIdenticalInjection(session, probe)).toBe(false)
  })

  it('returns false on an empty derived history', () => {
    expect(hasIdenticalInjection(fakeSession(rootA), probe)).toBe(false)
  })

  it('treats only user-role reminders as the authoritative prior state', () => {
    // Falsifiable on purpose: the NEWEST plugin-sourced message here is a
    // non-user one whose content matches the probe, so dropping the role filter
    // makes the fold read it as the authoritative prior reminder and skip —
    // while the actual newest USER reminder says something else. (A probe built
    // only from non-plugin turns would pass with or without the filter.)
    const notUser = {
      id: 'd-1',
      role: 'developer',
      content: [{ type: 'text', text: 'same' }],
      source: { kind: REMINDER_SOURCE_KIND },
    } as unknown as Message
    const derived = [injectedMessage('stale'), notUser]
    expect(hasIdenticalInjection(fakeSession(rootA, derived), probe)).toBe(false)
  })

  it('ignores plugin-free non-user messages in the derived history', () => {
    // The derived history carries the system prompt and assistant turns too.
    const assistant = {
      id: 'a-1',
      role: 'assistant',
      content: [{ type: 'text', text: 'same' }],
      source: { kind: 'model', provider: 'p', model: 'm' },
    } as unknown as Message
    const system = {
      id: 's-1',
      role: 'system',
      content: [{ type: 'text', text: 'same' }],
      source: { kind: 'system-prompt' },
    } as unknown as Message
    expect(hasIdenticalInjection(fakeSession(rootA, [system, assistant]), probe)).toBe(false)
  })

  it('reads the derived history through deriveMessages, not eventAt or an events array', () => {
    // Regression: the sanctioned read face is `Session.deriveMessages()`. The
    // fake shares only `header` and `deriveMessages` — no `events` array and no
    // deprecated `eventAt` reader — so a call back into the deprecated
    // synchronous readers throws here instead of passing silently.
    const session = fakeSession(rootA, [injectedMessage('same')])
    expect('events' in session).toBe(false)
    expect('eventAt' in session).toBe(false)
    expect('surface' in session).toBe(false)
    expect(hasIdenticalInjection(session, probe)).toBe(true)
  })

  it('compares against the newest plugin reminder when several exist', () => {
    // A stale identical reminder further up is superseded by a newer different
    // one: the model is out of date, so an identical top-of-history message is
    // not a reason to skip.
    const derived = [injectedMessage('same'), injectedMessage('different')]
    expect(hasIdenticalInjection(fakeSession(rootA, derived), probe)).toBe(false)
  })

  it('recognises a reminder the V3→V4 conversion lifted out of the legacy wrapper', () => {
    // Continuity across the upgrade: a reminder already durable in a released
    // V3 log arrives here as {kind:'plugin:dsh-multi-project'} (the `plugin`
    // field is dropped by the conversion), and dedup must still see it — else
    // every resumed pre-upgrade session folds one redundant reminder.
    const text = composeWorkspaceContextText('w1', record(rootA, [rootB]), rootA)
    const converted = {
      id: 'legacy-1',
      role: 'user',
      content: [{ type: 'text', text }],
      source: { kind: 'plugin:dsh-multi-project' },
    } as unknown as Message
    expect(hasIdenticalInjection(fakeSession(rootA, [converted]), message(text))).toBe(true)
  })
})

describe('computeWorkspaceReminder', () => {
  it('builds a user-role plugin message listing the record roots', () => {
    writeConfig({ w1: record(rootA, [rootB]) })
    const reminder = computeWorkspaceReminder(rootA)
    expect(reminder).toBeDefined()
    expect(reminder!.role).toBe('user')
    expect(reminder!.source).toEqual({ kind: 'plugin:dsh-multi-project' })
    const text = (reminder!.content[0] as { type: 'text'; text: string } | undefined)?.text
    expect(text).toContain(rootA)
    expect(text).toContain(rootB)
  })

  it('writes a source V4 admission accepts (never the retired `plugin` wrapper)', () => {
    // Host rule — dsh-session-format-v3-to-v4, "Producer attribution": an
    // interpreted message slot requires an object source with a nonempty,
    // non-`plugin` kind ("format v4 message requires a producer-owned source
    // kind"), and dsh-session-persistence-jsonl runs that admission over EVERY
    // committed row while decoding. A reminder carrying the retired wrapper
    // therefore makes its whole session un-restorable — which is exactly what a
    // session that lists fine but opens blank looks like.
    writeConfig({ w1: record(rootA, [rootB]) })
    const source = computeWorkspaceReminder(rootA)!.source as unknown as Record<string, unknown>
    expect(typeof source.kind).toBe('string')
    expect((source.kind as string).length).toBeGreaterThan(0)
    expect(source.kind).not.toBe('plugin')
    expect(Object.hasOwn(source, 'plugin')).toBe(false)
  })

  it('uses the exact kind the released V3→V4 conversion assigns to the legacy wrapper', () => {
    // Pre-upgrade reminders in durable logs went out as
    // {kind:'plugin', plugin:'dsh-multi-project'}; the conversion rewrites them
    // to `plugin:` + the plugin name. Using that literal here is what keeps the
    // dedup matching across the upgrade (a different kind would fold one
    // redundant reminder into every resumed session).
    //
    // The literal deliberately does NOT follow PLUGIN_NAME: sessions persisted
    // by the former dsh-multi-project carry `plugin:dsh-multi-project`, and the
    // merge into dsh-workplace-pro keeps it as an external contract.
    writeConfig({ w1: record(rootA, [rootB]) })
    expect(computeWorkspaceReminder(rootA)!.source).toEqual({ kind: 'plugin:dsh-multi-project' })
  })

  it('returns undefined for a record without additional dirs', () => {
    writeConfig({ w1: record(rootA, []) })
    expect(computeWorkspaceReminder(rootA)).toBeUndefined()
  })

  it('returns undefined for a workspace outside every record', () => {
    writeConfig({ w1: record(rootA, [rootB]) })
    expect(computeWorkspaceReminder(elsewhere)).toBeUndefined()
  })

  it('returns undefined when no records are configured', () => {
    writeConfig({})
    expect(computeWorkspaceReminder(rootA)).toBeUndefined()
  })

  it('returns undefined without a session cwd', () => {
    writeConfig({ w1: record(rootA, [rootB]) })
    expect(computeWorkspaceReminder(undefined)).toBeUndefined()
  })
})

describe('foldWorkspaceContext', () => {
  it('folds the reminder right after the claimed user message', () => {
    writeConfig({ w1: record(rootA, [rootB]) })
    const user = message('hello')
    const folded = foldWorkspaceContext(enter(user), [user], fakeSession(rootA))
    expect(folded.kind).toBe('enter')
    if (folded.kind !== 'enter') return
    expect(folded.messages).toHaveLength(2)
    expect(folded.messages[0]).toBe(user)
    const text = (folded.messages[1]!.content[0] as { type: 'text'; text: string }).text
    expect(text.startsWith('<system-reminder>')).toBe(true)
    expect(text).toContain(rootA)
    expect(text).toContain(rootB)
  })

  it('folds after the whole claimed batch when several messages were claimed', () => {
    writeConfig({ w1: record(rootA, [rootB]) })
    const first = message('first')
    const second = message('second')
    const folded = foldWorkspaceContext(enter(first, second), [first, second], fakeSession(rootA))
    expect(folded.kind).toBe('enter')
    if (folded.kind !== 'enter') return
    expect(folded.messages.map(item => item.content)).toEqual([
      first.content,
      second.content,
      expect.anything(),
    ])
  })

  it('keeps driver-appended runtime context after the reminder', () => {
    writeConfig({ w1: record(rootA, [rootB]) })
    const user = message('hello')
    const runtime = message('runtime-context')
    const folded = foldWorkspaceContext(enter(user, runtime), [user], fakeSession(rootA))
    expect(folded.kind).toBe('enter')
    if (folded.kind !== 'enter') return
    expect(folded.messages[0]).toBe(user)
    expect((folded.messages[1]!.content[0] as { type: 'text'; text: string }).text).toContain('<system-reminder>')
    expect(folded.messages[2]).toBe(runtime)
  })

  it('does not fold a rejected step', () => {
    writeConfig({ w1: record(rootA, [rootB]) })
    const user = message('hello')
    const decision = { kind: 'reject' as const }
    expect(foldWorkspaceContext(decision, [user], fakeSession(rootA))).toBe(decision)
  })

  it('does not fold a step that claimed no user messages', () => {
    writeConfig({ w1: record(rootA, [rootB]) })
    const folded = foldWorkspaceContext(enter(), [], fakeSession(rootA))
    expect(folded.kind).toBe('enter')
    if (folded.kind !== 'enter') return
    expect(folded.messages).toHaveLength(0)
  })

  it('seeds the reminder despite prior identical-injection short-circuit happening per text', () => {
    // Fold is text-idempotent: identical text already in the derived history short-circuits.
    writeConfig({ w1: record(rootA, [rootB]) })
    const user = message('hello')
    const text = composeWorkspaceContextText('w1', record(rootA, [rootB]), rootA)
    const resumed = fakeSession(rootA, [injectedMessage(text)])
    const folded = foldWorkspaceContext(enter(user), [user], resumed)
    expect(folded.kind).toBe('enter')
    if (folded.kind !== 'enter') return
    expect(folded.messages).toHaveLength(1)
  })

  it('re-injects when the directory list changed since the last injection', () => {
    // The derived history carries the OLD text (before rootB was added), so the
    // new text differs and folds again — this powers refresh-on-change.
    const oldText = composeWorkspaceContextText('w1', record(rootA, []), rootA)
    // Now the config has rootB too; the freshly computed text differs.
    writeConfig({ w1: record(rootA, [rootB]) })
    const user = message('hello')
    const session = fakeSession(rootA, [injectedMessage(oldText)])
    const folded = foldWorkspaceContext(enter(user), [user], session)
    expect(folded.kind).toBe('enter')
    if (folded.kind !== 'enter') return
    expect(folded.messages).toHaveLength(2)
    const text = (folded.messages[1]!.content[0] as { type: 'text'; text: string }).text
    expect(text).toContain(rootB)
  })

  it('does not fold for a record without dirs (only multiple-dir records apply)', () => {
    writeConfig({ w1: record(rootA, []) })
    const user = message('hello')
    const folded = foldWorkspaceContext(enter(user), [user], fakeSession(rootA))
    expect(folded.kind).toBe('enter')
    if (folded.kind !== 'enter') return
    expect(folded.messages).toHaveLength(1)
  })

  it('does not fold without a session cwd', () => {
    writeConfig({ w1: record(rootA, [rootB]) })
    const user = message('hello')
    const folded = foldWorkspaceContext(enter(user), [user], fakeSession(undefined))
    expect(folded.kind).toBe('enter')
    if (folded.kind !== 'enter') return
    expect(folded.messages).toHaveLength(1)
  })

  it('does not re-inject on a later user message when the directory set is unchanged', () => {
    // Regression for "inject after every user message": once the reminder is in
    // the derived history (an unchanged session), a subsequent user message
    // must not fold another identical reminder. The fixture carries the
    // already-injected reminder as `deriveMessages()` would return it.
    writeConfig({ w1: record(rootA, [rootB]) })
    const text = composeWorkspaceContextText('w1', record(rootA, [rootB]), rootA)
    const session = fakeSession(rootA, [injectedMessage(text)])
    const user = message('hello again')
    const folded = foldWorkspaceContext(enter(user), [user], session)
    expect(folded.kind).toBe('enter')
    if (folded.kind !== 'enter') return
    expect(folded.messages).toHaveLength(1)
  })

  it('re-folds only once when the set changes, then settles back to no-op', () => {
    // End-to-end: seed with rootA only, add rootB via the record change, then a
    // later message with the (now updated) set unchanged must not fold again.
    writeConfig({ w1: record(rootA, [rootB]) })
    const oldText = composeWorkspaceContextText('w1', record(rootA, []), rootA)
    // The derived history already carries the OLD reminder (before rootB was added).
    const session = fakeSession(rootA, [injectedMessage(oldText)])

    const changed = message('the dirs changed')
    const firstFold = foldWorkspaceContext(enter(changed), [changed], session)
    expect(firstFold.kind).toBe('enter')
    if (firstFold.kind !== 'enter') return
    // Newest reminder differs → one injection carrying the updated list.
    expect(firstFold.messages).toHaveLength(2)

    // After that injection lands in the history, another unchanged user message
    // must not fold a duplicate.
    const currentText = composeWorkspaceContextText('w1', record(rootA, [rootB]), rootA)
    const resumed = fakeSession(rootA, [injectedMessage(currentText)])
    const again = message('unchanged after update')
    const secondFold = foldWorkspaceContext(enter(again), [again], resumed)
    expect(secondFold.kind).toBe('enter')
    if (secondFold.kind !== 'enter') return
    expect(secondFold.messages).toHaveLength(1)
  })
})
