import { useState, useEffect } from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';
import { Button, Card } from './helpers.js';
import { s, C } from './styles.js';
import { WARN } from './tokens.js';

const SKILL_PAGE = 60;

function SkillsBlock({ t, skills, onRefresh }) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(SKILL_PAGE);
  useEffect(() => { setLimit(SKILL_PAGE); }, [query, skills]);

  if (skills === null) {
    return jsx(Card, { grow: true, children: jsx('div', { style: s.empty, children: t('loading') }) });
  }

  // An already-running Host may still return the old mixed catalog after a client refresh.
  const rows = (skills.rows ?? []).filter((row) =>
    (row.source === 'project-dsh' || row.source === 'project-agents') && typeof row.path === 'string');
  const needle = query.trim().toLowerCase();
  const filtered = needle === ''
    ? rows
    : rows.filter((row) =>
        row.name.toLowerCase().includes(needle) || (row.description || '').toLowerCase().includes(needle));
  const visible = filtered.slice(0, limit);
  const more = filtered.length - visible.length;

  const header = jsxs('div', { className: C.searchRow, children: [
    jsx('input', {
      style: { ...s.input, ...s.search },
      placeholder: t('skillsSearch'),
      value: query,
      'aria-label': t('skillsSearch'),
      onChange: (event) => setQuery(event.target.value),
    }),
    jsx(Button, { onClick: onRefresh, children: t('refreshSkills') }),
  ] });

  return jsxs(Card, { grow: true, children: [
    jsx('div', { style: s.hint, children: t('workspaceSkillLocation') }),
    header,
    skills.available === false || skills.complete === false
      ? jsx('div', {
          style: s.notice(WARN),
          children: skills.message || t(skills.available === false ? 'skillsUnavailable' : 'skillsIncomplete'),
        })
      : null,
    filtered.length === 0 && skills.available !== false && skills.complete !== false
      ? jsx('div', { style: s.empty, children: t(needle === '' ? 'skillsEmpty' : 'skillsNoMatch') })
      : null,
    filtered.length === 0 ? null : jsx('div', {
      className: C.skillList,
      onScroll: (event) => {
        const el = event.target;
        if (more > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
          setLimit((current) => current + SKILL_PAGE);
        }
      },
      children: visible.map((row) => jsxs('div', {
        key: row.name,
        className: C.gridCell,
        title: [row.name, row.description, row.path].filter(Boolean).join('\n'),
        children: [
          jsx('span', { style: { ...s.rowName, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: row.name }),
          jsx('span', { style: s.hint, children: row.source === 'project-dsh' ? '.dsh/skills' : '.agents/skills' }),
        ],
      })),
    }),
  ] });
}

function hasStoredPolicy(workspace) {
  const policy = workspace?.policy;
  return policy?.onboardingStatus === 'configured'
    || Object.values(policy?.skillOverrides ?? {}).includes('recommended')
    || (policy?.subagents ?? []).length > 0;
}

export { SkillsBlock, hasStoredPolicy };
