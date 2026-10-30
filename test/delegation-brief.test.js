/**
 * The delegation-brief floor: a child that cannot see the conversation must not
 * be started on text that only points at it.
 *
 * These cases are the contract, so each one states *why* the verdict is what it
 * is — a future threshold change that breaks a real brief should fail with a name
 * attached, not just a number.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  BRIEF_MIN_LENGTH,
  BRIEF_PROSE_MIN_LENGTH,
  assessDelegationBrief,
  briefAnchors,
  deicticMarkersIn,
} from '../src/profile/delegation-brief.js';

test('an empty or whitespace-only brief is refused', () => {
  for (const task of ['', '   ', '\n\t']) {
    const result = assessDelegationBrief(task);
    assert.equal(result.ok, false);
    assert.deepEqual(result.reasons, ['empty-task']);
  }
});

test('a brief shorter than the floor is refused even with a number in it', () => {
  const result = assessDelegationBrief('第 46 条');
  assert.equal(result.ok, false);
  assert.deepEqual(result.reasons, ['too-short']);
  assert.ok([...'第46条'].length < BRIEF_MIN_LENGTH);
});

test('a short order with no anchor is refused, and the reason says so', () => {
  for (const task of ['检索争议焦点二', '改一个类型错误', '把结论整理成表格']) {
    const result = assessDelegationBrief(task);
    assert.equal(result.ok, false, task);
    assert.deepEqual(result.reasons, ['too-short'], task);
  }
});

test('a forwarded sentence that points at the conversation is refused twice over', () => {
  const result = assessDelegationBrief('帮我看看这个合同有什么风险');
  assert.equal(result.ok, false);
  assert.deepEqual(result.reasons, ['no-concrete-anchor', 'deictic-without-reference']);
  assert.deepEqual(result.deictic, ['这个']);
});

test('a bare number does not rescue a deictic reference', () => {
  // The child would know the rule but not which matter it applies to.
  const result = assessDelegationBrief('这个案子是否适用第 46 条的但书规定');
  assert.equal(result.ok, false);
  assert.ok(result.reasons.includes('deictic-without-reference'));
});

test('a path, a quotation, code or a URL anchor a short brief', () => {
  const cases = [
    '读取 /work/matter/a.docx 并总结三点',
    '检查 “日万分之五” 的约定是否超过上限',
    '运行 `pnpm test` 并修掉失败',
    '抓取 https://example.com/a 的正文并摘要',
    '阅读 report.md 第 2 节并列出问题',
  ];
  for (const task of cases) {
    const result = assessDelegationBrief(task);
    assert.equal(result.ok, true, `${task} → ${JSON.stringify(result.reasons)}`);
  }
});

test('a list of short items counts as specific enough', () => {
  const task = '- 目标：修正工作区对话框的 tab 宽度\n- 输出：补丁与说明';
  const result = assessDelegationBrief(task);
  assert.equal(result.ok, true, JSON.stringify(result.reasons));
  assert.equal(briefAnchors(task).weak, true);
});

test('a long prose brief is accepted without any anchor', () => {
  const task =
    '请审查当前重整计划草案中关于普通债权清偿比例的表述是否前后一致，并说明判断理由与依据；'
    + '如果草案没有给出比例，请指出缺少的要素而不是自行假设。';
  assert.ok([...task.replace(/\s+/g, '')].length >= BRIEF_PROSE_MIN_LENGTH);
  const result = assessDelegationBrief(task);
  assert.equal(result.ok, true, JSON.stringify(result.reasons));
  assert.equal(result.anchors.strong, false);
});

test('English deixis is recognised on word boundaries only', () => {
  assert.deepEqual(deicticMarkersIn('summarize this file'), ['this']);
  assert.deepEqual(deicticMarkersIn('the previous answer was wrong'), ['the previous']);
  // "this" inside another word is not a reference to the conversation.
  assert.deepEqual(deicticMarkersIn('thistle and thesis'), []);
});

test('the anchors are reported separately so the error can explain itself', () => {
  assert.deepEqual(briefAnchors('共 8 份判决书'), { strong: false, weak: true, declared: false });
  assert.deepEqual(briefAnchors('见 /tmp/x.md'), { strong: true, weak: false, declared: false });
  assert.deepEqual(briefAnchors('没有锚点的一句话'), { strong: false, weak: false, declared: false });
});

test('a declared "no material" satisfies the anchor rule for a knowledge task', () => {
  const task = '说明破产撤销权与无效行为的区别，无材料，输出对比表格。';
  const result = assessDelegationBrief(task);
  assert.equal(result.ok, true, JSON.stringify(result.reasons));
  assert.equal(result.anchors.declared, true);
  assert.equal(result.anchors.strong, false);
});

test('a declared "no material" does not resolve a deictic reference', () => {
  const result = assessDelegationBrief('这个案子无材料，请直接分析。');
  assert.equal(result.ok, false);
  assert.ok(result.reasons.includes('deictic-without-reference'));
});

test('a brief with a path and a deictic marker is accepted: the path resolves it', () => {
  const result = assessDelegationBrief('修改 /work/src/a.ts 里这个函数，让它返回空数组');
  assert.equal(result.ok, true, JSON.stringify(result.reasons));
});
