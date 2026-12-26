/**
 * The unified dispatcher: one lifecycle, two entry points.
 *
 * Both `workspace_subagent` (model-initiated) and `/agent` (human-initiated) go
 * through {@link SubagentDispatcher.dispatch}. That is not tidiness — a second
 * path would drift on exactly the things that are expensive to get wrong: the
 * route preflight, the depth cap, cancellation, and the guarantee that a run is
 * always disposed. A leaked child Agent keeps a session log open and a driver
 * resident; the plan's acceptance matrix calls that out explicitly.
 *
 * ## The lifecycle, in order
 *
 * ```
 * exec.agent → Workspace id → Workspace policy → definition lookup (enabled only)
 *           → backend selection → backend preflight
 *           → persona (spawn only) + assignment compilation
 *           → ctx.subagents.startActivation({ provider, …task, delivery: 'parent' })
 *             (older hosts: ctx.subagents.start(provider, request))
 *           → await result → interpret stopReason → ALWAYS dispose → return
 * ```
 *
 * ## Two backends, two requests, and why they are separate functions
 *
 * The two backends do **not** take the same payload. An out-of-process backend
 * (the official Codex provider is one) advertises `NO_START_CAPABILITIES` — it
 * has no `agentOptions`, `persona`, `maxDepth`, `toolFilter` or `outputSchema`,
 * and the seam *rejects* a request that asks for any of them rather than
 * ignoring it. A single "one request, two backends" body would therefore either
 * fail loudly for every Codex run or quietly send a `spawn`-shaped request to a
 * backend that cannot honour it. {@link buildSpawnRequest} and
 * {@link buildCodexRequest} are the two shapes, written out.
 *
 * ## Failure separation
 *
 * `run.result` and `run.dispose()` fail for different reasons and one must never
 * erase the other. A child that hit its token ceiling still has partial output
 * worth returning; a disposal failure is a resource leak the caller should hear
 * about even though the answer arrived. So both are caught separately and both
 * are reported, the execution outcome first because that is what the caller
 * asked for.
 *
 * ## What is logged
 *
 * Metadata only: child id, key, route, status and timestamps. Never the task
 * text, never case facts, never the result. A delegation prompt routinely
 * contains the most sensitive text in the session, and a log line is the easiest
 * place for it to leak out of the workspace.
 *
 * @module dsh-workspace-profile/subagent-dispatch
 */

import {
  AmbiguousCodexBackendError,
  CodexBackendUnavailableError,
  DelegationBriefError,
  NoWorkspaceContextError,
  UnknownSubagentError,
  WorkspaceProfileError,
} from './errors.js';
import { assessDelegationBrief } from './delegation-brief.js';
import {
  PERSPECTIVE_LABELS,
  PROFILE_LABELS,
  enabledSubagents,
  findSubagent,
  perspectiveLabelOf,
  resolveEffectivePerspective,
  resolveWorkspacePolicy,
  subagentBackend,
  subagentRouteLabel,
} from './policy.js';
import { compilePersona, compileTaskFor } from './subagent-registry.js';

/**
 * The provider name of the in-process DSH child backend.
 *
 * The UI never mentions it for a `spawn` definition: a user chooses a model, not
 * a transport, and a dropdown of `spawn`/`fork`/`acp` would be a question about
 * the harness's internals asked of someone configuring a role.
 */
export const SUBAGENT_PROVIDER = 'spawn';

/**
 * The backend id a definition names when it wants the official Codex provider.
 *
 * This is a value in **our** data model, not a claim about the platform's
 * registry key — see {@link resolveCodexProvider} for how the two are related.
 */
export const CODEX_BACKEND = 'codex';

/**
 * How a registered provider name is recognised as the Codex backend.
 *
 * Case-insensitive on the whole name: `codex`, `Codex`, `CODEX`. Deliberately
 * narrow. A substring match (`codex-acp`, `my-codex-fork`) would let any
 * provider that merely mentions Codex in its name receive the user's work, and
 * this plugin's rule is that it never chooses a transport the user did not.
 */
