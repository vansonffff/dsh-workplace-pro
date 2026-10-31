import assert from 'node:assert/strict';
import { mkdtemp, cp, rm, readFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import {
  loadProfileTexts, composeProfileSection, composePerspectiveSection,
  composeAgentDirectorySection,
} from '../src/profile/profile-runtime.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const stylePath = 'profiles/shared/legal-writing-style.md';
const heading = '## 正式法律文书语体规范';
const texts = await loadProfileTexts(root);
const policyFor = (profile) => ({
  profile, defaultPerspective: profile === 'litigation' ? 'plaintiff' : 'administrator',
  subagents: {}, skillOverrides: {},
});
const compose = (policy, loaded = texts, configured = true) => composeProfileSection({
  policy, configured, workspace: { title: '测试工作区' }, texts: loaded,
});

for (const profile of ['litigation', 'bankruptcy']) {
  test(`${profile}: loads shared style once per assembly after Profile, under existing precedence`, async () => {
    const style = (await readFile(join(root, stylePath), 'utf8')).trim();
    assert.equal(texts.shared.legalWritingStyle, style);
    const policy = policyFor(profile);
    const original = compose(policy, { ...texts, shared: {} });
    for (let step = 0; step < 3; step++) {
      const section = compose(policy);
      assert.equal(section.split(heading).length - 1, 1);
      assert.ok(section.indexOf(style) > section.indexOf(texts.profiles[profile]));
      assert.ok(section.indexOf(style) < section.indexOf('## 约束优先级'));
      assert.ok(section.includes('优先于本节全部内容'));
      // Removing only the new block must recover all original Profile/Skill text.
      assert.equal(section.replace(`\n\n${style}`, ''), original);
    }
    const input = { policy, configured: true, override: undefined };
    assert.equal(composePerspectiveSection({ ...input, texts }),
      composePerspectiveSection({ ...input, texts: { ...texts, shared: {} } }));
    assert.equal(composeAgentDirectorySection(policy), '');
  });
}

test('general, unconfigured and absent workspaces never inject shared style', () => {
  for (const profile of ['general', 'non-litigation']) {
    assert.ok(!compose(policyFor(profile)).includes(heading));
  }
  for (const profile of ['litigation', 'bankruptcy']) {
    assert.equal(compose(policyFor(profile), texts, false), '');
  }
  assert.equal(compose(undefined), '');
});

test('missing or unreadable shared file warns and preserves original composition', async (t) => {
  const temporary = await mkdtemp(join(tmpdir(), 'workplace-style-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  await cp(join(root, 'profiles'), join(temporary, 'profiles'), { recursive: true });
  await cp(join(root, 'perspectives'), join(temporary, 'perspectives'), { recursive: true });
  for (const unreadable of [false, true]) {
    await rm(join(temporary, stylePath), { recursive: true, force: true });
    if (unreadable) await mkdir(join(temporary, stylePath));
    const warnings = [];
    const degraded = await loadProfileTexts(temporary, { warn: (message) => warnings.push(message) });
    assert.equal(degraded.shared.legalWritingStyle, '');
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0].includes(stylePath));
    assert.deepEqual(degraded.profiles, texts.profiles);
    assert.deepEqual(degraded.perspectives, texts.perspectives);
    for (const profile of ['litigation', 'bankruptcy']) {
      assert.equal(compose(policyFor(profile), degraded), compose(policyFor(profile), { ...texts, shared: {} }));
    }
  }
});
