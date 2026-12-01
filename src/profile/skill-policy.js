import { isAbsolute, join, relative, sep } from 'node:path';

const WORKSPACE_ROOTS = {
  'project-dsh': '.dsh/skills',
  'project-agents': '.agents/skills',
};

/** Project-scoped discovery can yield an enclosing Git root; require the Workspace's own paths. */
export async function buildSkillCatalog({ skills, workspace, scopes, signal }) {
  const rows = new Map();
  let complete = true;
  for (const scope of scopes.length === 0 ? [undefined] : scopes) {
    const snapshot = await skills.snapshot({ cwd: workspace.path, scope, signal });
    complete = complete && snapshot.complete;
    for (const skill of snapshot.skills) {
      const directory = WORKSPACE_ROOTS[skill.source];
      if (typeof directory !== 'string' || typeof skill.path !== 'string' || !isAbsolute(skill.path)) continue;
      const root = join(workspace.path, directory);
      const file = relative(root, skill.path);
      if (file === '' || file === '..' || file.startsWith('..' + sep) || isAbsolute(file)) continue;
      if (rows.has(skill.name)) continue;
      rows.set(skill.name, {
        name: skill.name,
        description: skill.description,
        source: skill.source,
        path: relative(workspace.path, skill.path),
      });
    }
  }
  return {
    rows: [...rows.values()].sort((a, b) => a.name.localeCompare(b.name)),
    complete,
  };
}