const CODEX_PROVIDER_NAME = /^codex$/i;

/**
 * The fixed recursion cap.
 *
 * The cap is on the *child's* depth, so a top-level session's children sit at
 * depth 1 and a child's children at 2. Three therefore allows a grandchild and
 * stops there, which bounds the fan-out cost of a recursive delegation without
 * forbidding the two-level research pattern the product is for.
 *
 * It applies to the `spawn` backend only: `maxDepth` is a start capability an
 * out-of-process backend does not advertise, so a Codex request carrying it
 * would be refused outright.
 */
export const SUBAGENT_MAX_DEPTH = 3;

/**
 * The request keys the Codex backend cannot honour.
 *
 * Each corresponds one-to-one to a start capability in `SubagentCapabilities`,
 * and the seam rejects a request that asks for one rather than silently dropping
 * it. Kept as data so {@link buildCodexRequest} can assert it *by key* instead
 * of by eyeball.
 *
 * @type {readonly string[]}
 */
export const CODEX_UNSUPPORTED_REQUEST_KEYS = Object.freeze([
  'agentOptions',
  'outputSchema',
  'maxDepth',
  'toolFilter',
  'persona',
]);

/**
 * The provider names this deployment has registered, without throwing.
 *
 * @param {any} subagents - the `ctx.subagents` service, or `undefined`.
 * @returns {string[]} the registered names; `[]` when the table cannot be read.
 */
export function registeredProviderNames(subagents) {
  if (subagents === undefined || typeof subagents.list !== 'function') return [];
  try {
    const names = subagents.list();
    return Array.isArray(names) ? names.map((name) => String(name)) : [];
  } catch {
    // A table that cannot be enumerated is reported as "none known": the error
    // the caller then receives names the registered set as empty, which is the
    // only thing this function can actually establish.
    return [];
  }
}

/**
 * The method names a service exposes, for an API-drift diagnostic.
 *
 * `subagents.start is not a function` names neither the plugin nor what the
 * service does offer, so the reader has to unpack the host to find out whether
 * the seam was renamed or the service is simply absent. Listing the actual
 * methods turns that into a message the reader can act on: either the method
 * moved, or it is right there under another name.
 *
 * @param {any} service - the service instance, or `undefined`.
 * @returns {string[]} its callable member names, sorted.
 */
export function exposedMethodNames(service) {
  /** @type {Set<string>} */
  const names = new Set();
  for (
    let object = service;
    object !== null && object !== undefined && object !== Object.prototype;
    object = Object.getPrototypeOf(object)
  ) {
    for (const name of Object.getOwnPropertyNames(object)) {
      if (name === 'constructor') continue;
      const descriptor = Object.getOwnPropertyDescriptor(object, name);
      if (descriptor !== undefined && typeof descriptor.value === 'function') names.add(name);
    }
  }
  return [...names].sort();
}

/**
 * The reason a `subagents` service cannot start a run, worded for its reader.
 *
 * Host API drift used to surface as a bare `TypeError` that named neither the
 * tool nor the plugin; this message names both, states that the task and the
 * model are not implicated, and lists the methods the live service actually
 * exposes.
 *
 * @param {any} subagents - the live service.
 * @param {string} detail - what is missing, as a clause.
 * @returns {WorkspaceProfileError} the diagnostic.
 */
function subagentApiDriftError(subagents, detail) {
  const methods = exposedMethodNames(subagents);
  return new WorkspaceProfileError(
    'subagent-api-drift',
    `the host's \`subagents\` service cannot start a Subagent the way dsh-workplace-pro calls it: ${detail}. ` +
      'This is a host/plugin API mismatch, not a task, model or configuration problem. ' +
      `The live service exposes: ${methods.length === 0 ? 'no methods' : methods.join(', ')}. ` +
      'Update dsh-workplace-pro to a build that matches this DSH version, or install a DSH version whose ' +
      '`subagents` service provides `startActivation`.',
    { methods },
  );
}

