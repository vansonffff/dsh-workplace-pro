import { useState, useEffect } from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';
import { Card, Pill } from './helpers.js';
import { s, C } from './styles.js';
import { WARN, LABEL_SECONDARY, LABEL_TERTIARY, BRAND } from './tokens.js';


    // ── skills block ────────────────────────────────────────────────────────

    /**
     * The skills tab: a search field across the full width, over a scrolling grid.
     *
     * ## Why the height changed
     *
     * This list used to live at the bottom of a long page, so it had to be capped
     * (`max-height: 260px`, about five rows) or it would have pushed everything
     * below it out of view. On its own tab it can have the whole panel, which is
     * the entire reason the sections were split into tabs.
     *
     * ## Why the search box is here rather than in the section
     *
     * The query is local state of this tab. When it lived on the section, every
     * keystroke re-rendered all four cards, the subagent list and the footer —
     * with a few hundred Skills that is the difference between a responsive field
     * and a laggy one.
     *
     * ## Why rendering is incremental rather than virtualised
     *
     * A row's height is not fixed: a long Skill name wraps on purpose, because
     * "prc-legal-research-ca…" is not an identity. Fixed-height windowing would
     * mis-measure those rows and scroll to the wrong place. Appending in chunks
     * assumes nothing about height and caps the first paint at one chunk.
     */
    const SKILL_PAGE = 60;

    function SkillsBlock({ t, skills, busy, onToggle }) {
      const [query, setQuery] = useState('');
      const [limit, setLimit] = useState(SKILL_PAGE);
      // Reset the window whenever the visible set changes, or the revealing done
      // for one search would carry into the next.
      useEffect(() => { setLimit(SKILL_PAGE); }, [query, skills]);

      if (skills === null) {
        return jsx(Card, { grow: true, children: jsx('div', { style: s.empty, children: t('loading') }) });
      }

      const rows = skills.rows || [];
      const needle = query.trim().toLowerCase();
      const filtered = needle === ''
        ? rows
        : rows.filter((row) =>
            row.name.toLowerCase().includes(needle) || (row.description || '').toLowerCase().includes(needle));
      const visible = filtered.slice(0, limit);
      const more = filtered.length - visible.length;

      const header = jsxs('div', { className: C.searchRow, children: [
        jsx('input', {
          style: Object.assign({}, s.input, s.search),
          placeholder: t('skillsSearch'),
          value: query,
          'aria-label': t('skillsSearch'),
          onChange: (event) => setQuery(event.target.value),
        }),
        jsx('span', { className: C.badge, children: needle === ''
          ? rows.length + ' ' + t('skillCountUnit')
          : t('shownOfTotal') + ' ' + Math.min(limit, filtered.length) + ' / ' + t('totalOf') + ' ' + filtered.length }),
      ] });

      if (skills.available === false) {
        return jsx(Card, { grow: true, children: [
          header,
          jsx('div', { style: s.notice(WARN), children: skills.message || t('skillsUnavailable') }),
        ] });
      }

      const notes = [
        skills.complete === false
          ? jsx('div', { key: 'incomplete', style: s.notice(WARN), children: 'Skill 目录本次没有完整发现，下面的结果可能不完整。' })
          : null,
        // The Host reports why a list is short; without this the page would present
        // "recommended but not installed" as a fact when it is only "not visible
        // from here".
        skills.note ? jsx('div', { key: 'note', style: s.notice(LABEL_SECONDARY), children: skills.note }) : null,
        skills.missing && skills.missing.length > 0
          ? jsxs('div', { key: 'missing', style: s.hint, children: [t('missingSkills') + '：', skills.missing.join('、')] })
          : null,
      ];

      return jsxs(Card, { grow: true, children: [
        header,
        ...notes,
        filtered.length === 0
          ? jsx('div', { style: s.empty, children: t('skillsEmpty') })
          : jsx('div', {
              className: C.skillList,
              // Appending on the way down. `scrollTop + clientHeight >= scrollHeight -
              // 120` is the conventional threshold; it fires before the user hits
              // the bottom, so the next chunk is there by the time they get to it.
              onScroll: (event) => {
                const el = event.target;
                if (more <= 0) return;
                if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
                  setLimit((current) => current + SKILL_PAGE);
                }
              },
              children: visible.map((row) => jsx(SkillRow, {
                key: row.name,
                t,
                row,
                busy,
                onToggle,
                recommendationSource: skills.recommendationSources,
              })),
            }),
      ] });
    }

    /**
     * One Skill row: availability switch, name, provenance.
     *
     * ## Why a circle and not a `<select>`
     *
     * A three-state dropdown put the heaviest form control there is on every row —
     * one `<select>` plus three `<option>`s, against nine elements for the whole
     * rest of the row — and in a two-column grid of a few hundred Skills that is
     * the cost that shows. The state it actually needs to express is binary: a
     * Skill is on or off. (The third stored state, `recommended`, is described
     * below.)
     *
     * ## The three things the switch must distinguish
     *
     * On, off, and *not-touchable* — a Skill whose source is not one Settings may
     * write (`bundled`). Off is a solid ring; not-touchable is the same shape at
     * 40% opacity, plus the 只读 pill. Without that difference "I turned this off"
     * and "this is not mine to turn off" look the same, and the second one reads as
     * a broken control.
     *
     * ## `recommended` is no longer settable here
     *
     * It was a third state on the dropdown. The store still accepts and honours it
     * (a Skill recommended by the Workspace's Profile is shown with a badge), but
     * the per-row control that set it is gone — one binary switch per row is what
     * makes a dense grid work. Stored values keep working; nothing is migrated
     * away and nothing silently changes meaning.
     */
    function SkillRow({ t, row, busy, onToggle, recommendationSource }) {
      const enabled = row.state !== 'disabled';
      const managed = row.managed === true;
      const source = recommendationSource ? recommendationSource[row.name] : undefined;
      const sourceLabel = source === 'profile'
        ? t('recommendedByProfile')
        : source === 'workspace' ? t('recommendedByWorkspace') : '';
      const sourceHint = source === 'profile'
        ? t('recommendedByProfileHint')
        : source === 'workspace' ? t('recommendedByWorkspaceHint') : '';
      // Everything the row cannot show at this width lives in the tooltip: the full
      // name (which truncates), the description, and the source. Truncation is only
      // acceptable because the whole value is one hover away.
      const tooltip = [
        row.name,
        row.description || '',
        row.source,
        enabled ? t('stateEnabled') : t('stateDisabled'),
      ].filter((part) => part !== '').join('\n');

      return jsxs('div', {
        className: C.gridCell,
        style: { opacity: enabled ? 1 : 0.65 },
        title: tooltip,
        children: [
          // The name is the only flexible item, so it absorbs all the slack and
          // truncates; nothing else moves.
          jsx('span', {
            style: Object.assign({}, s.rowName, {
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }),
            children: row.name,
          }),
          // Only the words the dot cannot say. "已启用" was redundant with a green
          // dot and cost the name roughly ten characters — which is the margin
          // between telling `prc-legal-research-case-search` and
          // `prc-legal-research-company-search` apart at this width.
          managed ? null : jsx(Pill, { colour: LABEL_TERTIARY, children: t('readonlyTag') }),
          row.state === 'recommended' && sourceLabel !== ''
            ? jsx(Pill, { colour: BRAND, title: sourceHint, children: t('recommendedTag') })
            : null,
          row.userInvocable === false ? jsx(Pill, { colour: LABEL_TERTIARY, children: 'user: no' }) : null,
          jsx('button', {
            type: 'button',
            role: 'switch',
            className: C.switchBtn + ' wsp7k_toggleSwitch',
            'aria-checked': enabled,
            // The circle carries no text, so the accessible name has to come from
            // here — otherwise the control is announced as an unnamed switch.
            'aria-label': row.name + ' — ' + (enabled ? t('stateEnabled') : t('stateDisabled')),
            disabled: busy || !managed,
            title: managed ? t('skillStateLabel') : t('readonlyTag'),
            onClick: () => onToggle(row.name, enabled ? 'disabled' : 'enabled'),
          }),
        ],
      });
    }

    /**
     * Whether the user has stored anything at all about this Workspace.
     *
     * Deliberately NOT `onboardingStatus === 'configured'`: that field answers
     * "was a Profile and Perspective chosen", which is what gates prompt
     * injection. Disabling one Skill is also a configuration — it is stored and
     * it is enforced — so a badge reading 未配置 next to a page full of the
     * user's saved choices is simply false. Block 二 is where "what is in
     * effect" is reported, so the badge is free to answer the other question.
     *
     * @param {any} workspace - one Workspace row from the snapshot.
     * @returns {boolean} whether any policy is stored for it.
     */
    function hasStoredPolicy(workspace) {
      if (workspace === null || workspace === undefined) return false;
      const policy = workspace.policy || {};
      return (
        policy.onboardingStatus === 'configured'
        || Object.keys(policy.skillOverrides || {}).length > 0
        || (policy.subagents || []).length > 0
      );
    }

export { SKILL_PAGE, SkillsBlock, SkillRow, hasStoredPolicy };
