/**
 * The model-facing contract of `workspace_subagent` after the move to the native
 * delegation shape: the tool starts a child and returns its id. It must not imply
 * that the answer is in the tool result, because the parent now gets it through
 * the child's `send_message`.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { registerWorkspaceSubagentTool } from '../src/profile/tools.js';
import { WorkspaceProfileError } from '../src/profile/errors.js';

const BRIEF = '审查 /work/合同.docx 第 5 条违约金条款，对照 LPR 四倍上限判断效力，输出结论与依据，无法核验的注明。';

function makeTool(spec = {}) {
  let definition;
  const ctx = { tools: { register: (tool) => { definition = tool; return () => {}; } } };
  const calls = { dispatch: [] };
  const dispatcher = {
    dispatch: async (request) => {
      calls.dispatch.push(request);
      if (spec.fails === true) throw new WorkspaceProfileError('boom', 'dispatch exploded');
      return {
        childId: 'child-9',
        status: 'started',
        startedAt: '2026-10-30T00:00:00.000Z',
        subagent: {
          id: 'r',
          key: 'reviewer',
          name: '独立评审员',
          backend: 'spawn',
          routeLabel: 'kimi-coding/k3.1-pro · high',
          provider: 'kimi-coding',
          model: 'k3.1-pro',
          reasoningEffort: 'high',
        },
      };
    },
  };
  registerWorkspaceSubagentTool(ctx, { getDispatcher: () => dispatcher });
  return { definition, calls, dispatcher };
}

test('the tool returns the child id and a started status, not an answer', async () => {
  const { definition, calls } = makeTool();
  const agent = { id: 'parent' };
  const value = await definition.execute({ agent: 'reviewer', task: BRIEF }, { agent, signal: undefined });
  assert.equal(calls.dispatch.length, 1);
  assert.equal(calls.dispatch[0].agent, agent);
  assert.equal(calls.dispatch[0].task, BRIEF);
  assert.equal(value.subagentId, 'child-9');
  assert.equal(value.status, 'started');
  assert.equal(value.key, 'reviewer');
  assert.equal(value.name, '独立评审员');
  assert.equal(value.routeLabel, 'kimi-coding/k3.1-pro · high');
  // The old result fields are gone on purpose: there is no answer in this result.
  assert.equal('summary' in value, false);
  assert.equal('stopReason' in value, false);
});

test('the rendered line tells the reader how to receive and continue the child', () => {
  const { definition } = makeTool();
  const blocks = definition.output.render({ agent: 'reviewer' }, {
    subagentId: 'child-9',
    status: 'started',
    key: 'reviewer',
    name: '独立评审员',
    backend: 'spawn',
    routeLabel: 'kimi-coding/k3.1-pro · high',
  });
  const text = blocks.map((block) => block.text).join('\n');
  assert.ok(text.includes('已派遣'), text);
  assert.ok(text.includes('child-9'), text);
  assert.ok(text.includes('send_message'), text);
  assert.ok(text.includes('不要为同一任务再派一个子代理'), text);
});

test('a dispatch error reaches the model unchanged', async () => {
  const { definition } = makeTool({ fails: true });
  await assert.rejects(
    () => definition.execute({ agent: 'reviewer', task: BRIEF }, { agent: { id: 'parent' } }),
    (error) => error.code === 'boom' && error.message === 'dispatch exploded',
  );
});

test('external Codex receipts never promise follow-up input', () => {
  const { definition } = makeTool();
  const [block] = definition.output.render({}, { name: '检查', backend: 'codex', routeLabel: 'Codex', subagentId: 'external-1' });
  assert.match(block.text, /一次性/);
  assert.doesNotMatch(block.text, /send_message/);
});