/** What is missing when the service has neither start seam. */
const NO_START_SEAM = 'it has neither `startActivation(spec)` (current DSH) nor `start(provider, request)` (legacy)';

/**
 * Refuse an incompatible `subagents` service before any child resource exists.
 *
 * Called in the dispatch preflight, where nothing needs unwinding: the two
 * methods below are the only way this plugin starts a run, and a host that
 * offers neither must fail as a diagnosable incompatibility rather than as a
 * `TypeError` from whichever property happened to be read first.
 *
 * @param {any} subagents - the live service; a missing service is the caller's error to report.
 * @throws {WorkspaceProfileError} `subagent-api-drift` when the seam is unusable.
 */
export function assertSubagentSeam(subagents) {
  if (subagents === undefined || subagents === null) return;
  if (typeof subagents.getProvider !== 'function') {
    throw subagentApiDriftError(
      subagents,
      'it has no `getProvider(name)`, so the plugin cannot tell whether the provider it needs is registered',
    );
  }
  if (typeof subagents.startActivation !== 'function' && typeof subagents.start !== 'function') {
    throw subagentApiDriftError(subagents, NO_START_SEAM);
  }
}

/**
 * The registered provider a Codex Subagent should run on, if there is one.
 *
 * ## Why this is detected rather than assumed
 *
 * The official Codex provider package is not part of every DSH distribution, and
 * this plugin neither installs it nor depends on it. It also cannot import it to
 * ask what name it registers under: the provider is mounted into
 * `ctx.subagents` by the *deployment's* composition, and the registration name
 * is that composition's choice. So "is a Codex backend available here" is
 * answered from the live provider table, in this order:
 *
 * 1. the exact name `codex` — what the platform's own naming convention produces
 *    (the in-process backend is registered as `spawn`, i.e. its short id);
 * 2. otherwise the **unique** registered name equal to `codex` in another letter
 *    case.
 *
 * Two names matching is an error rather than a coin toss
 * ({@link AmbiguousCodexBackendError}). No match is `undefined`, which the
 * caller turns into {@link CodexBackendUnavailableError} — never into a
 * fallback.
 *
 * @param {any} subagents - the `ctx.subagents` service, or `undefined`.
 * @returns {string|undefined} the provider name to start, or `undefined`.
 * @throws {AmbiguousCodexBackendError} when more than one name matches.
 */
export function resolveCodexProvider(subagents) {
  if (subagents === undefined) return undefined;
  if (typeof subagents.getProvider === 'function') {
    try {
      if (subagents.getProvider(CODEX_BACKEND) !== undefined) return CODEX_BACKEND;
    } catch {
      // Fall through to the name scan: a lookup that throws is not evidence that
      // a Codex provider is absent, and the scan asks the same question through
      // the documented listing API.
    }
  }
  const candidates = registeredProviderNames(subagents).filter((name) => CODEX_PROVIDER_NAME.test(name));
  if (candidates.length > 1) throw new AmbiguousCodexBackendError(candidates);
  return candidates[0];
}

/**
 * Build the `ctx.subagents.start` request for the `spawn` backend.
 *
 * This is the in-process backend's shape: it composes the child, so it accepts —
 * and this plugin supplies — the child's route (`agentOptions`), its persona, and
 * the delegation-depth cap. Omitting `signal` when the caller gave none is not
 * cosmetic: a request carrying `signal: undefined` is a request that mentions a
 * cancellation channel, and the seam treats the property as present.
 *
 * @param {object} input - the request inputs.
 * @param {any} input.definition - the stored definition.
 * @param {any} input.agent - the parent Agent.
 * @param {string} input.prompt - the compiled assignment.
 * @param {string} input.persona - the compiled persona.
 * @param {AbortSignal} [input.signal] - caller cancellation.
 * @returns {any} the request.
 */
