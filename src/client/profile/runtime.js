import { TYPERT_REMOTE } from '../../../typert.remote-client.js';
import { NS } from './tokens.js';
import { DICTS } from './copy.js';
import { invalidateMentions, createMentionSource, MENTION_SETTINGS_NAMESPACE } from './mentions.js';


    // ── registration ────────────────────────────────────────────────────────

    /**
     * Mount the always-on client runtime: the Remote namespace contribution
     * and the locale dictionaries.
     *
     * Always-on because the manage dialog reads the feature flags and the
     * stored configuration through `remote.workspaceProfile` even while the
     * profile feature is off — the host keeps the service mounted for the
     * same reason. Mounting the namespace FIRST is load-bearing: a pending
     * `ctx.inject` reports nothing, the dependent mounts simply never happen.
     *
     * @param {any} ctx - the client cordis context.
     * @returns {void}
     */
    function mountProfileRuntime(ctx) {
      ctx.effect(async () => {
        const dispose = await ctx.remote.$mount(TYPERT_REMOTE);
        return () => dispose();
      }, 'workplace-pro: mount the workspaceProfile Remote namespace');
      ctx.effect(() => ctx.locale.register(NS, DICTS), 'workplace-pro: workspace copy dictionaries');
    }

    /**
     * Mount the `@子代理` source (profile feature on).
     *
     * Nested inside `ctx.inject(['remote.workspaceProfile'], …)` on purpose:
     * read as `ctx.remote.workspaceProfile` from an independent inject, the
     * source can be constructed before the mount above has resolved, and
     * would then hold `undefined` for the lifetime of the page.
     *
     * @param {any} ctx - the client cordis context.
     * @returns {void}
     */
    function mountProfileMentions(ctx) {
      invalidateMentions();
      const t = ctx.locale.bind(NS);
      const handle = ctx.inject(['remote.workspaceProfile'], (scoped) => {
        // Gated on the trigger registry because it is optional: a composition
        // without `ui-input-trigger` has no `@` menu at all. Same for
        // `remote.commands` — it is what a mention ultimately *runs*.
        const profileRemote = scoped.remote.workspaceProfile;
        scoped.inject(['inputTriggers', 'remote.commands'], (mentionCtx) => {
          const source = createMentionSource({
            remote: profileRemote,
            commands: mentionCtx.remote.commands,
            t,
          });
          mentionCtx.effect(() => mentionCtx.inputTriggers.registerSource(source), 'workplace-pro: @ subagent source');

          // `settings/document-updated` fires for *any* write to this settings
          // namespace, including one made in another window or tab, so a
          // Subagent added elsewhere shows up in the `@` menu without a reload.
          mentionCtx.remote.$on('settings/document-updated', (ns) => {
            if (ns === MENTION_SETTINGS_NAMESPACE) invalidateMentions();
          });
          // `connection/reset` is the platform's own statement that
          // wire-derived caches must repull.
          mentionCtx.on('connection/reset', () => invalidateMentions());
        });
      });
      return () => handle.dispose();
    }


export { mountProfileRuntime, mountProfileMentions };
