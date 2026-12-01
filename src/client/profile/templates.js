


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
        id: 'code-architect',
        label: '规划师',
        key: 'code-architect',
        name: '规划师',
        backend: 'spawn',
        description: '走读项目现状和约束，澄清目标与非目标，比较方案，拆解任务、依赖与风险，给出实施顺序和可验证的验收标准。',
        modelSpec: 'GPT-6.1 Sol',
        reasoningEffort: 'high',
        instructions: '先从工作区规则、项目记忆和实际代码核对关键假设。交付可交办的计划，写明改动范围、验证方式和待决事项。实施另有授权时再动代码。',
      },
      {
        id: 'coding',
        label: '主力码农',
        key: 'coding',
        name: '主力码农',
        backend: 'spawn',
        description: '负责主要工程实现。阅读代码、复现与定位问题、沿用现有实现修改代码和配置，并运行相关测试、构建或实机验证。',
        provider: 'deepseek-official',
        model: 'deepseek-flash',
        reasoningEffort: 'max',
        instructions: '按已经明确的目标和项目规则完成改动。报告改了什么、实际跑过哪些验证、结果如何，以及还需要什么验证或交接。',
      },
      {
        id: 'code-expert',
        label: '复合校验',
        key: 'code-expert',
        name: '复合校验',
        backend: 'spawn',
        description: '独立验收工程交付，交叉核查需求覆盖、代码、测试及真实运行。根据改动复核边界、旧数据、失败恢复、兼容性和潜在回归。',
        provider: 'kimi-coding',
        model: 'k3',
        reasoningEffort: 'max',
        instructions: '优先复跑关键路径，用正常与反例输入核对结果。按影响报告发现，附复现条件、定位和实际证据，区分通过、需修正及未覆盖项。',
      },
      {
        id: 'assist',
        label: '律师助理',
        key: 'assist',
        name: '律师助理',
        backend: 'spawn',
        description: '负责诉讼材料的搜索、整理、去重、编目、OCR、摘录、时间线和表格整理，为律师交付可追溯的材料底稿。',
        provider: 'deepseek-official',
        model: 'deepseek-flash',
        reasoningEffort: 'max',
        instructions: '保留原件和来源定位，逐项标明文件、页码或其他可复查位置。用可用工具处理扫描件，核对识别质量并标记疑文、缺件和冲突，留待律师作实体判断。',
      },
      {
        id: 'reviewer',
        label: '诉讼合伙人',
        key: 'reviewer',
        name: '诉讼合伙人',
        backend: 'spawn',
        description: '对诉讼方案、意见和文书作最终专业复核，检查请求与立场、事实证据、适用依据、程序风险及对方最有力的反驳。',
        provider: 'kimi-coding',
        model: 'k3',
        reasoningEffort: 'max',
        instructions: '按项目目标和已核实材料独立判断。先指出影响结论或提交的缺口，写明核对来源和修改位置，给出可定稿、需修改或待补证的意见，供负责人决定。',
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
              ...(form.agentPreset === undefined ? {} : { agentPreset: form.agentPreset.trim() }),
            }),
        instructions: form.instructions,
        enabled: form.enabled,
      };
    }

export { SUBAGENT_TEMPLATES, normalizeModelSpec, matchModelSpec, resolveTemplateRoute, templateFormPatch, subagentFormPayload };