export function buildSpawnRequest({ definition, agent, prompt, persona, signal }) {
  /** @type {any} */
  const agentOptions = { provider: definition.provider, model: definition.model };
  if (definition.reasoningEffort !== undefined) agentOptions.reasoningEffort = definition.reasoningEffort;
  return {
    label: definition.name,
    prompt: [{ type: 'text', text: prompt }],
    parent: agent,
    ...(signal === undefined ? {} : { signal }),
    agentOptions,
    ...(definition.agentPreset === undefined ? {} : { agentPreset: definition.agentPreset }),
    persona,
    maxDepth: SUBAGENT_MAX_DEPTH,
  };
}

/**
 * Build the `ctx.subagents.start` request for the Codex backend.
 *
 * Four fields, and that is the whole request: who it is, what to do, on whose
 * behalf, and how to cancel it. Everything else this plugin would like to say —
 * the route, the persona, the depth cap, a tool filter, an output schema — is a
 * capability the backend does not advertise, and the seam **rejects** a request
 * that asks for one instead of ignoring it.
 *
 * The assertion at the end is not decoration: it is what makes "never send a
 * start capability to Codex" a property of this function rather than a promise
 * in a comment that the next edit can quietly break.
 *
 * @param {object} input - the request inputs.
 * @param {any} input.definition - the stored definition.
 * @param {any} input.agent - the parent Agent.
 * @param {string} input.prompt - the compiled assignment (identity included).
 * @param {AbortSignal} [input.signal] - caller cancellation.
 * @returns {any} the request.
 * @throws {WorkspaceProfileError} if a start capability ever appears in it.
 */
export function buildCodexRequest({ definition, agent, prompt, signal }) {
  /** @type {any} */
  const request = {
    label: definition.name,
    prompt: [{ type: 'text', text: prompt }],
    parent: agent,
    ...(signal === undefined ? {} : { signal }),
  };
  const offending = CODEX_UNSUPPORTED_REQUEST_KEYS.filter((key) => key in request);
  if (offending.length > 0) {
    throw new WorkspaceProfileError(
      'codex-request-capability',
      `internal error: the Codex request carries ${offending.join(', ')}, which that backend does not support and the subagent seam refuses. ` +
        'Nothing was started. This is a bug in dsh-workspace-profile, not a configuration problem.',
      { offending },
    );
  }
  return request;
}

/**
 * Start a run on either the current managed-activation seam or the legacy seam.
 *
 * DSH 0.2.2 flattened the managed activation spec. The descendant catalog
 * arrived with the flat interface and identifies it without attempting a run.
 * Delivery is
 * `parent`: the child reports with `send_message` and the runtime notifies the
 * parent when it settles — the native shape, which is also what keeps the child
 * continuable. The current spawn provider no longer has a persona request
 * channel; carry that identity as the first prompt block instead of silently
 * dropping the Workspace Subagent definition.
 *
 * @param {any} subagents - the live `ctx.subagents` service.
 * @param {string} provider - the selected backend's registration name.
 * @param {any} request - the legacy request built above.
 * @returns {Promise<any>} the activation/run receipt.
 */
async function startSubagentRun(subagents, provider, request) {
  if (typeof subagents.startActivation === 'function') {
    const { label, signal, persona, ...activationRequest } = request;
    if (persona !== undefined) {
      activationRequest.prompt = [{ type: 'text', text: persona }, ...activationRequest.prompt];
    }
    return subagents.startActivation({
      provider,
      label,
      ...(typeof subagents.listDescendants === 'function' ? activationRequest : { request: activationRequest }),
      ...(signal === undefined ? {} : { signal }),
      delivery: 'parent',
    });
  }
  if (typeof subagents.start === 'function') return subagents.start(provider, request);
  // Unreachable through `dispatch`, which asserts the seam first. Kept so this
  // function never degrades back into `undefined is not a function`.
  throw subagentApiDriftError(subagents, NO_START_SEAM);
}

