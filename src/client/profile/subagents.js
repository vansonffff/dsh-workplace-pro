import { jsxs, jsx } from 'react/jsx-runtime';
import { C, s } from './styles.js';
import { useState, useCallback, useEffect } from 'react';
import { SUBAGENT_TEMPLATES, templateFormPatch, resolveTemplateRoute, subagentFormPayload } from './templates.js';
import { unwrap, failureOf } from './helpers.js';
import { Select } from './select.js';


    // ── subagent row ────────────────────────────────────────────────────────

    /**
     * One Workspace Subagent, as a card.
     *
     * ## What changed and why
     *
     * This was a bare flex line — name, route, and four equal-weight buttons — with
     * the key invisible and the description reachable only through a tooltip. Three
     * things were wrong with that:
     *
     * - **The key was hidden.** `key` is what the model passes to
     *   `workspace_subagent`; it is the identity this whole feature turns on, and it
     *   appeared nowhere on the page. It is now a monospace chip.
     * - **The description was hidden.** It is the Subagent's "职责" line, injected
     *   into the child as its persona. It is now visible and truncates.
     * - **Four buttons flattened the hierarchy.** 禁用 sat at the same weight as
     *   删除, and it was a *state* among *actions*. The state is now the same switch
     *   the Skills tab uses — one control, one meaning, shared across both tabs.
     *
     * The write path is unchanged: the switch calls the same `onToggle` the 禁用
     * button did, which `putSubagent`s the definition with `enabled` inverted.
     */
    function SubagentCard({ t, definition, busy, onEdit, onToggle, onDuplicate, onRemove }) {
      const enabled = definition.enabled !== false;
      // The Host projects `routeLabel` for every definition, from the one
      // function the model-visible directory also uses. The local fallback keeps
      // the card rendering on an older Host that has not been restarted yet —
      // which is this workspace's normal state while the client hot-reloads
      // ahead of it — instead of printing `undefined/undefined`.
      const route = typeof definition.routeLabel === 'string'
        ? definition.routeLabel
        : (definition.backend === 'codex'
          ? 'Codex'
          : definition.provider + '/' + definition.model
            + (definition.reasoningEffort ? ' · ' + definition.reasoningEffort : ''));
      return jsxs('div', {
        className: C.subCard,
        style: { opacity: enabled ? 1 : 0.65 },
        children: [
          jsxs('div', { className: C.subTop, children: [
            jsx('span', {
              className: C.subName,
              style: { textDecoration: enabled ? 'none' : 'line-through' },
              children: definition.name,
            }),
            // The key is what the model addresses this Subagent by, so it is on
            // screen rather than in a tooltip.
            jsx('span', { className: C.subKey, title: t('fKey'), children: definition.key }),
            jsx('span', { className: C.subRoute, title: route, children: route }),
            jsx('button', {
              type: 'button',
              role: 'switch',
              className: C.switchBtn + ' wsp7k_toggleSwitch',
              'aria-checked': enabled,
              // The circle carries no text, so the name has to come from here.
              'aria-label': definition.name + ' — ' + (enabled ? t('stateEnabled') : t('stateDisabled')),
              disabled: busy,
              title: t('fEnabled'),
              onClick: () => onToggle(),
            }),

          ] }),
          jsxs('div', { className: C.subBottom, children: [
            jsx('span', {
              className: C.subDesc,
              title: definition.description || '',
              children: definition.description || '—',
            }),
            jsxs('div', { className: C.subActions, children: [
              jsx('button', { type: 'button', disabled: busy, onClick: onEdit, children: t('edit') }),
              jsx('button', { type: 'button', disabled: busy, onClick: onDuplicate, children: t('duplicate') }),
              jsx('button', { type: 'button', disabled: busy, onClick: onRemove, children: t('remove') }),
            ] }),
          ] }),
        ],
      });
    }

    // ── subagent dialog ─────────────────────────────────────────────────────

    function SubagentDialog({ t, models, mode, initial, validateRoute, onCancel, onSubmit }) {
      const [form, setForm] = useState(() => ({
        id: initial ? initial.id : undefined,
        key: initial ? initial.key : '',
        name: initial ? initial.name : '',
        description: initial ? initial.description : '',
        // `undefined` is what every pre-0.6.0 definition carries, and it means
        // `spawn` — the same answer the Host's `subagentBackend` gives.
        //
        // 0.6.1 removed the 执行方式 control, so this is no longer a value the user
        // can pick: it is read from the definition being edited and is the only
        // place the dialog keeps it. Two rules read it below — a Codex definition
        // has no DSH route to fill in, and a save must not write the field back. A
        // create always arrives at `spawn`, from `templateFormPatch` or from here.
        backend: initial && initial.backend === 'codex' ? 'codex' : 'spawn',
        provider: initial ? initial.provider || '' : '',
        model: initial ? initial.model || '' : '',
        reasoningEffort: initial ? initial.reasoningEffort || '' : '',
        agentPreset: initial ? initial.agentPreset || '' : '',
        instructions: initial ? initial.instructions || '' : '',
        enabled: initial ? initial.enabled : true,
      }));
      const [route, setRoute] = useState(null);
      const [busy, setBusy] = useState(false);
      /**
       * Which template is selected. Held only so the control can show what was
       * picked: choosing a template writes the fields and nothing more, so the
       * form stays the single source of truth for what will be saved.
       */
      const [templateId, setTemplateId] = useState('');
      /**
       * The route a template's `modelSpec` was resolved to, when it was.
       *
       * `null` unless applying a template resolved its spec against the live
       * catalog and wrote the answer into the form; then `{ detail }` holds the
       * `provider/model` that was filled in, rendered under the form.
       *
       * **A failed match says nothing.** The route fields stay empty and the user
       * picks from the Provider / Model lists, which is the whole remedy — the
       * notice that used to name the four failure reasons was removed at the
       * owner's request (CHANGELOG 0.6.0). The plan's 不猜 / 不 fallback rule is
       * unchanged: nothing is guessed, nothing is substituted; it is now enforced
       * by the empty fields and the save button's own required-route check.
       */
      const [templateNote, setTemplateNote] = useState(null);

      const providers = (models && models.providers) || [];
      const provider = providers.find((entry) => entry.provider === form.provider) || null;
      const modelEntry = provider ? (provider.models || []).find((entry) => entry.id === form.model) || null : null;
      const efforts = modelEntry ? modelEntry.efforts || [] : [];
      // The definition's stored backend, which 0.6.1 no longer lets anyone edit
      // here. Three rules still depend on it, and none of them is cosmetic: a Codex
      // definition renders no route row (three empty *required* selects would leave
      // its only save button permanently disabled), its route preflight is not run
      // at all (a check that could only ever report a false failure), and its save
      // writes no `backend` — which is what leaves it on Codex.
      const isCodex = form.backend === 'codex';

      const update = useCallback((patch) => setForm((current) => Object.assign({}, current, patch)), []);

      /**
       * Apply a factory template to the form.
       *
       * The patch itself comes from {@link templateFormPatch}, which the tests
       * assert directly: this dialog only exists while it is open, so a rule
       * living only here would be unobservable to anything but a real browser.
       */
      const applyTemplate = useCallback((id) => {
        setTemplateId(id);
        setTemplateNote(null);
        const template = SUBAGENT_TEMPLATES.find((entry) => entry.id === id);
        // Choosing the placeholder clears the selection without touching what
        // was typed: there is nothing to restore it from.
        if (template === undefined) return;
        update(templateFormPatch(template, models));
        if (typeof template.modelSpec !== 'string') return;
        const resolved = resolveTemplateRoute(models ?? null, template.modelSpec, template.reasoningEffort);
        // Only the answer that was written in is announced. Every failure reason
        // (`no-catalog`, `not-found`, `ambiguous`, `no-effort`) leaves the route
        // empty **and silent**: the notice that explained the mismatch was removed
        // at the owner's request. Nothing falls back to another model, and the save
        // button still refuses an empty route for a spawn definition.
        if (!resolved.ok) return;
        setTemplateNote({ detail: resolved.provider + '/' + resolved.model });
      }, [update, models]);

      // Live route verdict. Cheap, and the difference between finding out here and
      // finding out when a delegation has already been paid for.
      //
      // Not asked at all for a Codex definition: it has no DSH LLM route, so the
      // honest answer is "not applicable", which the form says in words instead
      // of running a check that could only ever report a false failure.
      useEffect(() => {
        if (isCodex) { setRoute(null); return undefined; }
        if (form.provider === '' || form.model === '') { setRoute(null); return undefined; }
        let alive = true;
        setRoute({ state: 'checking' });
        void (async () => {
          try {
            const value = unwrap(await validateRoute(form.provider, form.model, form.reasoningEffort));
            if (alive) setRoute(Object.assign({ state: value && value.available ? 'ok' : 'bad' }, value || {}));
          } catch (error) {
            if (alive) setRoute({ state: 'bad', reason: failureOf(error).message });
          }
        })();
        return () => { alive = false; };
      }, [isCodex, form.provider, form.model, form.reasoningEffort, validateRoute]);

      const created = mode === 'create';

      const submit = useCallback(async () => {
        setBusy(true);
        try {
          // The payload comes from `subagentFormPayload`, which the tests assert
          // directly — for the same reason `templateFormPatch` is a function of its
          // own: this dialog only exists while it is open, and "which fields a save
          // writes" is exactly the rule that must not be observable only in a real
          // browser.
          await onSubmit(subagentFormPayload(form, created, isCodex));
        } finally {
          setBusy(false);
        }
      }, [form, created, isCodex, onSubmit]);

      return jsx('div', {
        className: C.modalBackdrop,
        onClick: (event) => { if (event.target === event.currentTarget) onCancel(); },
        children: jsxs('div', { className: C.modalPanel, 'data-workspace-profile': 'dialog', children: [
          jsx('h3', { className: C.modalTitle, children: created ? t('addTitle') : t('editTitle') }),

          // Factory templates, offered here rather than in the list: a template
          // is a way to *start* a definition, and this dialog is where one
          // starts. Field order is untouched — the template writes the fields
          // below, so it sits above them. A dropdown, not a row of buttons,
          // because labels are Chinese and the field/Key row below is only
          // 205px per column; buttons would wrap into a second line.
          created
            ? jsxs('div', { className: C.fieldStack, children: [
                jsx('label', { className: C.fieldStackLabel, children: t('fTemplate') }),
                jsx(Select, {
                  className: C.control,
                  style: s.select,
                  'aria-label': t('fTemplate'),
                  value: templateId,
                  onChange: (event) => applyTemplate(event.target.value),
                  children: [jsx('option', { key: '', value: '', children: t('templateNone') })].concat(
                    SUBAGENT_TEMPLATES.map((template) => jsx('option', {
                      key: template.id,
                      value: template.id,
                      children: template.label,
                    })),
                  ),
                }),
                jsx('div', { className: C.fieldStackHint, children: t('templateHint') }),
              ] })
            : null,

          // Name and key side by side: on one line each they were two full-width
          // rows for two short values, which is most of why this dialog felt cramped
          // in a panel that had room to spare.
          jsxs('div', { className: C.fieldRow, children: [
            jsxs('div', { className: C.fieldStack, children: [
              jsx('label', { className: C.fieldStackLabel, children: t('fName') }),
              jsx('input', {
                className: C.control,
                style: s.input,
                value: form.name,
                onChange: (event) => update({ name: event.target.value }),
              }),
              jsx('div', { className: C.fieldStackHint, children: t('nameHint') }),
            ] }),
            jsxs('div', { className: C.fieldStack, children: [
              jsx('label', { className: C.fieldStackLabel, children: t('fKey') }),
              jsx('input', {
                className: C.control,
                style: Object.assign({}, s.input, created ? {} : { opacity: 0.6 }),
                value: form.key,
                disabled: !created,
                placeholder: 'case-researcher',
                onChange: (event) => update({ key: event.target.value }),
              }),
              jsx('div', { className: C.fieldStackHint, children: created ? t('keyHint') : t('keyLocked') }),
            ] }),
          ] }),

          // The one notice a template can still raise, and it is green: the route
          // the live catalog answered with. A template that resolved nothing
          // raises none — see `applyTemplate`.
          //
          // It used to render inside the 执行方式 field group, which 0.6.1 removed
          // along with the control. It is a statement about the route, so it now
          // stands directly above the route group instead of belonging to a group
          // that no longer exists.
          templateNote !== null
            ? jsx('div', {
                className: C.notice + ' ' + C.noticeOk,
                children: t('templateModelResolved')
                  + (templateNote.detail === '' ? '' : ' ' + templateNote.detail),
              })
            : null,

          // The route is one concept — three selects that only mean anything
          // together — so it gets one row and one label instead of three rows.
          //
          // No 执行方式 control stands above this any more (0.6.1 removed it), but
          // the group is still absent for a Codex definition: that backend has no
          // DSH LLM route, and three empty *required* selects would leave the only
          // save button this dialog has permanently disabled — which is how an
          // existing `backend: 'codex'` definition would stop being editable at all.
          isCodex
            ? null
            : jsxs('div', { className: C.fieldStack, children: [
                jsx('label', { className: C.fieldStackLabel, children: t('fRoute') }),
                jsxs('div', { className: C.routeRow, children: [
                  jsx(Select, {
                    className: C.control,
                    style: s.select,
                    'aria-label': t('fProvider'),
                    value: form.provider,
                    onChange: (event) => update({ provider: event.target.value, model: '', reasoningEffort: '' }),
                    children: [jsx('option', { key: '', value: '', children: t('fProvider') + ' —' })].concat(
                      providers.map((entry) => jsx('option', { key: entry.provider, value: entry.provider, children: entry.providerName || entry.provider })),
                    ),
                  }),
                  jsx(Select, {
                    className: C.control,
                    style: s.select,
                    'aria-label': t('fModel'),
                    value: form.model,
                    disabled: provider === null,
                    onChange: (event) => update({ model: event.target.value, reasoningEffort: '' }),
                    children: [jsx('option', { key: '', value: '', children: t('fModel') + ' —' })].concat(
                      (provider ? provider.models || [] : []).map((entry) => jsx('option', { key: entry.id, value: entry.id, children: entry.name })),
                    ),
                  }),
                  jsx(Select, {
                    className: C.control,
                    style: s.select,
                    'aria-label': t('fEffort'),
                    value: form.reasoningEffort,
                    disabled: efforts.length === 0,
                    onChange: (event) => update({ reasoningEffort: event.target.value }),
                    children: [jsx('option', { key: '', value: '', children: efforts.length === 0 ? t('fEffort') + ' —' : t('effortDefault') })].concat(
                      efforts.map((entry) => jsx('option', { key: entry.id, value: entry.id, children: entry.name })),
                    ),
                  }),
                ] }),
                route !== null
                  ? jsx('div', { className: C.notice + ' ' + (route.state === 'ok' ? C.noticeOk : route.state === 'checking' ? C.noticeNeutral : C.noticeError), children:
                      route.state === 'checking' ? t('routeChecking') : route.state === 'ok' ? t('routeOk') : t('routeBad') + '：' + (route.reason || '') })
                  : null,
              ] }),

          jsxs('div', { className: C.fieldStack, children: [
            jsx('label', { className: C.fieldStackLabel, children: t('fDescription') }),
            jsx('textarea', { style: s.textarea, value: form.description, onChange: (event) => update({ description: event.target.value }) }),
            jsx('div', { className: C.fieldStackHint, children: t('descHint') }),
          ] }),

          !isCodex && jsxs('div', { className: C.fieldStack, children: [
            jsx('label', { className: C.fieldStackLabel, htmlFor: 'workspace-subagent-preset', children: t('fAgentPreset') }),
            jsx('input', { id: 'workspace-subagent-preset', style: s.input, value: form.agentPreset, maxLength: 200, onChange: (event) => update({ agentPreset: event.target.value }) }),
            jsx('span', { className: C.fieldStackHint, children: t('agentPresetHint') }),
          ] }),

          jsxs('div', { className: C.fieldStack, children: [
            jsx('label', { className: C.fieldStackLabel, children: t('fInstructions') }),
            jsx('textarea', { style: s.textarea, value: form.instructions, onChange: (event) => update({ instructions: event.target.value }) }),
            jsx('div', { className: C.fieldStackHint, children: t('instructionsHint') }),
          ] }),

          // The same switch as the list and the Skills tab, so "enabled" looks the
          // same everywhere it appears. It was a bare checkbox here.
          jsxs('div', { className: C.fieldStack, children: [
            jsx('label', { className: C.fieldStackLabel, children: t('fEnabled') }),
            jsx('button', {
              type: 'button',
              role: 'switch',
              className: C.switchBtn,
              'aria-checked': form.enabled,
              'aria-label': t('fEnabled'),
              onClick: () => update({ enabled: !form.enabled }),
            }),
          ] }),

          jsxs('div', { className: C.footer, children: [
            jsx('button', { type: 'button', className: C.discard, onClick: onCancel, children: t('cancel') }),
            jsx('button', {
              type: 'button',
              className: C.save,
              // The route is required for a DSH subagent and *not* for a Codex
              // one: it has no route to fill in, and demanding one would make
              // the dialog unsaveable for the only backend that needs nothing.
              disabled: busy
                || form.name.trim() === ''
                || form.description.trim() === ''
                || (!isCodex && (form.provider === '' || form.model === '')),
              onClick: () => { void submit(); },
              children: created ? t('create') : t('save'),
            }),
          ] }),
        ] }),
      });
    }

export { SubagentCard, SubagentDialog };
