/**
 * The model-facing delegation tool: `workspace_subagent`.
 *
 * ## Why the description carries the delegation contract
 *
 * A `spawn` child inherits **zero** parent context. The tool's schema cannot tell
 * "search the cases on issue two" from a sentence that only makes sense with the
 * conversation in view, so the rule has to live in the description — and it has
 * to be stated as an obligation with examples, because this is the single failure
 * mode that turns a delegation into a wasted child Agent. The description names
 * what a standalone task must contain rather than saying "be specific".
 *
 * ## Why errors are thrown rather than returned
 *
 * A thrown error is what the runtime reports as a failed call, which is what the
 * model needs: it must not read a refusal as an answer. Every message says what
 * to do next, because the model is the reader.
 *
 * @module dsh-workspace-profile/tools
 */

import { defineTool } from '@deepseek-ai/dsh-tools';

import { WorkspaceProfileError } from './errors.js';

/** The wire name of the tool. */
export const WORKSPACE_SUBAGENT_TOOL = 'workspace_subagent';

/**
 * Register the delegation tool.
 *
 * @param {any} ctx - a context that has the `tools` service.
 * @param {object} deps - dependencies.
 * @param {() => any} deps.getDispatcher - the unified dispatcher.
 * @param {() => any} deps.getCatalog - the model catalog, for call-time revalidation.
 * @returns {string} the registered tool name.
 */
export function registerWorkspaceSubagentTool(ctx, { getDispatcher }) {
  ctx.tools.register(
    defineTool({
      name: WORKSPACE_SUBAGENT_TOOL,
      description:
        'Delegate one self-contained task to a Workspace Subagent — an expert configured for the current Workspace with '
        + 'its own model and role. Use it when the user names one of the Workspace\'s agents ("让案例检索员查一下这个问题"), or '
        + 'when a task clearly belongs to one of the roles listed in the Workspace context.\n\n'
        + 'The child Agent CANNOT see this conversation. Write the task yourself; never paste the user\'s sentence into it. '
        + 'The plugin rejects a brief that cannot stand alone — one that is only a forwarded instruction, or that leans on '
        + '"这个 / 上面 / 刚才 / 继续" without naming the object — because the child would start with nothing to work on. '
        + 'A valid brief states: the concrete question to answer, the facts and constraints that matter, the paths of any '
        + 'materials it should read (or, when there is nothing to read, that fact stated explicitly — 无材料 / no files), '
        + 'the working stance it should take, the output format you expect, and how it should express what it could '
        + 'not verify.\n\n'
        + 'This tool starts an independently managed subagent and immediately returns its id. The runtime notifies you when '
        + 'it finishes. External Codex runs are one-shot. Only for a local spawn, use `send_message` to '
        + 'continue its conversation after it finishes — do not start a second child for a follow-up. It uses the route '
        + '(provider, model, reasoning effort) configured for it in Settings → Workspace Composition; you cannot override it '
        + 'here, and the parent session\'s model is never substituted. For an official Team in the designated project lead Session, '
        + 'create or read a ready Team task first, then pass team_task_id to assign it to this Workspace role. Independent long-lived '
        + 'project conversations use workspace_project_delegate.',
      parameters: {
        team_task_id: { type: 'string', description: 'Optional ready, unassigned task ID on the project lead’s official Team board.' },
        agent: {
          type: 'string',
          required: true,
          description:
            'The Workspace Subagent to run: its key (for example "case-researcher") or its display name (for example '
            + '"案例检索员"). The available keys are listed in the Workspace context under "本工作区可用的专家 Subagent".',
        },
        task: {
          type: 'string',
          required: true,
          description:
            'The complete, standalone assignment, written by you — not the user\'s message copied through. Expand every '
            + '"this", "the above" and "继续" into explicit text: what to answer, the facts and limits that apply, where '
            + 'to read (file or directory paths, or an explicit 无材料 / no files), the stance to take, the expected output shape, '
            + 'and what to do about anything that cannot be verified. A brief under a few sentences must name something '
            + 'concrete (a path, a quotation, code, a URL, a number or a list), or the call is refused before any child runs.',
        },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            subagentId: { type: 'string', required: true },
            activationName: { type: 'string' },
            key: { type: 'string', required: true },
            name: { type: 'string', required: true },
            /**
             * Where the run happened.
             *
             * `routeLabel` is the field to read: it is `"Codex"` for a Codex
             * Subagent and `"provider/model · effort"` for a DSH one. `provider`
             * and `model` are therefore **optional** — a Codex definition has no
             * DSH LLM route and stores neither, and marking them required would
             * fail a run that succeeded.
             */
            backend: { type: 'string', required: true },
            routeLabel: { type: 'string', required: true },
            provider: { type: 'string' },
            model: { type: 'string' },
            reasoningEffort: { type: 'string' },
            status: { type: 'string', required: true, const: 'started' },
            teamAssignment: { type: 'object', additionalProperties: false, properties: {
              taskId: { type: 'string', required: true }, assigned: { type: 'boolean', required: true }, error: { type: 'string' },
            } },
          },
        },
        render: (_args, value) => [{
          type: 'text',
          text:
            `【${value.name}】(${value.routeLabel}) 已派遣，子代理 id：${value.subagentId}。\n\n`
            + (value.backend === 'codex'
              ? '本次是一次性外部任务，结果由宿主回传。需要持续办理时请使用独立项目会话。'
              : `结果由宿主回传。追加要求请用 send_message 发给 ${value.activationName ?? value.subagentId}，不要为同一任务再派一个子代理。`)
            + (value.teamAssignment === undefined ? '' : value.teamAssignment.assigned
              ? `\n已分派官方 Team 任务 ${value.teamAssignment.taskId}。`
              : `\n官方 Team 任务 ${value.teamAssignment.taskId} 尚未确认分派：${value.teamAssignment.error}。用 team_task_get 核对并对已创建的子会话补做分派。`),
        }],
      },
      async execute(args, exec) {
        const dispatcher = getDispatcher();
        try {
          const outcome = await dispatcher.dispatch({
            agent: exec.agent,
            reference: args.agent,
            task: args.task,
            signal: exec.signal,
            ...(args.team_task_id === undefined ? {} : { teamTaskId: args.team_task_id }),
          });
          return {
            subagentId: outcome.childId,
            ...(outcome.activationName ? { activationName: outcome.activationName } : {}),
            status: outcome.status,
            key: outcome.subagent.key,
            name: outcome.subagent.name,
            backend: outcome.subagent.backend,
            routeLabel: outcome.subagent.routeLabel,
            ...(outcome.teamAssignment === undefined ? {} : { teamAssignment: outcome.teamAssignment }),
            ...(outcome.subagent.provider === undefined ? {} : { provider: outcome.subagent.provider }),
            ...(outcome.subagent.model === undefined ? {} : { model: outcome.subagent.model }),
            ...(outcome.subagent.reasoningEffort === undefined
              ? {}
              : { reasoningEffort: outcome.subagent.reasoningEffort }),
          };
        } catch (error) {
          // Rethrown, not returned: a refusal must reach the model as a failure.
          // The message is already written for that reader; a generic wrapper
          // would throw that away.
          if (error instanceof WorkspaceProfileError) throw error;
          throw error;
        }
      },
      presentCall(args) {
        return {
          card: 'generic',
          title: `Delegate to ${args.agent}`,
          kind: 'read',
          rawInput: args.agent,
        };
      },
    }),
  );
  return WORKSPACE_SUBAGENT_TOOL;
}