/**
 * Dispatch Workspace Subagent runs.
 */
export class SubagentDispatcher {
  /**
   * @param {object} deps - dependencies.
   * @param {() => any} deps.getSubagents - resolves `ctx.subagents`, or `undefined`.
   * @param {() => any} deps.getResolver - the {@link import('./workspace-resolution.js').WorkspaceResolver}.
   * @param {() => any} deps.getStore - the {@link import('./settings.js').CompositionStore}.
   * @param {() => any} deps.getCatalog - the {@link import('./model-catalog.js').ModelCatalog}.
   * @param {() => string} [deps.now] - clock, injectable for tests.
   * @param {{ info: Function, warn: Function }} [deps.logger] - diagnostics sink.
   */
  constructor({ getSubagents, getAgentTeams, getProjectLead, getResolver, getSessionPerspective, getStore, getCatalog, now, logger }) {
    /** @private */ this.getSubagents = getSubagents;
    /** @private */ this.getAgentTeams = getAgentTeams;
    /** @private */ this.getProjectLead = getProjectLead;
    /** @private */ this.pendingTeamDispatches = new Set();
    /** @private */ this.getResolver = getResolver;
    /** @private */ this.getSessionPerspective = getSessionPerspective;
    /** @private */ this.getStore = getStore;
    /** @private */ this.getCatalog = getCatalog;
    /** @private */ this.now = now ?? (() => new Date().toISOString());
    /** @private */ this.logger = logger;
  }

  /**
   * Resolve one Agent's Workspace context, or explain why there is none.
   *
   * @param {any} agent - the Agent whose Workspace to resolve.
   * @returns {{ workspaceId: string, workspace: any, policy: any, configured: boolean }}
   *   the resolved context.
   * @throws {NoWorkspaceContextError} when the Session has no Workspace.
   */
  resolveContext(agent) {
    if (agent === undefined || agent === null) {
      throw new NoWorkspaceContextError('the caller supplied no Agent to attribute the run to');
    }
    const workspaceId = this.getResolver().workspaceIdForAgent(agent);
    if (workspaceId === undefined) {
      const cwd = agent?.session?.header?.cwd;
      throw new NoWorkspaceContextError(
        typeof cwd === 'string' && cwd !== ''
          ? `the session's working directory "${cwd}" is not a registered Workspace`
          : 'the session has no recorded working directory',
      );
    }
    const document = this.getStore().read().document;
    const { policy, configured } = resolveWorkspacePolicy(document, workspaceId, this.now());
    return { workspaceId, workspace: this.getResolver().describe(workspaceId), policy, configured };
  }

  /**
   * The enabled definitions of the calling Agent's Workspace.
   *
   * @param {any} agent - the calling Agent.
   * @returns {{ context: any, subagents: any[] }} the Workspace context and its enabled definitions.
   * @throws {NoWorkspaceContextError} when the Session has no Workspace.
   */
  listFor(agent) {
    const context = this.resolveContext(agent);
    return { context, subagents: enabledSubagents(context.policy) };
  }

