


    // ── Subagent templates ──────────────────────────────────────────────────
    /**
     * Factory presets for the 添加子 Agent dialog.
     *
     * Each entry pre-fills the create form; it is **not** a stored definition.
     * Nothing here carries an `id`: the Host assigns ids, and a template that
     * arrived with one would turn every "create from template" into an edit of
     * the same Subagent. `reasoningEffort` is likewise a suggestion — the route
     * is preflighted live in the dialog, so a model that has gone away reports
     * itself instead of being silently substituted.
     *
     * `description` is copied from the owner's own wording, never paraphrased:
     * it is the line the model reads when choosing an agent, so a rewrite here
     * would quietly change whom the dispatcher picks.
     *
     * ## Two shapes of route, and why `model` is not always a model id
     *
     * - a **fixed route** (`provider` + `model`) is written down, for the agents
     *   whose model is a deliberate product decision;
     * - a **model spec** (`modelSpec`, e.g. "GPT-6.1 Sol") is looked up in the
     *   live catalog when the template is applied. The real `provider`/`model`
     *   ids of a model whose name the plan gives in prose are **not** knowable
     *   from source, and hard-coding a guess would produce a template that fails
     *   its own preflight. If the catalog does not answer with exactly one
     *   candidate for the spec, the template fills nothing and leaves the route
     *   empty for the user to choose — silently, because 0.6.0 removed the notice
     *   that used to explain the failed match.
     *
     * `backend` is on every template and is always `spawn`. Through 0.6.0 the
     * 代码专家 preset named `codex` and the editor offered the choice; 0.6.1 removed
     * that control, so a preset can no longer name a backend the editor cannot
     * produce. The field is kept — and asserted — because it is the record of the
     * transport these presets run on, and because "no template names Codex any
     * more" is a rule worth failing a test over. A definition already **stored**
     * with `backend: 'codex'` is a separate question: this list cannot touch it,
     * and the editor no longer writes a backend on an edit, so it stays on Codex.
     *
     * Module-level and exported on purpose. The create dialog only renders while
     * it is open, and the browser test harness builds a static tree, so a
     * template's correctness cannot be observed through that tree — it can be
     * observed here, where it is data.
     *
     * @type {ReadonlyArray<{ id: string, label: string, key: string, name: string, description: string, backend: string, provider?: string, model?: string, modelSpec?: string, reasoningEffort?: string, instructions: string }>}
     */
    const SUBAGENT_TEMPLATES = [
      {
        id: 'reviewer',
        label: '独立评审员',
        key: 'reviewer',
        name: '独立评审员',
        backend: 'spawn',
        description: '以外部身份独立评审法律观点或法律文书：不预设原结论正确，主动寻找反例与漏洞，指出依据不足之处，并区分「已查明事实／主张／推断／未知」。',
        provider: 'kimi-coding',
        model: 'k3',
        reasoningEffort: 'max',
        instructions: '',
      },
      {
        id: 'assist',
        label: '律师助理',
        key: 'assist',
        name: '律师助理',
        backend: 'spawn',
        description: '承担整理文件、摘要、时间线、当事人信息整理、初步问题识别，以及格式、表格、数据转换与普通检索等大批量重复任务。',
        provider: 'deepseek-official',
        model: 'deepseek-flash',
        reasoningEffort: 'max',
        instructions: '',
      },
      {
        id: 'coding',
        label: '码农',
        key: 'coding',
        name: '码农',
        backend: 'spawn',
        // The duties are the owner's own list, enumerated rather than collapsed
        // into "write code": this line is read when deciding whether a request
        // belongs to this agent, and a summary would hide repository analysis
        // and DSH-plugin work behind the same two words.
        description: '阅读并分析代码仓库；定位、复现并修复 Bug；编写或修改代码；编写脚本；修改工程配置；编写、运行并修复测试；重构；分析依赖、接口与实现机制；承接 DSH 插件及其他工程开发任务。',
        provider: 'deepseek-official',
        model: 'deepseek-flash',
        reasoningEffort: 'max',
        instructions: '',
      },
      {
        id: 'code-expert',
        label: '代码专家',
        key: 'code-expert',
        name: '代码专家',
        // `codex` through 0.6.0, `spawn` from 0.6.1 — the owner's decision, taken
        // with the Codex package uninstalled: the preset now names the same route
        // family the 独立评审员 uses, which is the route verified in this
        // deployment. name, key, description and instructions are unchanged.
        backend: 'spawn',
        description: '在真实代码仓库中完成工程任务：多文件实现、复杂 Bug 定位与修复、DSH 插件开发、CLI/MCP/Skill 开发、测试编写与执行、重构、构建错误处理、依赖与接口实现。',
        provider: 'kimi-coding',
        model: 'k3',
        reasoningEffort: 'max',
        instructions: '',
      },
      {
        id: 'code-architect',
        label: '代码架构师',
        key: 'code-architect',
        name: '代码架构师',
        backend: 'spawn',
        description: '以分析、设计和审查为主：系统架构设计、模块边界判断、复杂技术方案比较、根因分析、跨模块问题、大规模重构前设计、Codex 实现结果复核、技术债与兼容性分析、疑难问题的第二意见。',
        // The plan names this model in prose ("GPT-6.1 Sol", high effort). Its
        // real `provider/model` ids are resolved from the live catalog when the
        // template is applied — see `resolveTemplateRoute`. Nothing here guesses
        // them, and nothing falls back to a different GPT.
        modelSpec: 'GPT-6.1 Sol',
        reasoningEffort: 'high',
        instructions: '',
      },
    ];

    /**
     * Normalize a model name for comparison.
     *
     * Case, spaces, hyphens, underscores and dots are dropped, so `GPT-6.1 Sol`,
     * `gpt-6.1-sol` and `GPT 6.1 Sol` are the same spec. Nothing else is: a
     * prefix or fuzzy match would let `GPT-6.1-Sol-Mini` satisfy a request for
     * `GPT-6.1 Sol`, and quietly running the architect's work on a different
     * model is exactly what the plan forbids.
     *
     * @param {unknown} value - a name or id.
     * @returns {string} the comparison form, `''` for a non-string.
     */
    function normalizeModelSpec(value) {
      return typeof value === 'string' ? value.toLowerCase().replace(/[\s._-]+/g, '') : '';
    }

    /**
     * Every catalog entry whose display name or id is the requested spec.
     *
     * @param {any} catalog - the `models()` answer, or `null` before it lands.
     * @param {string} spec - the requested model, as the plan spells it.
     * @returns {Array<{ provider: string, model: string, entry: any }>} the matches.
     */
    function matchModelSpec(catalog, spec) {
      const wanted = normalizeModelSpec(spec);
      if (wanted === '') return [];
      const providers = (catalog && catalog.providers) || [];
      const out = [];
      for (const provider of providers) {
        for (const entry of provider.models || []) {
          if (normalizeModelSpec(entry.id) === wanted || normalizeModelSpec(entry.name) === wanted) {
            out.push({ provider: provider.provider, model: entry.id, entry });
          }
        }
      }
      return out;
    }

    /**
     * Resolve a template's model spec against the live catalog.
     *
     * The rule the plan sets out, implemented literally: **only a unique match
     * that supports the requested effort is filled in**. Everything else returns
     * the reason to its caller instead of a route, so the user picks from the real
     * catalog rather than being handed a plausible-looking route that fails its own
     * preflight. The reason is **data**: the dialog no longer renders it — the
     * failed-match notice was removed at the owner's request (CHANGELOG 0.6.0) —
     * but the verdict stays observable here and in the tests.
     *
     * @param {any} catalog - the `models()` answer, or `null` when unavailable.
     * @param {string} spec - the requested model name.
     * @param {string} [effort] - the requested reasoning effort, when the template names one.
     * @returns {{ ok: true, provider: string, model: string, reasoningEffort: string }
     *   | { ok: false, reason: 'no-catalog'|'not-found'|'ambiguous'|'no-effort', candidates: string[] }}
     *   the verdict.
     */
    function resolveTemplateRoute(catalog, spec, effort) {
      if (catalog === null || catalog === undefined || catalog.available === false) {
        return { ok: false, reason: 'no-catalog', candidates: [] };
      }
      const matches = matchModelSpec(catalog, spec);
      if (matches.length === 0) return { ok: false, reason: 'not-found', candidates: [] };
      if (matches.length > 1) {
        return {
          ok: false,
          reason: 'ambiguous',
          candidates: matches.map((match) => match.provider + '/' + match.model),
        };
      }
      const [match] = matches;
      if (typeof effort === 'string' && effort !== '') {
        const efforts = (match.entry.efforts || []).map((entry) => entry.id);
        if (!efforts.includes(effort)) {
          return { ok: false, reason: 'no-effort', candidates: [match.provider + '/' + match.model] };
        }
      }
      return {
        ok: true,
        provider: match.provider,
        model: match.model,
        reasoningEffort: typeof effort === 'string' ? effort : '',
      };
    }

    /**
     * The patch a template contributes to the create form.
     *
     * A full overwrite of the fields a template owns, not a merge: picking a
     * template is a deliberate act, and quietly keeping a field from whatever was
     * typed before would produce a Subagent that is neither the template nor the
     * user's own text. Empty string is a real value — the templates carry empty
     * `instructions`, and "this template adds no extra guidance" has to be
     * sayable rather than silently meaning "keep the old text".
     *
     * `enabled` is deliberately absent: whether a new agent starts enabled is the
     * user's answer, not a preset's. `id` is absent for the same class of reason —
     * the Host assigns it, and an edit must never be the result of "create from
     * template".
     *
     * A template with a `modelSpec` and no unique catalog match fills **nothing**
     * into the route: see {@link resolveTemplateRoute}. That is the plan's red
     * line — 不猜、不 fallback 到其他 GPT、不偷偷改模型.
     *
     * @param {{ key: string, name: string, description: string, backend?: string, provider?: string, model?: string, modelSpec?: string, reasoningEffort?: string, instructions: string }} template - one entry of {@link SUBAGENT_TEMPLATES}.
     * @param {any} [catalog] - the live `models()` catalog, for templates whose route must be resolved.
     * @returns {{ backend: string, key: string, name: string, description: string, provider: string, model: string, reasoningEffort: string, instructions: string }} the form patch.
     */
    function templateFormPatch(template, catalog) {
      // `backend` rides along from the template's own declaration, so the field on
      // each preset is read rather than decorative. Every template names `spawn`,
      // which is also the only backend the editor can still produce — the two facts
      // are asserted together in test/client-bundle.test.js. The value that actually
      // reaches the Host is decided by {@link subagentFormPayload}, which writes
      // `spawn` for a create and nothing at all for an edit.
      const backend = template.backend === 'codex' ? 'codex' : 'spawn';
      /** @type {{ provider: string, model: string, reasoningEffort: string }} */
      let route = { provider: template.provider || '', model: template.model || '', reasoningEffort: template.reasoningEffort || '' };
      if (backend === 'spawn' && typeof template.modelSpec === 'string') {
        const resolved = resolveTemplateRoute(catalog ?? null, template.modelSpec, template.reasoningEffort);
        route = resolved.ok
          ? { provider: resolved.provider, model: resolved.model, reasoningEffort: resolved.reasoningEffort }
          : { provider: '', model: '', reasoningEffort: '' };
      }
      return {
        backend,
        key: template.key,
        name: template.name,
        description: template.description,
        provider: route.provider,
        model: route.model,
        reasoningEffort: route.reasoningEffort,
        instructions: template.instructions,
      };
    }

    /**
     * The `subagent` payload one save from the editor produces.
     *
     * Extracted from `SubagentDialog` for the same reason {@link templateFormPatch}
     * is: the dialog exists only while it is open, and every static tree this
     * bundle's tests can build has it closed — so a rule written inline in its
     * `onSubmit` call is observable only in a real browser. This rule is the one
     * that must not be got wrong, because getting it wrong moves an existing
     * definition to a different transport on its first save.
     *
     * **`backend` is written by a create and by nothing else**, and the asymmetry
     * is the point:
     *
     * - a **create** states `spawn`. Since 0.6.1 removed the 执行方式 control this
     *   is the only backend a create can produce, and stating it explicitly is
     *   0.6.0's own save behaviour — a fresh record never depends on the
     *   compatibility reading of an absent field.
     * - an **edit** states no backend at all. The editor no longer presents the
     *   field, so it has no answer to give; `updateDefinition` keeps the stored
     *   value when the patch omits the key, which is what leaves a definition
     *   stored as `backend: 'codex'` on Codex instead of quietly moving it to
     *   `spawn` — the silent transport substitution this plugin exists to refuse.
     *
     * `provider` / `model` / `reasoningEffort` are absent for a Codex definition,
     * which has no DSH route: an empty `provider` would look like a route the user
     * failed to finish, and the Host's own validation reads an empty one as missing.
     *
     * @param {{ id?: string, key: string, name: string, description: string, provider: string, model: string, reasoningEffort: string, instructions: string, enabled: boolean }} form - the dialog's form state.
     * @param {boolean} creating - whether this save creates a definition (the dialog's `mode === 'create'`).
     * @param {boolean} onCodex - whether the definition being edited is stored on the Codex backend.
     * @returns {any} the `putSubagent` payload.
     */
    function subagentFormPayload(form, creating, onCodex) {
      return {
        ...(form.id === undefined ? {} : { id: form.id }),
        ...(form.key === '' ? {} : { key: form.key }),
        name: form.name,
        description: form.description,
        ...(creating ? { backend: 'spawn' } : {}),
        ...(onCodex
          ? {}
          : {
              provider: form.provider,
              model: form.model,
              reasoningEffort: form.reasoningEffort === '' ? undefined : form.reasoningEffort,
            }),
        instructions: form.instructions,
        enabled: form.enabled,
      };
    }

export { SUBAGENT_TEMPLATES, normalizeModelSpec, matchModelSpec, resolveTemplateRoute, templateFormPatch, subagentFormPayload };
