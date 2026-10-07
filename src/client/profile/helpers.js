import { jsx, jsxs, Fragment } from 'react/jsx-runtime';
import { s, C } from './styles.js';
import { useState, useRef, Component } from 'react';
import { ERROR } from './tokens.js';


    // ── small helpers ───────────────────────────────────────────────────────

    /** Unwrap a Remote answer, accepting both the enveloped and bare shapes. */
    function unwrap(result) {
      if (result !== null && typeof result === 'object' && 'ok' in result) {
        if (result.ok === false) {
          const message = result.error && result.error.message ? result.error.message : String(result.error);
          const error = new Error(message);
          error.code = result.error && result.error.code;
          throw error;
        }
        return result.value;
      }
      return result;
    }

    /** Normalize any thrown value into `{code, message}`. */
    function failureOf(error) {
      if (error === null || typeof error !== 'object') return { code: 'unknown', message: String(error) };
      return { code: error.code || 'unknown', message: error.message || String(error) };
    }

    /** Display label for a Profile / Perspective id from the host's vocabulary. */
    function labelOf(list, id) {
      const entry = (list || []).find((item) => item.id === id);
      return entry === undefined ? id : entry.label;
    }

    function Text({ children, style }) {
      return jsx('span', { style, children });
    }

    function Button({ children, onClick, disabled, primary, title, style }) {
      const base = primary ? s.buttonPrimary : s.button;
      return jsx('button', {
        type: 'button',
        title,
        disabled: disabled === true,
        onClick,
        style: disabled === true ? Object.assign({}, base, s.buttonDisabled, style) : Object.assign({}, base, style),
        children,
      });
    }

    function Pill({ children, colour, title }) {
      return jsx('span', { style: s.pill(colour), title, children });
    }

    function Field({ label, children }) {
      return jsxs('div', { className: 'wsp7k_field', style: s.field, children: [
        jsx('div', { style: s.fieldLabel, children: label }),
        jsx('div', { style: s.fieldValue, children }),
      ] });
    }

    /**
     * One titled section, styled as the platform's own settings card.
     *
     * `note` is the small line beside the title — used for the "saved" vs
     * "edited but not saved" distinction, which belongs next to the heading
     * rather than buried at the bottom of the page.
     */
    /**
     * One bordered section, styled as the platform's own settings card.
     *
     * `title` is omitted on the tabs whose own label already names the content —
     * repeating "可用技能" in both the tab and the card head is noise. `grow` makes
     * the card fill its panel and lets its body scroll, which is what the list on
     * the skills tab needs in order to use the height the tab frees up.
     */
    function Card({ title, note, grow, children }) {
      return jsxs('section', { className: grow === true ? C.card + ' ' + C.cardGrow : C.card, children: [
        title === undefined || title === null
          ? null
          : jsxs('div', { className: C.cardHead, children: [
              jsx('h3', { className: C.cardTitle, children: title }),
              note === undefined || note === null ? null : jsx('span', { className: C.badge, children: note }),
            ] }),
        jsx('div', { className: grow === true ? C.cardBody + ' ' + C.cardBodyGrow : C.cardBody, children }),
      ] });
    }

    /** A notice line, coloured by kind. */
    function Notice({ kind, children }) {
      const variant = kind === 'warn' ? C.noticeWarn : kind === 'error' ? C.noticeError : C.noticeOk;
      return jsx('div', { className: C.notice + ' ' + variant, children });
    }

    /**
     * The Workspace picker — the panel's top-left, and its identity.
     *
     * ## Why it is here and not in a block of its own
     *
     * The top of the panel has to name the Workspace anyway, because the tabs
     * below split the page and none of them repeats it: while toggling Skills on
     * one tab you would otherwise have no idea *which* Workspace you are writing
     * to, and a Skill toggle is workspace-scoped, so a mistake is silent. Making
     * that same element the control that changes it removes a whole block and a
     * duplicated label.
     *
     * ## Why not a strip of tabs, and why not a `<select>`
     *
     * Tabs spend *horizontal* space on a list with no upper bound; ten Workspaces
     * either overflow out of sight or truncate to indistinguishable stubs. Tabs
     * are right for the three fixed sections below and wrong for this.
     *
     * A `<select>` would fit, and would lose the one fact that distinguishes two
     * Workspaces: the path. The closed state shows title *and* path, so "which
     * Workspace am I configuring" is answerable without opening anything.
     *
     * ## Semantics
     *
     * A disclosure (`aria-expanded` + `aria-controls`), not a `listbox`: each entry
     * is an ordinary button that selects and closes, so there is no selection
     * model for a listbox to own. Keyboard use is native — Tab reaches the trigger,
     * Enter/Space opens it, Tab then reaches the entries.
     */
    function WorkspacePicker({ t, workspaces, selectedId, onSelect }) {
      const [open, setOpen] = useState(false);
      const listId = 'workspace-profile-picker';
      const active = workspaces.find((workspace) => workspace.workspaceId === selectedId) || null;
      return jsxs(Fragment, { children: [
        jsxs('button', {
          type: 'button',
          className: C.pickHead,
          'aria-expanded': open,
          'aria-controls': listId,
          onClick: () => setOpen(!open),
          children: [
            jsxs('span', { className: C.pickText, children: [
              jsxs('span', { className: C.pickRow, children: [
                jsx('span', { className: C.pickLabel, children: t('workspaceLabel') }),
                jsx('span', {
                  className: C.pickTitle,
                  children: active === null ? t('noWorkspaceSelected') : active.title,
                }),
                jsx('span', {
                  className: C.chevron,
                  'data-open': open ? 'true' : undefined,
                  children: open ? '\u25B4' : '\u25BE',
                }),
              ] }),
              active === null
                ? null
                : jsx('span', { className: C.pickPath, children: active.path }),
            ] }),
          ],
        }),
        open
          ? jsx('div', {
              className: C.pickList,
              id: listId,
              children: workspaces.map((workspace) => jsx('button', {
                key: workspace.workspaceId,
                type: 'button',
                className: C.pickItem,
                'data-active': workspace.workspaceId === selectedId ? 'true' : undefined,
                onClick: () => { onSelect(workspace.workspaceId); setOpen(false); },
                children: [
                  jsx('span', { className: C.pickTitle, children: workspace.title }),
                  jsx('span', { className: C.pickPath, children: workspace.path }),
                ],
              })),
            })
          : null,
      ] });
    }

    /**
     * The three section tabs.
     *
     * Transcribed from the platform's own settings tabs: `tablist` / `tab` /
     * `tabpanel` roles, `aria-selected`, `aria-controls`, a roving `tabIndex` so
     * the strip is a single tab stop, and Arrow/Home/End movement within it. The
     * count here is fixed at three, which is exactly why tabs are safe for the
     * sections and were not safe for the Workspaces.
     */
    function SectionTabs({ tabs, activeId, onSelect }) {
      const refs = useRef([]);
      const move = (event, index) => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        onSelect(tabs[next].id);
        const target = refs.current[next];
        if (target) target.focus();
      };
      return jsx('div', {
        className: C.tabs,
        role: 'tablist',
        children: tabs.map((tab, index) => {
          const active = tab.id === activeId;
          return jsxs('button', {
            ref: (element) => { refs.current[index] = element; },
            id: 'workspace-profile-tab-' + tab.id,
            key: tab.id,
            type: 'button',
            role: 'tab',
            className: C.tab,
            'aria-selected': active,
            // The dot is the only cue that a draft is staged on another tab, and a
            // dot says nothing aloud — so the label carries the words.
            'aria-label': tab.dot ? tab.label + '（有未保存的更改）' : tab.label,
            'aria-controls': 'workspace-profile-panel-' + tab.id,
            'data-active': active ? 'true' : undefined,
            tabIndex: active ? 0 : -1,
            onClick: () => onSelect(tab.id),
            onKeyDown: (event) => move(event, index),
            children: [
              tab.label,
              tab.dot ? jsx('span', { className: C.tabDot, 'aria-hidden': 'true' }) : null,
            ],
          });
        }),
      });
    }

    /** An error boundary: without one, any render throw here is simply a blank seat. */
    class SectionBoundary extends Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      componentDidCatch(error) {
        // eslint-disable-next-line no-console
        console.error('[workspace-profile] section render failed', error);
      }
      render() {
        if (this.state.error !== null) {
          const detail = this.state.error && this.state.error.stack ? this.state.error.stack : String(this.state.error);
          return jsxs('div', {
            style: Object.assign({}, s.notice(ERROR), { margin: 16, fontFamily: 'ui-monospace, monospace', fontSize: 12 }),
            'data-workspace-profile-error': 'render',
            children: ['Workspace Composition 渲染失败：\n', detail],
          });
        }
        return this.props.children;
      }
    }

export { unwrap, failureOf, labelOf, Text, Button, Pill, Field, Card, Notice, WorkspacePicker, SectionTabs, SectionBoundary };
