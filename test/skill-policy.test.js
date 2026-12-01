import assert from 'node:assert/strict';
import test from 'node:test';

import { buildSkillCatalog } from '../src/profile/skill-policy.js';

test('only Skill files discovered under the selected Workspace roots are listed', async () => {
  const snapshot = async ({ cwd }) => {
    assert.equal(cwd, '/work/project');
    return {
      complete: true,
      skills: [
        { name: 'global', source: 'user-dsh', path: '/work/project/.dsh/skills/global/SKILL.md' },
        { name: 'ancestor', source: 'project-dsh', path: '/work/.dsh/skills/ancestor/SKILL.md' },
        { name: 'sibling', source: 'project-dsh', path: '/work/project/.dsh/skills-old/sibling/SKILL.md' },
        { name: 'virtual', source: 'project-agents' },
        { name: 'local-dsh', source: 'project-dsh', path: '/work/project/.dsh/skills/local-dsh/SKILL.md' },
        { name: 'local-shared', source: 'project-agents', path: '/work/project/.agents/skills/local-shared/SKILL.md' },
      ],
    };
  };
  const result = await buildSkillCatalog({ skills: { snapshot }, workspace: { path: '/work/project' }, scopes: [] });
  assert.deepEqual(result.rows.map(row => [row.name, row.path]), [
    ['local-dsh', '.dsh/skills/local-dsh/SKILL.md'],
    ['local-shared', '.agents/skills/local-shared/SKILL.md'],
  ]);
  assert.equal(result.complete, true);
});
