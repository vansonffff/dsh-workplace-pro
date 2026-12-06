import { useState, useMemo, useEffect, useCallback } from 'react';
import { NS, WARN, SUCCESS, LABEL_TERTIARY, ERROR } from './tokens.js';
import { unwrap, failureOf, Card, Pill, Field, Text, Button, Notice, SectionTabs, WorkspacePicker, labelOf } from './helpers.js';
import { jsx, jsxs } from 'react/jsx-runtime';
import { s, C } from './styles.js';
import { invalidateMentions } from './mentions.js';
import { hasStoredPolicy, SkillsBlock } from './skills.js';
import { Select } from './select.js';
import { SubagentCard, SubagentDialog } from './subagents.js';
import { InjectionDialog } from './injection.js';
import { PromptPresetEditor } from './prompt-presets.js';


    // ── the section ─────────────────────────────────────────────────────────

    /**
     * The Workspace Composition panels.
     *
     * Two modes:
     *
     * - **Free mode** (no `fixedWorkspaceId`): the header carries the
     *   WorkspacePicker and the internal tab strip shows — the standalone
     *   form.
     * - **Dialog mode** (`fixedWorkspaceId` + `controlledTab`): the manage
     *   dialog owns the workspace identity and the tab strip, so the picker,
     *   the selection-repair effect and the internal strip all stand down.
     *   The panel renders exactly the tab the dialog asks for.
     */
    function WorkspaceCompositionSection(props) {
      const { remote, locale, validateRoute, fixedWorkspaceId, controlledTab, active = true } = props;

      const [status, setStatus] = useState('loading');
      const [snapshot, setSnapshot] = useState(null);
      const [loadError, setLoadError] = useState(null);
      const [selectedId, setSelectedId] = useState(fixedWorkspaceId ?? null);
      const [draft, setDraft] = useState(null);
      const [notice, setNotice] = useState(null);
      const [busy, setBusy] = useState(false);
      const [skills, setSkills] = useState(null);
      const [skillRefresh, setSkillRefresh] = useState(0);
      // Which section tab is showing in free mode. In dialog mode the strip
      // outside decides, and `controlledTab` is the whole answer.
      const [freeTab, setFreeTab] = useState('workspace');
      const tab = controlledTab ?? freeTab;
      const setTab = setFreeTab;
      const [models, setModels] = useState(null);
      const [dialog, setDialog] = useState(null);
      const [copied, setCopied] = useState(false);
      /**
       * The injection preview when open: `null` while closed, then
       * `{ state: 'loading' }` → `{ state: 'ready', value }` or
       * `{ state: 'error', error }`. One value rather than three flags, so "not
       * open yet" and "open but empty" cannot be read as the same thing.
       */
      const [injection, setInjection] = useState(null);
      const [injectionCopied, setInjectionCopied] = useState(false);
      const [, setLocaleRev] = useState(0);
      const [presetEditor, setPresetEditor] = useState(null);
      const [presetNotice, setPresetNotice] = useState(null);

      const t = useMemo(() => locale.bind(NS), [locale]);

      // The bound translate function reads the active locale when called, so a
      // language switch only needs a re-render — which is what this subscription
      // is for.
      useEffect(() => locale.subscribe(() => setLocaleRev((value) => value + 1)), [locale]);

      // NOTE on call shape: a Remote method is called with its BUSINESS
      // arguments only, positionally, and nothing else. The carrier appends the
      // cancellation signal itself, so a method declaring no business parameter
      // takes no argument at all — `snapshot()`, never `snapshot(undefined)`.
      // A trailing `undefined` is not ignored: the call is built with one
      // argument too many, the endpoint never completes, and the UI waits on a
      // request that will not answer. There is no error to see.
      const load = useCallback(async () => {
        try {
          const next = unwrap(await remote.snapshot());
          setSnapshot(next);
          setLoadError(null);
          setStatus('ready');
          return true;
        } catch (error) {
          setLoadError(failureOf(error));
          setStatus('error');
          return false;
        }
      }, [remote]);

      useEffect(() => { void load(); }, [load]);

      // Load the model catalog once; it is not per-workspace.
      useEffect(() => {
        let alive = true;
        void (async () => {
          try {
            const value = unwrap(await remote.models());
            if (alive) setModels(value);
          } catch (error) {
            if (alive) setModels({ available: false, providers: [], message: failureOf(error).message });
          }
        })();
        return () => { alive = false; };
      }, [remote]);

      const workspaces = (snapshot && snapshot.workspaces) || [];
      const orphans = (snapshot && snapshot.orphans) || [];
      const selected = workspaces.find((workspace) => workspace.workspaceId === selectedId) || null;

      // The Host still reports `capabilities.codexBackend` /
      // `codexBackendProblem`, and the Host still runs a stored `backend: 'codex'`
      // definition on Codex. Nothing on this page reads either value since 0.6.1
      // removed the 执行方式 block that reported the verdict: the editor no longer
      // offers the choice, so there is no longer a place where "is a Codex backend
      // registered here" changes what the user can do.

      // Default the selection to the first workspace, and repair it when the
      // selected one disappears. Free mode only: in dialog mode the workspace
      // is the dialog's whole subject, so a missing one is reported, not
      // silently swapped for another.
      useEffect(() => {
        if (fixedWorkspaceId != null) return;
        if (workspaces.length === 0) {
          if (selectedId !== null) setSelectedId(null);
          return;
        }
        if (selectedId === null || !workspaces.some((workspace) => workspace.workspaceId === selectedId)) {
          setSelectedId(workspaces[0].workspaceId);
        }
      }, [snapshot, selectedId, workspaces, fixedWorkspaceId]);

      // A shared preset or subagent write can advance the revision without changing
      // either of these fields. Keep the Workspace draft in that case.
      const policy = selected ? selected.policy : null;
      const revision = snapshot ? snapshot.revision : null;
      const savedProfile = policy?.profile;
      const savedPerspective = policy?.defaultPerspective;
      const presetCatalog = snapshot?.promptPresets;
      const editedPreset = presetEditor === null ? null : presetEditor.perspective === 'none'
        ? presetCatalog?.profiles[presetEditor.profile]
        : presetCatalog?.perspectives[presetEditor.profile]?.[presetEditor.perspective];
      const presetDirty = presetEditor?.text !== undefined && presetEditor.text !== editedPreset?.override;

      /**
       * The stances the selected (or drafted) workspace type offers.
       *
       * Derived here rather than inline because the vocabulary is per-Profile:
       * switching the type in the form must change the options immediately,
       * before any save, and `draft` is the value that moves.
       */
      const activeProfileId = (draft ? draft.profile : null) || (policy ? policy.profile : null);
      const perspectiveOptions = ((snapshot && snapshot.vocabulary.profiles.find((entry) => entry.id === activeProfileId)) || { perspectives: [] }).perspectives;
      /**
       * The stance the select should display.
       *
       * Guarded against a stored id the current type does not offer — a
       * hand-edited settings file can hold one, and an unmatched `value` makes a
       * select silently render its first option, which would show 不设定 while
       * the document says something else. `none` is always in the vocabulary, so
       * it is the safe display fallback.
       */
      const storedPerspective = draft ? draft.defaultPerspective : policy && policy.defaultPerspective;
      const perspectiveValue = perspectiveOptions.some((entry) => entry.id === storedPerspective)
        ? storedPerspective
        : 'none';
      useEffect(() => {
        setDraft(savedProfile === undefined ? null : { profile: savedProfile, defaultPerspective: savedPerspective });
      }, [selectedId, savedProfile, savedPerspective]);

      useEffect(() => {
        if (!active || selectedId === null || (tab !== 'skills' && tab !== 'rules')) return;
        let alive = true;
        void (async () => {
          try {
            const value = unwrap(await remote.skills({ workspaceId: selectedId }));
            if (alive) setSkills({ workspaceId: selectedId, ...value });
          } catch (error) {
            if (alive) setSkills({
              workspaceId: selectedId, available: false, rows: [], complete: false,
              message: failureOf(error).message,
            });
          }
        })();
        return () => { alive = false; };
      }, [remote, selectedId, tab, active, skillRefresh]);

      const dirty = selected !== null && draft !== null && policy !== null
        && (draft.profile !== policy.profile || draft.defaultPerspective !== policy.defaultPerspective);

      useEffect(() => {
        if (notice?.kind !== 'success') return undefined;
        const timer = setTimeout(() => {
          setNotice((current) => (current?.kind === 'success' ? null : current));
        }, 2500);
        return () => { clearTimeout(timer); };
      }, [notice]);

      /** Apply a write result: success reloads, refusal is reported in place. */
      const applyResult = useCallback((result) => {
        if (result && result.saved === true && result.snapshot) {
          setSnapshot(result.snapshot);
          setNotice({ kind: 'success', text: t('save') + ' ✓' });
          // A write here is a change to the `@` menu's answer, and this page is
          // the one place it is edited. The `settings/document-updated` event
          // covers it too, but dropping the cache directly makes the menu correct
          // on the very next `@` rather than whenever the forwarded event lands.
          invalidateMentions();
          return true;
        }
        const code = result ? result.code : 'unknown';
        setNotice({
          kind: code === 'revision-conflict' ? 'conflict' : 'error',
          text: (result && result.message) || t('loadFailed'),
          code,
          snapshot: result ? result.snapshot : undefined,
        });
        return false;
      }, [t]);

      const runWrite = useCallback(async (invoke) => {
        setBusy(true);
        setNotice(null);
        try {
          const result = unwrap(await invoke());
          return applyResult(result);
        } catch (error) {
          setNotice({ kind: 'error', text: failureOf(error).message });
          return false;
        } finally {
          setBusy(false);
        }
      }, [applyResult]);

      const save = useCallback(() => {
        if (selected === null || draft === null) return;
        void runWrite(() => remote.savePolicy({
          workspaceId: selected.workspaceId,
          expectedRevision: revision,
          patch: {
            profile: draft.profile,
            defaultPerspective: draft.defaultPerspective,
            // Saving a Profile is the act that marks a Workspace configured, and
            // that flag — not the presence of any stored value — is what opens the
            // prompt-injection gate. It is written here rather than carried on the
            // draft: the draft is "what the user picked", this is "the
            // consequence of saving it".
            onboardingStatus: 'configured',
          },
        }));
      }, [runWrite, remote, selected, draft, revision]);

      const switchPreset = (target) => {
        if (presetDirty && typeof window !== 'undefined' && !window.confirm(t('promptPresetDiscardConfirm'))) return;
        setPresetEditor(target);
        setPresetNotice(null);
      };

      const editPreset = (text) => {
        setPresetEditor((current) => ({ ...current, text }));
        if (presetNotice?.kind === 'success' || presetNotice?.kind === 'error') setPresetNotice(null);
      };

      const reloadPreset = async () => {
        setBusy(true);
        try {
          if (await load() && presetNotice?.kind === 'conflict') setPresetNotice({ kind: 'reloaded' });
        } finally {
          setBusy(false);
        }
      };

      const savePreset = async () => {
        if (!presetDirty || busy || presetNotice?.kind === 'conflict') return;
        const { profile, perspective, text } = presetEditor;
        setBusy(true);
        try {
          const result = unwrap(await remote.savePromptPreset({ profile, perspective, text, expectedRevision: revision }));
          if (result?.saved === true && result.snapshot) {
            setSnapshot(result.snapshot);
            setPresetEditor({ profile, perspective });
            setPresetNotice({ kind: 'success', text: t('promptPresetSaved') });
          } else if (result?.code === 'revision-conflict') {
            setPresetNotice({ kind: 'conflict', text: t('promptPresetConflict') });
          } else {
            setPresetNotice({ kind: 'error', text: result?.message ?? t('loadFailed') });
          }
        } catch (error) {
          setPresetNotice({ kind: 'error', text: failureOf(error).message });
        } finally {
          setBusy(false);
        }
      };

      const putSubagent = useCallback((subagent) => {
        if (selected === null) return Promise.resolve(false);
        return runWrite(() => remote.putSubagent({
          workspaceId: selected.workspaceId, expectedRevision: revision, subagent,
        }));
      }, [runWrite, remote, selected, revision]);

      const removeSubagent = useCallback((subagentId) => {
        if (selected === null) return;
        void runWrite(() => remote.removeSubagent({
          workspaceId: selected.workspaceId, expectedRevision: revision, subagentId,
        }));
      }, [runWrite, remote, selected, revision]);

      const duplicateSubagent = useCallback((subagentId) => {
        if (selected === null) return;
        void runWrite(() => remote.duplicateSubagent({
          workspaceId: selected.workspaceId, expectedRevision: revision, subagentId,
        }));
      }, [runWrite, remote, selected, revision]);

      const pruneOrphan = useCallback((workspaceId) => {
        void runWrite(() => remote.pruneOrphan({ workspaceId, expectedRevision: revision }));
      }, [runWrite, remote, revision]);

      const copyDraft = useCallback(() => {
        const text = JSON.stringify({ workspaceId: selectedId, draft }, null, 2);
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard.writeText(text);
          }
        } catch (error) {
          // Clipboard access can be denied; the draft is still on screen.
        }
        setCopied(true);
      }, [selectedId, draft]);

      /**
       * Fetch the literal prompt text for the selected Workspace.
       *
       * The draft pair rides along, so the dialog can answer "what would this
       * become after saving" without a second round trip. Nothing here writes:
       * the whole operation is a read.
       *
       * Only `draft` is optional, and an omitted argument is omitted — a Remote
       * call is built positionally, so passing `undefined` for a business
       * parameter that was not requested is not the same as not passing it. See
       * the note above `load`.
       */
      const openInjection = useCallback(() => {
        if (selected === null) return;
        setInjectionCopied(false);
        setInjection({ state: 'loading' });
        void (async () => {
          try {
            const args = dirty && draft !== null
              // The draft pair rides along only when saving would actually change
              // something: an "after saving" group identical to the saved one is
              // noise, and it invites the reader to hunt for a difference that is
              // not there.
              ? { workspaceId: selected.workspaceId, profile: draft.profile, perspective: draft.defaultPerspective }
              : { workspaceId: selected.workspaceId };
            const value = unwrap(await remote.previewInjection(args));
            setInjection({ state: 'ready', value });
          } catch (error) {
            setInjection({ state: 'error', error: failureOf(error) });
          }
        })();
      }, [remote, selected, draft, dirty]);

      /**
       * Copy the composed text, in the order the model receives it.
       *
       * Empty sections are dropped here rather than in the dialog: the dialog
       * shows them so their absence is legible, but pasting "(this section is
       * empty)" into a prompt is noise. The draft group is included only when it
       * is a legal one, because an invalid draft was never composed.
       */
      const copyInjection = useCallback(() => {
        if (injection === null || injection.state !== 'ready' || !injection.value) return;
        if (injection.value.available === false) return;
        const groups = [injection.value.saved, injection.value.draft]
          .filter((group) => group && group.valid !== false);
        const text = groups
          .flatMap((group) => group.sections || [])
          .map((section) => section.text)
          .filter((part) => part !== '')
          .join('\n\n');
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard.writeText(text);
          }
        } catch (error) {
          // Clipboard access can be denied; the text is still on screen.
        }
        setInjectionCopied(true);
      }, [injection]);

      if (status === 'loading') {
        return jsx('div', { style: Object.assign({}, s.empty, { padding: 16 }), children: t('loading') });
      }
      if (status === 'error') {
        return jsxs('div', { style: { padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }, children: [
          jsx('div', { style: s.notice(ERROR), children: t('loadFailed') + '：' + (loadError ? loadError.message : '') }),
          jsx(Button, { onClick: () => { setStatus('loading'); void load(); }, children: t('retry') }),
        ] });
      }

      const capabilityGaps = snapshot && snapshot.capabilities
        ? Object.entries(snapshot.capabilities).filter(([, present]) => present === false).map(([name]) => name)
        : [];

      const subagents = policy ? policy.subagents || [] : [];

      // Notices are global, so they sit above the tabs: a save failure or a
      // capability gap is not about one tab, and it must not vanish because the
      // user happened to switch tabs while it was on screen.
      const notices = [
        capabilityGaps.length > 0
          ? jsx(Notice, { key: 'caps', kind: 'warn', children: t('capabilityMissing') + capabilityGaps.join(', ') })
          : null,
        snapshot !== null && snapshot.readError
          ? jsx(Notice, { key: 'read-error', kind: 'error', children: snapshot.readError.message })
          : null,
        notice !== null
          ? jsxs(Notice, {
              key: 'notice',
              kind: notice.kind === 'success' ? 'ok' : notice.kind === 'conflict' ? 'warn' : 'error',
              children: [
                notice.text,
                notice.kind === 'conflict'
                  ? jsxs('div', { style: { display: 'flex', gap: 8, marginTop: 8 }, children: [
                      jsx(Button, { onClick: () => { setNotice(null); void load(); }, children: t('reload') }),
                      jsx(Button, { onClick: copyDraft, children: copied ? t('copied') : t('copyDraft') }),
                    ] })
                  : null,
              ],
            })
          : null,
      ];

      const panel = (id) => props.active !== undefined ? { className: C.panelBox } : ({
        className: C.panelBox,
        id: 'workspace-profile-panel-' + id,
        role: 'tabpanel',
        'aria-labelledby': 'workspace-profile-tab-' + id,
      });

      const tabStrip = jsx(SectionTabs, {
        tabs: [
          { id: 'workspace', label: t('tabWorkspace'), dot: dirty },
          { id: 'skills', label: t('tabSkills') },
          { id: 'subagents', label: t('tabSubagents') },
        ],
        activeId: tab,
        onSelect: setTab,
      });

      return jsxs('div', { className: fixedWorkspaceId != null ? C.section + ' ' + C.sectionDialog : C.section, 'data-workspace-profile': 'section', children: [
        // ── header: the Workspace's identity, and the control that changes it ──
        // Dialog mode has no header: the dialog itself names the Workspace, so
        // a picker here would be a second title (Design System §4.14: 无重复
        // Header / 第二 Title).
        fixedWorkspaceId != null
          ? null
          : jsxs('div', { className: C.head, children: [
              workspaces.length === 0
                ? jsx('h2', { className: C.heading, children: t('title') })
                : jsx(WorkspacePicker, {
                    t,
                    workspaces,
                    selectedId,
                    onSelect: (workspaceId) => {
                      if (workspaceId === selectedId) return;
                      // A draft is per-workspace and is discarded on switch, so the
                      // guard belongs here rather than only on the visible button.
                      if (dirty && typeof window !== 'undefined' && !window.confirm(t('unsaved'))) return;
                      setSelectedId(workspaceId);
                    },
                  }),
              selected !== null
                ? jsx(Pill, {
                    colour: hasStoredPolicy(selected) ? SUCCESS : WARN,
                    title: policy.onboardingStatus === 'configured' ? '' : t('configuredNoProfile'),
                    children: hasStoredPolicy(selected) ? t('configured') : t('unconfigured'),
                  })
                : null,
            ] }),

        workspaces.length === 0 || controlledTab != null
          ? (workspaces.length === 0 ? jsx('div', { className: C.empty, children: t('noWorkspaces') }) : null)
          : tabStrip,

        ...notices,

        selected === null
          ? jsx('div', { ...panel('workspace'), children: jsx('div', { className: C.empty, children: t('noWorkspaceSelected') }) })

          : tab === 'workspace' || tab === 'rules'
          ? jsxs('div', { ...panel('workspace'), children: [
              jsxs(Card, { title: t('blockType'), children: [
                jsx(Field, { label: t('profile'), children: jsxs('div', { style: s.previewHead, children: [
                  jsx(Select, {
                    style: s.select,
                    'aria-label': t('profile'),
                    value: draft ? draft.profile : policy.profile,
                    onChange: (event) => {
                      const next = event.target.value;
                      const allowed = (snapshot.vocabulary.profiles.find((entry) => entry.id === next) || { perspectives: [] }).perspectives;
                      setDraft({
                        profile: next,
                        defaultPerspective: allowed.some((entry) => entry.id === draft.defaultPerspective) ? draft.defaultPerspective : 'none',
                      });
                    },
                    children: snapshot.vocabulary.profiles.map((entry) => jsx('option', { key: entry.id, value: entry.id, children: entry.label })),
                  }),
                  jsx(Button, {
                    key: 'view',
                    onClick: openInjection,
                    disabled: busy,
                    // The label is the short 查看 on purpose — it sits in a row of
                    // controls, where "查看注入的提示词" would be a sentence in the
                    // middle of a form. The full wording is one hover away, and the
                    // dialog it opens says the rest.
                    title: t('viewInjection'),
                    children: t('view'),
                  }),
                ] }) }),
                jsx(Field, { label: t('perspective'), children: jsxs('div', { style: s.previewHead, children: [
                  perspectiveOptions.length <= 1
                    // A one-option dropdown is a control that cannot be operated and
                    // looks like it should be. When the workspace type defines no
                    // stances there is nothing to choose, so the page says that
                    // instead of rendering a dead select.
                    ? jsx(Text, { style: s.fieldValue, children: t('perspectiveNone') })
                    : jsx(Select, {
                      style: s.select,
                      'aria-label': t('perspective'),
                      value: perspectiveValue,
                      onChange: (event) => setDraft(Object.assign({}, draft, { defaultPerspective: event.target.value })),
                      children: perspectiveOptions.map((entry) => jsx('option', { key: entry.id, value: entry.id, children: entry.label })),
                    }),
                  // One 查看 per field, because each field is a separate question:
                  // "is the domain I picked in effect" and "is the stance I picked
                  // in effect". Both open the same dialog — the prompt is written as
                  // a whole, and the dialog labels its three sections — but neither
                  // field is left without its own way to ask.
                  jsx(Button, {
                    key: 'view',
                    onClick: openInjection,
                    disabled: busy,
                    title: t('viewInjection'),
                    children: t('view'),
                  }),
                ] }) }),
                jsx('div', { style: s.hint, children: t('perspectiveHint') }),
                jsx(PromptPresetEditor, {
                  t, profiles: snapshot.vocabulary.profiles, catalog: presetCatalog, editor: presetEditor,
                  preset: editedPreset, notice: presetNotice, busy, writable: !snapshot.readError && revision !== null,
                  dirty: presetDirty,
                  onToggle: () => {
                    switchPreset(presetEditor === null ? { profile: savedProfile, perspective: 'none' } : null);
                    if (presetEditor === null && presetCatalog?.ready === false) void reloadPreset();
                  },
                  onSelect: (profile, perspective) => switchPreset({ profile, perspective }),
                  onEdit: editPreset, onSave: savePreset, onReload: reloadPreset,
                }),
              ] }),


              // This card reports what is *stored*, which is what the runtime
              // injects; the card above edits a draft. Before the note existed the
              // two could show different values with nothing saying why, and a user
              // reasonably read the editable control above as already applied.
              jsxs(Card, { title: t('blockNorms'), children: [
                dirty ? jsx('div', { style: s.notice(WARN), children: t('pendingEdits') }) : null,
                jsx(Field, { label: t('globalAgents'), children: jsx(Pill, {
                  colour: selected.instructions && selected.instructions.global.present ? SUCCESS : LABEL_TERTIARY,
                  children: selected.instructions && selected.instructions.global.present ? t('found') : t('notFound'),
                }) }),
                jsx(Field, { label: t('projectAgents'), children: jsx(Pill, {
                  colour: selected.instructions && selected.instructions.project.present ? SUCCESS : LABEL_TERTIARY,
                  children: selected.instructions && selected.instructions.project.present ? t('found') : t('notFound'),
                }) }),
                jsx(Field, { label: t('profile'), children: jsx(Text, { style: s.fieldValue, children: labelOf(snapshot.vocabulary.profiles, policy.profile) }) }),
                jsx(Field, { label: t('perspective'), children: jsx(Text, { style: s.fieldValue, children: labelOf(snapshot.vocabulary.perspectives, policy.defaultPerspective) }) }),
                jsx('div', { style: s.hint, children: t('blockNormsHint') }),
              ] }),

              orphans.length > 0
                ? jsxs(Card, { title: t('orphanTitle'), children: [
                    jsx('div', { style: s.hint, children: t('orphanHint') }),
                    orphans.map((orphan) => jsxs('div', { key: orphan.workspaceId, style: s.row, children: [
                      jsx('span', { style: s.rowName, children: orphan.workspaceId }),
                      jsx(Button, { disabled: busy, onClick: () => pruneOrphan(orphan.workspaceId), children: t('prune') }),
                    ] })),
                  ] })
                : null,

              // This footer saves the Workspace's selection. The preset editor has
              // its own save action for the text shared across Workspaces.
              jsxs('div', { className: C.footer, children: [
                dirty ? jsx('span', { className: C.hint, style: { marginRight: 'auto' }, children: t('unsaved') }) : null,
                jsx('button', {
                  type: 'button',
                  className: C.discard,
                  disabled: !dirty || busy,
                  onClick: () => setDraft({ profile: policy.profile, defaultPerspective: policy.defaultPerspective }),
                  children: t('discard'),
                }),
                jsx('button', {
                  type: 'button',
                  className: C.save,
                  disabled: !dirty || busy,
                  onClick: save,
                  children: busy ? t('saving') : t('save'),
                }),
              ] }),
              tab === 'rules' ? jsx('section', {
                className: 'dsh-cxp-dialog-skill-section',
                'aria-label': t('tabSkills'),
                children: jsxs('div', { className: C.panelBox, children: [
                  jsx('h4', { children: t('tabSkills') }),
                  jsx(SkillsBlock, {
                    t,
                    skills: skills?.workspaceId === selectedId ? skills : null,
                    onRefresh: () => setSkillRefresh((value) => value + 1),
                  }),
                ] }),
              }) : null,
            ] })

          : tab === 'skills'
          ? jsx('div', { ...panel('skills'), children: jsx(SkillsBlock, {
              t,
              skills: skills?.workspaceId === selectedId ? skills : null,
              onRefresh: () => setSkillRefresh((value) => value + 1),
            }) })

          : jsx('div', { ...panel('subagents'), children: controlledTab === 'subagents'
            ? jsxs('section', { className: 'dsh-cxp-settings-group', 'aria-label': '专用子代理模板', children: [
                jsxs('div', { className: 'dsh-cxp-settings-group-head', children: [
                  jsx('h4', { children: '专用子代理模板' }),
                  jsx('button', {
                    type: 'button',
                    className: 'dsh-cxp-dialog-add-compact dsh-cxp-subagent-add-btn',
                    disabled: busy,
                    onClick: () => setDialog({ mode: 'create', subagent: null }),
                    children: '+ ' + t('addSubagent'),
                  }),
                ] }),
                jsxs(Card, { children: [
                  subagents.length === 0
                    ? jsx('div', { className: C.subDesc, children: t('noSubagents') })
                    : subagents.map((definition) => jsx(SubagentCard, {
                        key: definition.id,
                        t,
                        definition,
                        busy,
                        onEdit: () => setDialog({ mode: 'edit', subagent: definition }),
                        onToggle: () => putSubagent(Object.assign({}, definition, { id: definition.id, enabled: !definition.enabled })),
                        onDuplicate: () => duplicateSubagent(definition.id),
                        onRemove: () => {
                          if (typeof window !== 'undefined' && !window.confirm(t('deleteConfirm'))) return;
                          removeSubagent(definition.id);
                        },
                      })),
                ] }),
              ] })
            : jsxs(Card, { children: [
              // Deliberately NOT `grow`. The card used to stretch to the panel's
              // 569px while holding a single row, so the tab read as one large empty
              // box. It now hugs its content; the space below is the panel's own
              // background, which reads as "nothing more here" rather than as an
              // unfinished container.
              subagents.length === 0
                ? jsx('div', { className: C.subDesc, children: t('noSubagents') })
                : subagents.map((definition) => jsx(SubagentCard, {
                    key: definition.id,
                    t,
                    definition,
                    busy,
                    onEdit: () => setDialog({ mode: 'edit', subagent: definition }),
                    onToggle: () => putSubagent(Object.assign({}, definition, { id: definition.id, enabled: !definition.enabled })),
                    onDuplicate: () => duplicateSubagent(definition.id),
                    onRemove: () => {
                      if (typeof window !== 'undefined' && !window.confirm(t('deleteConfirm'))) return;
                      removeSubagent(definition.id);
                    },
                  })),
              jsx('div', { className: C.subActions, children: jsx('button', {
                type: 'button',
                disabled: busy,
                onClick: () => setDialog({ mode: 'create', subagent: null }),
                children: '+ ' + t('addSubagent'),
              }) }),
            ] }) }),

        dialog !== null
          ? jsx(SubagentDialog, {
              t,
              models,
              mode: dialog.mode,
              initial: dialog.subagent,
              validateRoute,
              onCancel: () => setDialog(null),
              onSubmit: async (value) => {
                const ok = await putSubagent(value);
                if (ok) setDialog(null);
              },
            })
          : null,

        injection !== null
          ? jsx(InjectionDialog, {
              t,
              result: injection,
              dirty,
              copied: injectionCopied,
              onCopy: copyInjection,
              onClose: () => setInjection(null),
            })
          : null,
      ] });
    }

export { WorkspaceCompositionSection };