  /**
   * Start one Workspace Subagent and return its id.
   *
   * ## Why this is a start, not a foreground call
   *
   * DSH's native delegation is: `startActivation(…, delivery: 'parent')` returns
   * as soon as the child is admitted; the child reports with `send_message`; the
   * runtime notifies the parent when it settles; the parent steers or continues
   * the same child with the native `send_message` tool. The plugin used to wrap
   * that in a foreground call — await the result, render it, dispose the run —
   * which read well for a one-shot answer but made two things impossible: the
   * answer only existed in that one tool result, and the child was released
   * before anyone could ask it a second question.
   *
   * So this mirrors the native shape and adds only what is Workspace-specific:
   * which definition, which route, what persona and which compiled assignment.
   * Everything after admission — result delivery, continuation, interruption,
   * release — belongs to the runtime.
   *
   * @param {object} request - the dispatch request.
   * @param {any} request.agent - the calling Agent; the child becomes its direct child.
   * @param {string} request.reference - the Subagent's key or display name.
   * @param {string} request.task - the assignment, written to stand alone.
   * @param {AbortSignal} [request.signal] - cancellation for the start only; the child's later turns are the runtime's.
   * @returns {Promise<{ childId: string, subagent: any, status: 'started', startedAt: string }>}
   *   the child id to report, plus the metadata a caller needs to name the run.
   * @throws {NoWorkspaceContextError|UnknownSubagentError|import('./errors.js').DelegationBriefError|import('./errors.js').UnresolvableRouteError}
   */
  async dispatch({ agent, reference, task, signal, teamTaskId }) {
    if (teamTaskId === undefined) return this.dispatchRole({ agent, reference, task, signal });
    const key = JSON.stringify([agent?.session?.id, teamTaskId]);
    if (this.pendingTeamDispatches.has(key)) throw new WorkspaceProfileError('team-task-busy', '该 Team 任务正在分派。');
    this.pendingTeamDispatches.add(key);
    try { return await this.dispatchRole({ agent, reference, task, signal, teamTaskId }); }
    finally { this.pendingTeamDispatches.delete(key); }
  }

