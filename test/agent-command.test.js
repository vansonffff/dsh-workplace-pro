/**
 * `/agent` is the host half of the `@` mention: the composer inserts
 * `/agent <key> <task>` and this handler starts the child. It must therefore
 * behave like the native start — report the child id, not an answer — and hand a
 * refused brief back in Chinese, because the reader here is a person.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { registerAgentCommand } from '../src/profile/commands.js';
import { DelegationBriefError, WorkspaceProfileError } from '../src/profile/errors.js';

const BRIEF = '审查 /work/合同.docx 第 5 条违约金条款，对照 LPR 四倍上限判断效力，输出结论与依据。';

function makeCommand(spec = {}) {
  let definition;
  const ctx = { commands: { register: (command) => { definition = command; return () => {}; } } };
  const calls = { dispatch: [] };
  const dispatcher = {
    dispatch: async (request) => {
      calls.dispatch.push(request);
      if (spec.refuse === true) throw new DelegationBriefError({ reasons: ['deictic-without-reference'], length: 14, deictic: ['这个'] });
      if (spec.fail === true) throw new WorkspaceProfileError('boom', 'dispatch exploded');
      return {
        childId: 'child-7',
        status: 'started',
        subagent: { name: '独立评审员', routeLabel: 'kimi-coding/k3.1-pro · high' },
      };
    },
    listFor: () => ({ context: { workspace: { title: 'W' } }, subagents: [] }),
  };
  registerAgentCommand(ctx, { getDispatcher: () => dispatcher });
  return { definition, calls };
}

const invocation = (rawInput) => ({ rawInput, agent: { id: 'parent' }, signal: undefined });

test('an @ line starts the child and reports its id, not the answer', async () => {
  const { definition, calls } = makeCommand();
  const result = await definition.handler(invocation(`reviewer ${BRIEF}`));
  assert.equal(result.kind, 'success');
  assert.ok(result.text.includes('已派遣'), result.text);
  assert.ok(result.text.includes('child-7'), result.text);
  assert.ok(result.text.includes('send_message'), result.text);
  assert.equal(calls.dispatch.length, 1);
  assert.equal(calls.dispatch[0].reference, 'reviewer');
  assert.equal(calls.dispatch[0].task, BRIEF);
});

test('an empty task explains the grammar instead of dispatching', async () => {
  const { definition, calls } = makeCommand();
  const result = await definition.handler(invocation('reviewer'));
  assert.equal(result.kind, 'error');
  assert.ok(result.text.includes('用法：/agent reviewer <完整任务>'), result.text);
  assert.equal(calls.dispatch.length, 0);
});

test('a brief the child could not act on comes back as a Chinese refusal', async () => {
  const { definition } = makeCommand({ refuse: true });
  const result = await definition.handler(invocation('reviewer 帮我看看这个合同'));
  assert.equal(result.kind, 'error');
  assert.ok(result.text.includes('任务没有通过自足性检查'), result.text);
  assert.ok(result.text.includes('这个'), 'the refusal names the unresolved reference');
});

test('any other dispatch failure is passed through', async () => {
  const { definition } = makeCommand({ fail: true });
  const result = await definition.handler(invocation(`reviewer ${BRIEF}`));
  assert.equal(result.kind, 'error');
  assert.equal(result.text, 'dispatch exploded');
});
