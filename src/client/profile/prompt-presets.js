import { jsx, jsxs } from 'react/jsx-runtime';
import { Button, Field, Notice } from './helpers.js';
import { Select } from './select.js';
import { C, s } from './styles.js';

function PromptPresetEditor({ t, profiles, catalog, editor, preset, notice, busy, writable, dirty, onToggle, onSelect, onEdit, onSave, onReload }) {
  const expanded = editor !== null;
  const panelId = 'workspace-profile-prompt-presets';
  const option = (entry) => jsx('option', { key: entry.id, value: entry.id, children: entry.label });
  const conflict = notice?.kind === 'conflict';

  return jsxs('div', { className: C.promptPresets, children: [
    jsx('button', {
      type: 'button', className: C.discard, 'aria-expanded': expanded, 'aria-controls': panelId,
      disabled: busy, onClick: onToggle, children: t('editPromptPresets'),
    }),
    expanded ? jsxs('div', { id: panelId, className: C.promptPresetFields, children: [
      jsx('p', { className: C.fieldStackHint, children: t('promptPresetScope') }),
      catalog == null
        ? jsx(Notice, { kind: 'warn', children: t('promptPresetRestart') })
        : !catalog.ready || preset == null
        ? jsxs('div', { className: C.promptPresetActions, children: [
            jsx('span', { style: s.hint, children: t('promptPresetLoading') }),
            jsx(Button, { disabled: busy, onClick: onReload, children: t('retry') }),
          ] })
        : jsxs('div', { className: C.promptPresetFields, children: [
            jsx(Field, { label: t('profile'), children: jsx(Select, {
              'aria-label': t('promptPresetProfile'), style: s.select, value: editor.profile, disabled: busy,
              onChange: (event) => onSelect(event.target.value, 'none'), children: profiles.map(option),
            }) }),
            jsx(Field, { label: t('promptPresetPart'), children: jsx(Select, {
              'aria-label': t('promptPresetPart'), style: s.select, value: editor.perspective, disabled: busy,
              onChange: (event) => onSelect(editor.profile, event.target.value),
              children: [
                option({ id: 'none', label: t('promptPresetProfileBody') }),
                ...(profiles.find((entry) => entry.id === editor.profile)?.perspectives ?? [])
                  .filter((entry) => entry.id !== 'none').map(option),
              ],
            }) }),
            jsx('textarea', {
              'aria-label': t('promptPresetBody'), style: s.textarea, rows: 7, disabled: busy || !writable,
              value: editor.text === null ? preset.builtIn : editor.text ?? preset.override ?? preset.builtIn,
              onChange: (event) => onEdit(event.target.value),
            }),
            notice?.kind === 'reloaded' ? jsxs('details', { open: true, children: [
              jsx('summary', { children: t('promptPresetLatest') }),
              jsx('pre', { style: s.previewText, children: (preset.override ?? preset.builtIn) || t('promptPresetEmpty') }),
            ] }) : null,
            notice && notice.kind !== 'reloaded' ? jsx(Notice, {
              kind: conflict ? 'warn' : notice.kind,
              children: jsx('div', { role: conflict || notice.kind === 'error' ? 'alert' : 'status', children: notice.text }),
            }) : null,
            jsxs('div', { className: C.promptPresetActions, children: [
              jsx(Button, { disabled: busy || !writable || editor.text === null || (!dirty && preset.override === null),
                onClick: () => onEdit(null), children: t('promptPresetRestore') }),
              jsx(Button, { disabled: busy || !dirty, onClick: () => onEdit(undefined), children: t('discard') }),
              conflict
                ? jsx(Button, { disabled: busy, onClick: onReload, children: t('reload') })
                : jsx(Button, { primary: true, disabled: busy || !writable || !dirty, onClick: onSave, children: t('savePromptPreset') }),
            ] }),
          ] }),
    ] }) : null,
  ] });
}

export { PromptPresetEditor };
