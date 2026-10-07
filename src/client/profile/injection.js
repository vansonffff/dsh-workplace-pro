import { jsxs, jsx, Fragment } from 'react/jsx-runtime';
import { s, C } from './styles.js';
import { FONT_SECONDARY, WARN, LABEL_SECONDARY, ERROR, SUCCESS } from './tokens.js';
import { Pill } from './helpers.js';


    // ── injection preview ───────────────────────────────────────────────────

    /**
     * The dialog behind the 查看 button: the literal prompt text.
     *
     * ## Why this is worth a dialog
     *
     * The Profile and Perspective sections are registered against `systemPrompt`
     * and, once registered, they are invisible: they appear in a session
     * transcript and nowhere else. "Is this actually in effect, or is it just a
     * UI?" is therefore a reasonable question with no on-screen answer, and the
     * honest fix is to show the text rather than to ask for trust.
     *
     * The text comes from the Host, composed by the same three functions the
     * prompt sections call — this component renders, it never re-derives. That
     * matters: a preview assembled here from the page's own fields would be a
     * second implementation of the thing it claims to show.
     *
     * ## Three things it must never imply
     *
     * - That the form above is in effect. It is a draft; the sections shown are
     *   the stored ones, and `injectionDirty` says so when they differ.
     * - That the Workspace default is what a live session uses: a session may
     *   hold a `/perspective` override this Workspace-scoped read cannot see.
     * - That an empty body means "nothing configured": the Profile texts load
     *   asynchronously, so an empty composition may be a not-yet-loaded one.
     *
     * @param {object} props - the props.
     * @param {Function} props.t - the locale lookup.
     * @param {{ state: string, value?: any, error?: Error }} props.result - the loaded preview.
     * @param {boolean} props.dirty - whether the form holds unsaved edits.
     * @param {boolean} props.copied - whether the copy just succeeded.
     * @param {Function} props.onCopy - copy the whole composition.
     * @param {Function} props.onClose - dismiss the dialog.
     * @returns {any} the dialog element.
     */
    function InjectionDialog({ t, result, dirty, copied, onCopy, onClose }) {
      const label = (id) => id === 'workspace-profile:context' ? t('injectionSectionContext')
        : id === 'workspace-profile:perspective' ? t('injectionSectionPerspective')
          : t('injectionSectionAgents');

      /**
       * The verdict, composed from the Host's own answer.
       *
       * Derived from `saved.parts` rather than decided again here: the Host is
       * the only place that knows which of the three sections came out non-empty,
       * and a second opinion in the browser is how the page came to disagree with
       * the runtime in the first place. Reported per part, because the expert
       * directory is not gated on a Profile: a Workspace that injects no Profile
       * can still be advertising its Subagents, and calling that "not injected"
       * would be false.
       *
       * @param {any} group - one composition from the Host.
       * @param {string} onboardingStatus - the Workspace's stored status.
       * @returns {{ active: boolean, text: string }|null} the verdict.
       */
      const verdictOf = (group, onboardingStatus) => {
        if (group === null || group === undefined) return null;
        if (group.active !== true) {
          return {
            active: false,
            text: onboardingStatus === 'skipped'
              ? t('injectionOffSkipped')
              : onboardingStatus === 'configured' ? t('injectionNone') : t('injectionOffNoProfile'),
          };
        }
        const named = [];
        if (group.parts.profile) named.push(t('profile'));
        if (group.parts.perspective) named.push(t('perspective'));
        if (group.parts.agents) named.push(t('injectionSectionAgents'));
        return { active: true, text: named.join(' + ') };
      };

      /**
       * What went wrong, in the terms the reader can act on.
       *
       * A 404 naming this exact method means the client bundle is newer than the
       * Host: the browser half hot-reloads, the Host half does not. Reporting the
       * raw transport failure would read as "the plugin is broken" when the
       * actual fix is to restart DSH.
       *
       * @returns {string} the message to show.
       */
      const failureText = () => {
        const message = result.error ? result.error.message : '';
        if (/previewInjection/.test(message) && /(404|transport failure)/i.test(message)) {
          return t('injectionNeedsRestart');
        }
        return t('injectionLoadFailed') + '：' + message;
      };

      // Computed once, and only for a loaded answer: an error or an unavailable
      // read has no verdict to give, and showing one would be inventing it.
      const verdict = result.state === 'ready' && result.value && result.value.available !== false
        ? verdictOf(result.value.saved, result.value.onboardingStatus)
        : null;

      /**
       * One composition — the stored one, or the one a save would produce.
       *
       * Empty sections are shown rather than dropped. Hiding them would make
       * "this part is not injected" indistinguishable from "this part does not
       * exist", which is the confusion this dialog exists to remove.
       */
      const render = (group, heading) => jsxs('div', { style: s.previewGroup, children: [
        jsx('div', { style: s.previewHead, children: [
          jsx('strong', { style: { fontSize: FONT_SECONDARY }, children: heading }),
          jsx('span', { style: s.hint, children: group.totalChars + ' ' + t('injectionChars') }),
        ] }),
        group.active
          ? null
          : jsx('div', { style: s.notice(WARN), children: t('injectionNone') }),
        ...group.sections.map((section) => jsxs('div', { key: section.id, style: s.previewSection, children: [
          jsxs('div', { style: s.previewHead, children: [
            jsx('span', { style: { fontSize: FONT_SECONDARY, color: LABEL_SECONDARY }, children: label(section.id) }),
            // The stable section name, monospaced: it is what a session
            // transcript and this dialog have in common, so it is worth being
            // able to compare them letter for letter.
            jsx('span', { className: C.subKey, children: section.id }),
            jsx('span', { style: s.hint, children: section.chars + ' ' + t('injectionChars') }),
          ] }),
          jsx('pre', { style: s.previewText, children: section.text === '' ? t('injectionEmptySection') : section.text }),
        ] })),
      ] });

      return jsx('div', {
        className: C.modalBackdrop,
        onClick: (event) => { if (event.target === event.currentTarget) onClose(); },
        children: jsxs('div', { className: C.modalPanel, 'data-workspace-profile': 'injection-dialog', children: [
          jsx('h3', { className: C.modalTitle, children: t('injectionTitle') }),

          result.state === 'loading'
            ? jsx('div', { style: s.empty, children: t('loading') })
            : result.state === 'error'
            ? jsxs('div', { style: s.previewGroup, children: [
                jsx('div', { style: s.notice(ERROR), children: failureText() }),
              ] })
            : result.value && result.value.available === false
            ? jsx('div', { style: s.notice(ERROR), children: t('injectionUnavailable') + (result.value.message || '') })
            : jsxs(Fragment, { children: [
                verdict !== null && verdict !== undefined
                  ? jsxs('div', { style: s.previewHead, children: [
                      jsx(Pill, { colour: verdict.active ? SUCCESS : WARN, children: verdict.active ? t('injectionOn') : t('injectionOff') }),
                      jsx('span', { style: { fontSize: FONT_SECONDARY }, children: verdict.text }),
                    ] })
                  : null,
                dirty ? jsx('div', { style: s.notice(WARN), children: t('injectionDirty') }) : null,
                result.value.textsLoaded === false
                  ? jsx('div', { style: s.notice(WARN), children: t('injectionNotLoaded') })
                  : null,

                render(result.value.saved, t('injectionStoredTitle')),

                result.value.draft === null || result.value.draft === undefined
                  ? null
                  : result.value.draft.valid === false
                  ? jsxs('div', { style: s.previewGroup, children: [
                      jsx('div', { style: s.previewHead, children: jsx('strong', { style: { fontSize: FONT_SECONDARY }, children: t('injectionDraftTitle') }) }),
                      jsx('div', { style: s.notice(WARN), children: t('injectionDraftInvalid') + result.value.draft.invalidReason }),
                    ] })
                  : render(result.value.draft, t('injectionDraftTitle')),

                jsx('div', { style: s.hint, children: t('injectionOverrideNote') }),
              ] }),

          jsxs('div', { className: C.footer, children: [
            jsx('button', { type: 'button', className: C.discard, onClick: onClose, children: t('injectionClose') }),
            jsx('button', {
              type: 'button',
              className: C.discard,
              disabled: result.state !== 'ready' || !result.value || result.value.available === false,
              onClick: onCopy,
              children: copied ? t('injectionCopied') : t('injectionCopy'),
            }),
          ] }),
        ] }),
      });
    }
export { InjectionDialog };
