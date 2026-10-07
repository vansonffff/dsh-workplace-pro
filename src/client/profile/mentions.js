import { unwrap, failureOf } from './helpers.js';
import { token } from './tokens.js';


    // ── `@子代理` ───────────────────────────────────────────────────────────
    //
    // The `@` trigger source that lets a user address a Workspace Subagent
    // directly. Everything below is *selection*; nothing below runs anything.
    // A pick, a typed `@key ` and the menu all end in the same place — a
    // `CommandClaim` whose `submit` sends `/agent <key> <task>` to the Host — so
    // the model tool, `/agent` and `@` share one execution path and cannot
    // drift on the preflight, the depth cap, cancellation or disposal.
    //
    // ## The two platform facts this design is built on, both read from source
    //
    // - **`matchEnter` is not reached for an `@` draft today.** The composer's
    //   submit machine adjudicates only drafts that start with `/`
    //   (`ui-conversation`, `SubmitMachine.onEnter`: `if (trimmed.startsWith("/"))`
    //   → `adjudicate`), so a leading `@码农 修一下` is submitted as an ordinary
    //   message unless something claims it first. It is `matchSpace` that fires
    //   for `@`: the controller's `onSpace()` polls every source registered for
    //   the hit's trigger char, with no trigger filter. So typing `@码农` and
    //   then a space is what claims the line, and the user then types the task.
    //   `matchEnter` is still implemented — it is the contract's enter hook and
    //   the adjudicator does iterate `@` sources when it is called — but the
    //   served composer is not the thing that calls it for us.
    // - **The group heading cannot come from `name`.** `name` is the source's
    //   identity (duplicate `(trigger, name)` pairs throw) and the platform
    //   renders `t(source.name)` as the fallback heading. The reader-facing
    //   heading therefore travels on each candidate's `section`, which is the
    //   platform's own mechanism for naming a group in the user's language.

    /** The trigger character this source binds to. */
    const MENTION_TRIGGER = '@';
    /**
     * The source's identity. Fixed by the plan, and load-bearing: it is what the
     * platform keys the group by, so it must not change between releases.
     */
    const MENTION_SOURCE_NAME = 'workspace-subagents';
    /** The command a mention ultimately runs. */
    const MENTION_AGENT_COMMAND = 'agent';

    /**
     * One Session's mention cache.
     *
     * Per Session, because the answer is per Workspace and a Session's Workspace
     * is the thing that decides it: a different Session is a different question,
     * and one cache shared across sessions would answer it with another
     * Workspace's experts.
     *
     * @type {Map<string, any>}
     */
    const MENTION_STATES = new Map();

    /** The settings namespace whose writes invalidate the mention cache. */
    const MENTION_SETTINGS_NAMESPACE = 'workplace-pro';

    /**
     * The cache entry for one Session, created on first use.
     *
     * @param {string} sessionId - the Session.
     * @returns {any} its entry.
     */
    function mentionState(sessionId) {
      let state = MENTION_STATES.get(sessionId);
      if (state === undefined) {
        state = {
          sessionId,
          status: 'cold',
          generation: 0,
          items: [],
          workspaceId: null,
          message: null,
          error: null,
          pending: undefined,
          listeners: new Set(),
        };
        MENTION_STATES.set(sessionId, state);
      }
      return state;
    }

    /**
     * Tell this Session's `subscribeLexicon` listeners that the roll moved.
     *
     * @param {any} state - the cache entry.
     * @returns {void}
     */
    function notifyMention(state) {
      for (const listener of [...state.listeners]) {
        try {
          listener();
        } catch (error) {
          // A listener is the render path. One that throws must not cost the
          // others their notification, and must not escape into the fetch.
          // eslint-disable-next-line no-console
          console.error('[workspace-profile] a lexicon listener failed', error);
        }
      }
    }

    /**
     * Drop cached mention catalogs.
     *
     * Called for every event that can change the answer while the page is open:
     * a local write from the Settings section, any write to this settings
     * namespace from anywhere (including another tab), and a connection reset —
     * the platform's own signal that "wire-derived caches must repull".
     *
     * A `generation` bump is what makes a late answer from a superseded read
     * harmless: the in-flight fetch checks it before writing, so a reply that
     * arrives after the configuration changed cannot repopulate the cache with
     * the older answer.
     *
     * @param {string} [sessionId] - one Session, or every Session when omitted.
     * @returns {void}
     */
    function invalidateMentions(sessionId) {
      for (const [key, state] of MENTION_STATES) {
        if (sessionId !== undefined && key !== sessionId) continue;
        state.generation += 1;
        state.status = 'cold';
        state.items = [];
        state.pending = undefined;
        notifyMention(state);
      }
    }

    /**
     * Read (or rejoin) the mention catalog for one Session.
     *
     * Concurrent callers share one request: the menu re-asks on every keystroke,
     * and a `@` typed over a cold cache would otherwise issue one Remote call per
     * character. The caller's own `signal` is deliberately **not** used for the
     * fetch — it is superseded on every query change, and cancelling the shared
     * read whenever the user types would mean the cache never filled. The
     * caller's signal is still honoured where it matters: the answer is dropped
     * if that caller has gone away.
     *
     * @param {any} remote - the mounted `remote.workspaceProfile` namespace.
     * @param {string} sessionId - the Session.
     * @returns {Promise<any>} the settled cache entry.
     */
    function loadMentions(remote, sessionId) {
      const state = mentionState(sessionId);
      if (state.status === 'ready' || state.status === 'failed') return Promise.resolve(state);
      if (state.pending !== undefined) return state.pending;

      const generation = state.generation;
      state.status = 'loading';
      state.pending = (async () => {
        try {
          const value = unwrap(await remote.subagentsForSession({ sessionId }));
          if (state.generation !== generation) return state;
          state.workspaceId = value && typeof value.workspaceId === 'string' ? value.workspaceId : null;
          state.items = value && value.available === false ? [] : ((value && value.subagents) || []);
          state.message = value && typeof value.message === 'string' ? value.message : null;
          state.error = null;
          state.status = 'ready';
        } catch (error) {
          if (state.generation !== generation) return state;
          state.error = failureOf(error);
          state.status = 'failed';
        } finally {
          if (state.generation === generation) {
            state.pending = undefined;
            notifyMention(state);
          }
        }
        return state;
      })();
      // A failed read is reported to each awaiting caller; this keeps the shared
      // promise from becoming an unhandled rejection when nobody is waiting.
      state.pending.catch(() => {});
      return state.pending;
    }

    /**
     * Resolve one typed reference against the cache.
     *
     * Key wins outright. A display name is matched only when it is **unique**
     * among enabled definitions: two experts can legitimately share a display
     * name, and guessing which one the user meant would run their work on a
     * coin toss. An ambiguous name is reported as such, and the caller refuses
     * rather than picking — the plan's 重名 rule.
     *
     * @param {any[]} items - the cached mention rows.
     * @param {string} reference - the text after `@`.
     * @returns {{ ok: true, item: any } | { ok: false, reason: 'unknown'|'ambiguous', keys: string[] }} the verdict.
     */
    function matchMentionReference(items, reference) {
      const wanted = typeof reference === 'string' ? reference.trim() : '';
      if (wanted === '') return { ok: false, reason: 'unknown', keys: [] };
      const byKey = items.find((item) => item.key === wanted);
      if (byKey !== undefined) return { ok: true, item: byKey };
      const byName = items.filter((item) => item.name === wanted);
      if (byName.length === 1) return { ok: true, item: byName[0] };
      if (byName.length > 1) {
        return { ok: false, reason: 'ambiguous', keys: byName.map((item) => item.key).sort() };
      }
      return { ok: false, reason: 'unknown', keys: [] };
    }

    /**
     * The menu rows for a query, in the platform's candidate shape.
     *
     * `name` is the **key** and `label` the display name, which is what makes
     * both `@code-expert` and `@代码专家` find the same agent: the platform
     * searches `name` and `label` (and renders the label with the name as a
     * trailing alias when they differ).
     *
     * @param {any[]} items - the cached mention rows.
     * @param {string} query - the live query between `@` and the caret.
     * @param {string} section - the reader-facing group heading.
     * @returns {any[]} the candidates, best match first.
     */
    function mentionRows(items, query, section) {
      const rows = items.map((item) => ({
        name: item.key,
        label: item.name,
        // Route first, then the responsibility line: the two questions a reader
        // has are "which one is this" and "where does it run", and the row is
        // one line wide.
        description: item.routeLabel + ' · ' + item.description,
        section,
        value: item.key,
      }));
      const wanted = typeof query === 'string' ? query.trim().toLowerCase() : '';
      if (wanted === '') return rows;
      return rows
        .filter((row) => mentionMatches(row.name, wanted) || mentionMatches(String(row.label || ''), wanted))
        .sort((a, b) => mentionRank(a.name, wanted) - mentionRank(b.name, wanted)
          || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    }

    /**
     * Whether a query is a case-insensitive, ordered subsequence of a name.
     *
     * Subsequence rather than substring so `@codexprt` still finds
     * `code-expert` — the same matcher the platform's own `/` menu uses for
     * command names, so the two menus feel the same.
     *
     * @param {string} haystack - the name to search.
     * @param {string} needle - the lower-cased query.
     * @returns {boolean} whether it matches.
     */
    function mentionMatches(haystack, needle) {
      const text = haystack.toLowerCase();
      let index = 0;
      for (const character of needle) {
        index = text.indexOf(character, index);
        if (index === -1) return false;
        index += 1;
      }
      return true;
    }

    /**
     * Sort weight: prefix matches first, then by position of the first hit.
     *
     * @param {string} name - the candidate key.
     * @param {string} needle - the lower-cased query.
     * @returns {number} the weight.
     */
    function mentionRank(name, needle) {
      const text = name.toLowerCase();
      return text.startsWith(needle) ? 0 : text.indexOf(needle[0] ?? '') + 1;
    }

    /**
     * Split a leading `@…` line into its reference and its task.
     *
     * Only the *first* whitespace-delimited run is the reference. The rest is the
     * user's prose and is preserved verbatim — collapsing its internal spacing
     * would be editing a task that is about to be handed to a model.
     *
     * @param {string} line - the trimmed draft.
     * @returns {{ reference: string, task: string }|null} the parts, or `null` when
     *   the line is not a leading `@` token.
     */
    function parseMentionLine(line) {
      const text = typeof line === 'string' ? line.trim() : '';
      if (!text.startsWith(MENTION_TRIGGER)) return null;
      const body = text.slice(MENTION_TRIGGER.length);
      const split = body.search(/\s/);
      if (split === -1) return { reference: body, task: '' };
      return { reference: body.slice(0, split), task: body.slice(split + 1) };
    }

    /**
     * Send one `/agent` line and translate its settlement for the composer.
     *
     * The wire answer is `{ commandId, result }`, where `result` is the Host's own
     * `CommandResult` (`dsh-api-remotes/lib/client.js`, the `commands/execute`
     * descriptor). **The settlement is passed through**, because `/agent` reports
     * every dispatch failure as `kind: 'error'` with the reason the user needs —
     * an absent Codex backend, a reference that matches nothing, a refused
     * dispatch. Reporting those as success is the one thing this translation must
     * never do: the plan's §29 "Backend Missing" asks for a clear error, and a
     * failed dispatch settles as an error so the composer keeps the draft (and the
     * claim) instead of consuming it.
     *
     * This deliberately departs from `dsh-client-ui-commands.execute` in one place:
     * that client returns plain success for a handler error when the draft carries
     * no attachments, relying on the Host's `command/done` log rendering as a chat
     * command card. The card is a second surface, not a substitute: the plan's §29
     * asks `@代码专家` to *return* a clear error, and a success settlement also
     * consumes the draft and the claim, so retrying after installing the backend
     * would mean retyping the whole task.
     *
     * Success carries no text on purpose: `SubmitOutcome.text` is optional, the
     * platform's own command client omits it, and a success settlement renders as
     * an `info` notice — echoing the child Agent's whole report into the composer
     * would duplicate the card.
     *
     * @param {any} commands - the mounted `remote.commands` namespace.
     * @param {string} sessionId - the Session scope of the call.
     * @param {string} line - the complete slash-command line.
     * @param {readonly any[]} attachments - serialized draft attachments.
     * @returns {Promise<{ kind: 'success'|'error', text?: string }>} the outcome.
     */
    async function runAgentLine(commands, sessionId, line, attachments) {
      const result = await commands.execute(sessionId, line, attachments ?? []);
      if (result !== null && typeof result === 'object' && result.ok === false) {
        const failure = result.error || {};
        throw new Error('command.execute failed: ' + (failure.code || 'unknown') + ': ' + (failure.message || ''));
      }
      const value = result !== null && typeof result === 'object' && 'ok' in result ? result.value : result;
      if (value === undefined) return { kind: 'error', text: 'unknown or malformed command: ' + line };
      const settled = value !== null && typeof value === 'object' ? value.result : undefined;
      if (settled === null || typeof settled !== 'object') {
        // A value without a settlement is not a shape this composer can report on.
        // Refusing is the safe answer: "success" would claim a dispatch nobody
        // confirmed, and throwing would lose the line that failed.
        return { kind: 'error', text: 'malformed command result: ' + line };
      }
      if (settled.kind === 'success') return { kind: 'success' };
      // Anything else is a failure to report, including a kind this build does not
      // know — an unrecognised settlement is not evidence that the command ran.
      const text = typeof settled.text === 'string' && settled.text !== ''
        ? settled.text
        : 'command failed: ' + line;
      return { kind: 'error', text };
    }

    /**
     * Build the claim a mention produces.
     *
     * The claim's `token` is the spelling the draft keeps (`@码农 `), while the
     * line that actually runs is the command's own (`/agent coding …`). Keeping
     * the two apart is what lets a user write in Chinese and still reach a
     * stable, typeable key.
     *
     * @param {object} input - the claim inputs.
     * @param {any} input.commands - the mounted `remote.commands` namespace.
     * @param {string} input.sessionId - the Session the call is scoped to.
     * @param {string} input.key - the Subagent's key.
     * @param {string} input.shown - the spelling kept in the draft.
     * @param {string} input.askForTask - copy used when Enter arrives with no task.
     * @returns {any} the `CommandClaim`.
     */
    function mentionClaim({ commands, sessionId, key, shown, askForTask }) {
      return {
        // The underlying command is `/agent` — this is what the composer keys
        // per-command copy by, and what the Host actually executes.
        name: MENTION_AGENT_COMMAND,
        token: MENTION_TRIGGER + shown + ' ',
        hint: askForTask + ' /' + MENTION_AGENT_COMMAND + ' ' + key,
        submit: async (args, _actx, attachments) => {
          const task = typeof args === 'string' ? args.trim() : '';
          if (task === '') return { kind: 'error', text: askForTask };
          return runAgentLine(commands, sessionId, '/' + MENTION_AGENT_COMMAND + ' ' + key + ' ' + args, attachments);
        },
      };
    }

    /**
     * Create the `@` trigger source.
     *
     * @param {object} deps - the source's dependencies.
     * @param {any} deps.remote - the `remote.workspaceProfile` namespace.
     * @param {any} deps.commands - the `remote.commands` namespace.
     * @param {Function} deps.t - the locale lookup.
     * @returns {any} the `InputTriggerSource`.
     */
    function createMentionSource({ remote, commands, t }) {
      return {
        trigger: MENTION_TRIGGER,
        name: MENTION_SOURCE_NAME,
        // The heading rides each candidate's `section`; see the section note.
        showGroupTitle: false,

        async candidates(session, req) {
          // Leading only. A mention in the middle of a sentence is prose — the
          // user is talking *about* an agent, not dispatching one — and the plan
          // makes that the rule rather than a preference, so no candidate is
          // offered and the menu never opens there.
          if (req.position !== 'leading') return [];
          const state = await loadMentions(remote, session.sessionId);
          // The caller's signal is superseded on every query change; an aborted
          // ask must not render rows for a query that no longer exists.
          if (req.signal !== undefined && req.signal.aborted) return [];
          if (state.status !== 'ready') return [];
          return mentionRows(state.items, req.query, t('mentionGroup'));
        },

        onPick(pick) {
          if (pick.position !== 'leading') return undefined;
          const key = typeof pick.candidate.value === 'string' && pick.candidate.value !== ''
            ? pick.candidate.value
            : pick.candidate.name;
          const shown = typeof pick.candidate.label === 'string' && pick.candidate.label !== ''
            ? pick.candidate.label
            : key;
          return {
            claim: mentionClaim({
              commands,
              sessionId: pick.session.sessionId,
              key,
              shown,
              askForTask: t('mentionNeedsTask'),
            }),
          };
        },

        matchSpace(session, token) {
          if (typeof token !== 'string' || !token.startsWith(MENTION_TRIGGER)) return undefined;
          // Hot state only, and synchronously: this runs mid-keystroke. A cold
          // cache answers "not mine" rather than starting a fetch nobody can
          // await, and the next space — or the menu — picks it up.
          const state = MENTION_STATES.get(session.sessionId);
          if (state === undefined || state.status !== 'ready') return undefined;
          const found = matchMentionReference(state.items, token.slice(MENTION_TRIGGER.length));
          if (!found.ok) return undefined;
          return {
            claim: mentionClaim({
              commands,
              sessionId: session.sessionId,
              key: found.item.key,
              shown: found.item.name,
              askForTask: t('mentionNeedsTask'),
            }),
          };
        },

        async matchEnter(session, line, signal) {
          const parsed = parseMentionLine(line);
          if (parsed === null) return undefined;
          const state = await loadMentions(remote, session.sessionId);
          if (state.status !== 'ready') return undefined;
          const found = matchMentionReference(state.items, parsed.reference);
          if (found.ok !== true) {
            // An unknown token may well be another source's (`@src/index.js`);
            // an *ambiguous* one is unambiguously ours, and refusing loudly is
            // the whole point — the draft is kept and the notice says what to
            // type instead.
            if (found.reason !== 'ambiguous') return undefined;
            throw new Error(t('mentionAmbiguous', { name: parsed.reference, keys: found.keys.join(', ') }));
          }
          return {
            claim: mentionClaim({
              commands,
              sessionId: session.sessionId,
              key: found.item.key,
              shown: found.item.name,
              askForTask: t('mentionNeedsTask'),
            }),
          };
        },

        warm(session) {
          // Scope birth: fetch once so the first `@` filters locally, and so the
          // lexicons below have a roll to offer. Fire-and-forget by contract.
          void loadMentions(remote, session.sessionId).catch(() => {});
        },

        lexicon(session) {
          const state = MENTION_STATES.get(session.sessionId);
          if (state === undefined || state.status !== 'ready') return undefined;
          // Keys only. The platform's plain-text scan matches `[\w-]+` after the
          // trigger, so a Chinese display name can never be a text reference —
          // offering one would be a list nobody can match. `@code-expert` is.
          return state.items.map((item) => item.key);
        },

        subscribeLexicon(session, listener) {
          const state = mentionState(session.sessionId);
          state.listeners.add(listener);
          return () => {
            state.listeners.delete(listener);
          };
        },
      };
    }

export { MENTION_TRIGGER, MENTION_SOURCE_NAME, MENTION_AGENT_COMMAND, MENTION_STATES, MENTION_SETTINGS_NAMESPACE, mentionState, notifyMention, invalidateMentions, loadMentions, matchMentionReference, mentionRows, mentionMatches, mentionRank, parseMentionLine, runAgentLine, mentionClaim, createMentionSource };