  async dispatchRole({ agent, reference, task, signal, teamTaskId }) {
    const { workspaceId, workspace, policy } = this.resolveContext(agent);

    const definition = findSubagent(policy, reference);
    if (definition === undefined) {
      const available = enabledSubagents(policy).map((entry) => entry.key);
      throw new UnknownSubagentError(typeof reference === 'string' ? reference : String(reference), available);
    }

    // The brief is checked before anything is reserved, because a brief the child
    // cannot act on wastes a whole run — the failure is silent from the parent's
    // side: the child answers something, so the delegation looks like it worked.
    // A brief that is only the user's sentence is exactly that case.
    const brief = assessDelegationBrief(task);
    if (!brief.ok) throw new DelegationBriefError(brief);

    // Preflight before any child resource is reserved. A backend that cannot run
    // must fail here, where nothing needs unwinding, rather than half way into a
    // child's creation.
    //
    // The two backends preflight different things, and the difference is the
    // point: `spawn` needs a working DSH LLM route (which only the live catalog
    // can answer), while `codex` needs a provider registered under its name and
    // has no DSH route at all — asking the catalog about it would demand a
    // provider/model pair a Codex definition is deliberately not required to
    // have.
    const backend = subagentBackend(definition);
    const configuredLead = this.getProjectLead?.(agent);
    const lead = configuredLead?.workspaceId === workspaceId ? configuredLead : undefined;
    if (lead?.strictRoles === true && Array.isArray(lead.roleKeys) && !lead.roleKeys.includes(definition.key)) {
      throw new WorkspaceProfileError('team-role-required', '此角色未列入项目允许派遣的工作区角色。');
    }
    if (backend !== 'spawn' && (lead?.strictRoles === true || teamTaskId !== undefined)) {
      throw new WorkspaceProfileError('team-role-required', '官方 Team 角色须使用可续做的 DSH 子代理。');
    }

    const subagents = this.getSubagents();
    if (subagents === undefined) {
      throw new NoWorkspaceContextError('the `subagents` service is not mounted in this deployment');
    }
    // Seam shape first: a host whose API moved must fail as an explained
    // incompatibility here, before the catalog preflight or any child exists,
    // rather than as a `TypeError` from the first property read below.
    assertSubagentSeam(subagents);

    const teams = teamTaskId === undefined ? undefined : this.getAgentTeams?.();
    if (teamTaskId !== undefined) {
      if (!lead || lead.workspaceId !== workspaceId || !teams?.isEnabled?.(agent)
          || typeof teams.getTask !== 'function' || typeof teams.updateTask !== 'function') {
        throw new WorkspaceProfileError('team-role-required', '请在已启用官方 Team 的项目主会话上分派任务。');
      }
      const current = teams.getTask(agent, teamTaskId);
      if (current?.status !== 'pending' || current.ownerId || current.ready !== true) {
        throw new WorkspaceProfileError('team-task-unavailable', '请先核对 Team 任务。任务须未分派、且依赖已完成。');
      }
    }

    /** @type {string} */
    let provider;
    if (backend === CODEX_BACKEND) {
      const codex = resolveCodexProvider(subagents);
      if (codex === undefined) {
        throw new CodexBackendUnavailableError(definition.key, registeredProviderNames(subagents));
      }
      provider = codex;
    } else {
      await this.getCatalog().assertRoute(definition, signal);
      if (subagents.getProvider(SUBAGENT_PROVIDER) === undefined) {
        throw new NoWorkspaceContextError(
          `the "${SUBAGENT_PROVIDER}" subagent provider is not registered in this deployment (registered: ${
            registeredProviderNames(subagents).join(', ') || 'none'
          })`,
        );
      }
      provider = SUBAGENT_PROVIDER;
    }

    const profileLabel = PROFILE_LABELS[policy.profile] ?? policy.profile;

    // The stance **this session** is working from — not the Workspace's default.
    // A session may have moved its position with `/perspective`, and a child that
    // reverted to the default would reason from a different position than the one
    // its parent is working from. Resolved through the same function the parent's
    // prompt section uses, so the two cannot drift.
    let sessionOverride;
    try {
      sessionOverride = this.getSessionPerspective?.(agent);
    } catch (error) {
      // A broken override lookup must not cost the child its stance entirely; it
      // falls back to the Workspace default, which is what would have happened
      // before this read existed.
      this.logger?.warn?.(
        `workspace-profile: could not read the session Perspective override (${messageOf(error)})`,
      );
    }
    const { perspective, overridden } = resolveEffectivePerspective({
      profile: policy.profile,
      defaultPerspective: policy.defaultPerspective,
      sessionOverride,
    });
    const perspectiveLabel = perspectiveLabelOf(perspective);
    const workspaceTitle = workspace?.title ?? workspaceId;

    // The identity is a `spawn`-only artefact: the persona travels as its own
    // request field, and the backend that receives it is the one that advertises
    // the capability. A Codex child gets the same identity compiled into the
    // assignment instead (`compileTaskFor`), because this backend has no persona
    // channel to send it through.
    const persona = backend === CODEX_BACKEND
      ? undefined
      : compilePersona(definition, { workspaceTitle, profileLabel, perspectiveLabel });
    const prompt = compileTaskFor({
      definition,
      task,
      workspaceTitle,
      profileLabel,
      perspectiveLabel,
      perspectiveOverridden: overridden,
    }) + (teamTaskId === undefined ? '' : `\n\n官方 Team 任务 ID：${teamTaskId}。先核对任务归属。待分派时可认领；如已分配给其他会话，等待主会话进一步指示。完成后更新官方 Team 任务。`);

    const startedAt = this.now();
    // The native seam dereferences the cancellation signal while it resolves the
    // child's directory (`signal.throwIfAborted()`), so a dispatch with no caller
    // signal must still supply one. A never-aborted signal keeps that contract
    // without inventing a cancellation nobody asked for.
    const cancellation = signal ?? new AbortController().signal;
    const request = backend === CODEX_BACKEND
      ? buildCodexRequest({ definition, agent, prompt, signal: cancellation })
      : buildSpawnRequest({ definition, agent, prompt, persona, signal: cancellation });

    /** @type {any} */
    let run;
    try {
      run = await startSubagentRun(subagents, provider, request);
    } catch (error) {
      // The seam owns pre-publication cleanup, so there is no run to dispose.
      this.logger?.warn?.(
        `workspace-profile: could not start subagent "${definition.key}" (${subagentRouteLabel(definition)}): ${messageOf(error)}`,
      );
      throw error;
    }

    if (run === undefined || run === null) {
      throw subagentApiDriftError(
        subagents,
        'it accepted the start but returned no activation receipt (expected `{ childId, result, dispose }`)',
      );
    }

    // A receipt is `{ childId, result, dispose }` on the current seam and
    // `{ id, result, dispose }` on the legacy one. A missing identity may not turn
    // into the string "undefined" in a caller's report — the child is already
    // running and the parent will need its id to continue it.
    const receiptId = run?.childId ?? run?.id;
    const childId = receiptId === undefined || receiptId === null || receiptId === ''
      ? 'unidentified'
      : String(receiptId);
    if (childId === 'unidentified') {
      this.logger?.warn?.(
        `workspace-profile: the subagent receipt for "${definition.key}" carried neither childId nor id; ` +
          `run identity is unknown (service methods: ${exposedMethodNames(subagents).join(', ') || 'none'})`,
      );
    }

    // The child's result promise belongs to the runtime now: the parent learns the
    // outcome from the child's `send_message` and the runtime's settlement notice.
    // Nothing here awaits it, but an infrastructure rejection must not surface as
    // an unhandled rejection in the host.
    Promise.resolve(run?.result).catch(() => {});

    let teamAssignment;
    if (teams !== undefined) {
      try {
        if (childId === 'unidentified') throw new Error('子会话身份缺失');
        const current = teams.getTask(agent, teamTaskId);
        if (current.ownerId !== childId) {
          if (current.ownerId || current.status !== 'pending') throw new Error('任务已由另一会话处理');
          await teams.updateTask(agent, { taskId: teamTaskId, expectedRevision: current.revision, action: 'reassign', owner: childId }, cancellation);
        }
        teamAssignment = { taskId: teamTaskId, assigned: true };
      } catch (error) {
        let alreadyAssigned = false;
        try { alreadyAssigned = teams.getTask(agent, teamTaskId)?.ownerId === childId; } catch { /* retain the original reason */ }
        teamAssignment = alreadyAssigned ? { taskId: teamTaskId, assigned: true }
          : { taskId: teamTaskId, assigned: false, error: messageOf(error) };
      }
    }

    this.logger?.info?.(
      `workspace-profile: subagent "${definition.key}" (${subagentRouteLabel(definition)}) ` +
        `child=${childId} started ${startedAt}`,
    );

    return {
      childId,
      ...(run.name ? { activationName: run.name } : {}),
      status: 'started',
      startedAt,
      ...(teamAssignment === undefined ? {} : { teamAssignment }),
      subagent: {
        id: definition.id,
        key: definition.key,
        name: definition.name,
        /**
         * The backend this run actually used, and the label describing where it
         * ran.
         *
         * Both are reported because a caller cannot derive either one: `provider`
         * and `model` are DSH LLM route fields and are simply absent from a Codex
         * definition, so a caller rendering `${provider}/${model}` would print
         * `undefined/undefined` for a run that went perfectly well.
         */
        backend,
        routeLabel: subagentRouteLabel(definition),
        ...(definition.provider === undefined ? {} : { provider: definition.provider }),
        ...(definition.model === undefined ? {} : { model: definition.model }),
        ...(definition.reasoningEffort === undefined ? {} : { reasoningEffort: definition.reasoningEffort }),
      },
    };
  }
}

/**
 * Render an unknown thrown value as a message.
 *
 * @param {unknown} error - the caught value.
 * @returns {string} its message.
 */
function messageOf(error) {
  if (error instanceof Error) {
    const code = /** @type {any} */ (error).code;
    return typeof code === 'string' && code !== '' ? `${error.message} [${code}]` : error.message;
  }
  return String(error);
}
