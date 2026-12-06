


    // ── Subagent templates ──────────────────────────────────────────────────
    /** Role presets for the create dialog. Model routing is selected by the user. */
    const SUBAGENT_TEMPLATES = [
      {
        id: 'code-architect',
        label: '规划师',
        key: 'code-architect',
        name: '规划师',
        backend: 'spawn',
        description: '走读项目现状和约束，澄清目标与非目标，比较方案，拆解任务、依赖与风险，给出实施顺序和可验证的验收标准。',
        instructions: '先从工作区规则、项目记忆和实际代码核对关键假设。交付可交办的计划，写明改动范围、验证方式和待决事项。实施另有授权时再动代码。',
      },
      {
        id: 'coding',
        label: '主力码农',
        key: 'coding',
        name: '主力码农',
        backend: 'spawn',
        description: '负责主要工程实现。阅读代码、复现与定位问题、沿用现有实现修改代码和配置，并运行相关测试、构建或实机验证。',
        instructions: '按已经明确的目标和项目规则完成改动。报告改了什么、实际跑过哪些验证、结果如何，以及还需要什么验证或交接。',
      },
      {
        id: 'code-expert',
        label: '复合校验',
        key: 'code-expert',
        name: '复合校验',
        backend: 'spawn',
        description: '独立验收工程交付，交叉核查需求覆盖、代码、测试及真实运行。根据改动复核边界、旧数据、失败恢复、兼容性和潜在回归。',
        instructions: '优先复跑关键路径，用正常与反例输入核对结果。按影响报告发现，附复现条件、定位和实际证据，区分通过、需修正及未覆盖项。',
      },
      {
        id: 'assist',
        label: '律师助理',
        key: 'assist',
        name: '律师助理',
        backend: 'spawn',
        description: '负责诉讼材料的搜索、整理、去重、编目、OCR、摘录、时间线和表格整理，为律师交付可追溯的材料底稿。',
        instructions: '保留原件和来源定位，逐项标明文件、页码或其他可复查位置。用可用工具处理扫描件，核对识别质量并标记疑文、缺件和冲突，留待律师作实体判断。',
      },
      {
        id: 'reviewer',
        label: '诉讼合伙人',
        key: 'reviewer',
        name: '诉讼合伙人',
        backend: 'spawn',
        description: '对诉讼方案、意见和文书作最终专业复核，检查请求与立场、事实证据、适用依据、程序风险及对方最有力的反驳。',
        instructions: '按项目目标和已核实材料独立判断。先指出影响结论或提交的缺口，写明核对来源和修改位置，给出可定稿、需修改或待补证的意见，供负责人决定。',
      },
    ];

    /** Applying any preset clears the previous route so it can be chosen for this role. */
    function templateFormPatch(template) {
      return {
        backend: template.backend,
        key: template.key,
        name: template.name,
        description: template.description,
        instructions: template.instructions,
        provider: '',
        model: '',
        reasoningEffort: '',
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

export { SUBAGENT_TEMPLATES, templateFormPatch, subagentFormPayload };
