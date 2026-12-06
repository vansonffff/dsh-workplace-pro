# dsh-workplace-pro 插件设置页升级计划（面向公开下载者）

> 文档状态：规划稿（只出方案，未改代码）  
> 目标仓库：`dsh-workplace-pro`（GitHub 公开仓 `vansonffff/dsh-workplace-pro`，当前基线 `v0.2.0-rc.2`）  
> 适用规范：仓库 `AGENTS.md`、DSH 插件视觉与交互设计规范 4.0（`DSH-PLUGIN-DESIGN-SYSTEM-4.0-SIDEBAR.md`，含 2026-12-06 第七章设置页与交互控件修订）  
> 已定决策：2026-12-06 维护者确认 §8 **Q1 = B**——常驻诊断路由使用独立前缀 `/workplace-pro/api/*`；本稿已按 B 对齐 §4、§5.0 与阶段 1 改动清单。§8 **Q2 = B**（界面采用通用能力表述）、**Q5 = A**（概览优先）亦已确认。
> 核心定位：将宿主原生「插件 → dsh-workplace-pro → 配置」页面升级为面向公开下载者的**环境体检与模块管理中心**，让首次安装者在打开插件后即可直接看清「本机核心功能能不能用、可选增强缺什么、怎么补」。

---

## 1. 现状基线

本节逐项核验当前代码库及相邻插件的真实能力与缺口，严格区分**已核实**（均附源码依据）与**推断 / 待核验**。

### 1.1 前置事实复核与修正

在复读源码后，对既有背景信息作出以下核实与修正（已核实）：

1. **三处现有设置入口真实形态**：
   - **插件详情页模块开关**：`src/client/module-settings.tsx:17-57` 仅包含 `features.profile`（工作区规则与角色）与 `features.multiProject`（项目工作台与多目录编排）两个布尔开关，由 `src/client/index.tsx:104-109` 注册至宿主 `plugins.bundle.config` 槽位（`key: 'dsh-workplace-pro'`），经公开 `ctx.configForms.get('workplace-pro')` 读写并携带 `revision` 围栏，**常驻挂载**（即使两开关全关仍可见）。
   - **「管理工作区」弹窗**：`src/client/workspace-dialog.tsx:34-38` 实际三页签文案为 **「项目与目录」「规则与技能」「编排与多智能体」**（注：前置摘要写为「编排与多执行器」，实际已于 2026-12-06 更名为「编排与多智能体」，见 `logs/dsh-workplace-pro.md:673` 与 `tests/client-components.spec.tsx:549`；仅 `workspace-dialog.tsx:6` 文件头注释仍留旧称）。
   - **项目编排设置**：`src/client/project-orchestration-settings.tsx:57-377` 承载按项目保存的「当前项目选择器（多项目时）」「主会话编排（`/work` 与 `/lead` 模式、派发前确认、独立会话自动回流）」「分流规则（内置规则说明 + 自定义分流规则：执行方式 / 执行器 / 模型 / 思考强度四列联动下拉）」。
2. **宿主常驻路由与功能开关的耦合缺口（关键发现）**：
   - 当前全部 14 条 `/codex-project/api/*` HTTP 路由（`src/dirs-http.ts:10-13`）均在 `mountMultiProjectHost(ctx)` 内挂载（`src/multi-project-host.ts:126`）。
   - `tests/feature-gate.spec.ts:112-115` 显式守护：当 `features.multiProject` 关闭时，这些路由全部撤回（`expect(routes).toHaveLength(0)`）。
   - 因此，若设置页要通过插件自有 HTTP 路由读取环境诊断，**新路由不能直接挂在 `mountMultiProjectHost` 内部**，否则用户关掉「项目工作台与多目录编排」后，设置页的环境诊断会立即 404。
3. **相邻增强插件的公开可得性（面向公开下载者的核心前提）**：
   - `dsh-runtime-bridge`（负责将本机 AGY / Codex / WorkBuddy CLI 桥接为 DSH 模型与子代理）：实读 `dsh-runtime-bridge/package.json:6`（`"license": "UNLICENSED"`）与 `dsh-runtime-bridge/README.md:124`（**「内部插件，未对外发布」**）。
   - `dsh-apple-calendar`（负责通过 macOS EventKit 提供 `ctx.appleCalendar` 服务）：实读 `dsh-apple-calendar/package.json:6-7`（`"license": "UNLICENSED", "private": true`），且仅支持 macOS（`dsh-apple-calendar/src/host/index.js:25`）。
   - **结论**：公开仓库下载者安装 `dsh-workplace-pro` 时，**默认环境中通常既没有 `dsh-runtime-bridge`，也没有 `dsh-apple-calendar` 与 Magpie**。设置页不能把这些可选扩展写成「报错故障」，而必须区分**核心内置能力（仅需 DSH 原生模型即可用）**与**可选外部集成（未装时清晰说明影响范围与补齐方式）**。

### 1.2 三类可发现项的真实能力与缺口

| 维度 | 现状真实能力（已核实） | 源码依据 | 面向公开下载者的真实缺口 |
|---|---|---|---|
| **1. CLI Runtime 与模型执行器** | ① 项目工作台与 `/lead` 编排通过 `ctx.get('sessionController').modelCatalog()` 读取宿主已注册的模型分组（带 30s 缓存），并在派发前辅以 `ctx.get('llm').listModels(provider)` 校验；内置 `codex`/`agy`/`workbuddy` 别名到 `*-runtime` 的映射。<br>② `profile` 半边通过 `ctx.get('llm').listProviders()/listModels()/resolveModelInfo()` 读模型目录，并通过 `ctx.get('subagents')` 探测 `spawn` 与 `codex` 子代理后端（`capabilities()` 仍返回 `codexBackend`，但面板消费端已在 0.6.1 移除）。<br>③ 客户端图标仅硬编码识别 `agy-runtime`、`codex-runtime`、`workbuddy-runtime`。 | `src/project-board-host.ts:141-165`、`183-197`、`444-458`、`774-813`；<br>`src/profile/model-catalog.js:84-129`；<br>`src/profile/index.js:264-296`；<br>`src/profile/subagent-dispatch.js:259-273`；<br>`src/client/runtime-icon.tsx:3-7`；<br>`test/client-panels.test.js:766-768` | ① **完全没有本机 CLI 可执行文件探测**（未查 `codex` / `agy` / `codebuddy` 是否安装、路径、版本、是否在 `PATH`）。<br>② **未区分两层就绪状态**：本插件不直接 `spawn` CLI，而是走 DSH 宿主模型/子代理注册表。若用户本机装了 `codex` 但 DSH 未安装桥接插件，当前只在派发失败时才报「未找到执行器」。<br>③ 插件设置页完全看不到当前宿主已就绪哪些原生模型或 CLI 执行器。 |
| **2. MCP 接入（滴答清单）** | ① `ProjectDidaSync` 通过 `ctx.get('tools')` 的 `executable(name, agent)` 判定两套调用路径：四条直连工具（`mcp__magpie__dida365__list_projects` / `create_task` / `update_task` / `get_project_with_undone_tasks`）齐全走 `direct`；否则 `mcp__magpie__call_tool` 可执行走 `gateway`；均无则报常量 `DIDA_UNAVAILABLE`。<br>② `detail()` 返回 `canSyncDida: this.dida.discoverable() && members.length > 0`，但 `discoverable()` 只检查 `tools.execute` 与 `tools.executable` 是否为函数，**并未检查滴答工具是否注册**。<br>③ 前端 `WorkbenchSync` 未在按钮层展示可用性，仅在用户点「同步…」→ 选「滴答清单任务」后发 `GET ?didaTargets=1`，失败时才红字报错。 | `src/project-dida-sync.ts:25-32`、`89-107`、`133-143`；<br>`src/project-board-host.ts:493`、`497-518`；<br>`src/client/project-workbench.tsx:535-604`；<br>`logs/dsh-workplace-pro.md:677-695` | ① **设置页零可见性**：用户装完插件后不知道滴答同步需要 Magpie + `dida365`，直到真正同步事项时才踩坑。<br>② **探测强绑定活跃会话**：现有 `route(agent)` 与 `didaAgent()` 必须先有项目关联会话并 `resolveAgent`，**新用户零工作区/零会话时无法探测**。<br>③ **网关态存在“伪就绪”盲区**：`mcp__magpie__call_tool` 存在仅证明 Magpie 网关已连上，**无法静态确认 Magpie 内部已接入并授权 `dida365`**。<br>④ 服务器名硬编码为 `magpie` + `dida365`，直连非 Magpie 命名的滴答 MCP 不会被当前同步逻辑识别。 |
| **3. Apple 日历集成** | ① `ProjectCalendarSync.service()` 通过 `ctx.get('appleCalendar')` 检查 5 个方法（`listCalendars` / `queryEvents` / `getEvent` / `createEvent` / `updateEvent`）是否齐全。<br>② `detail()` 返回 `canSyncCalendar`，但 `WorkbenchSync` 仅根据 `!item.date` 禁用按钮，未装日历插件时仍允许点击「Apple 日历」，点完才报「Apple 日历插件或连接不可用」。<br>③ 相邻插件 `dsh-apple-calendar` 实际额外提供同步无副作用的 `getStatus()`（返回 `platform`、`supported`、`bridge`、`defaultCalendarId`），当前未被消费。 | `src/project-calendar-sync.ts:36-50`；<br>`src/project-board-host.ts:491`、`497-498`；<br>`src/client/project-workbench.tsx:583-588`；<br>`dsh-apple-calendar/src/services/calendar-service.js:122-129` | ① **设置页无日历状态展示**，未装外部插件或权限未授时无前置指引。<br>② **无跨平台区分**：在 Windows / Linux 上仍渲染「Apple 日历（含 macOS 已登录的 iCloud）」按钮并报错，未降级说明「仅支持 macOS」。<br>③ 若打开设置页直接调 `listCalendars()`，可能拉起原生 EventKit 辅助进程并**意外触发 macOS TCC 权限弹窗**（已核实 `dsh-apple-calendar` 仅在收到首个桥接请求时才触发权限访问，见 `calendar-service.js:134-143`）。 |

### 1.3 推断与待核验项（显式标注）

- **待核验 1（无 `Agent` 调用 MCP 只读工具）**：`@deepseek-ai/dsh-tools/lib/types/index.d.ts:690,711` 已核实 `ToolRuntime.get(name)` 与 `ToolRuntime.schemas()` 省略 `scope` 时返回全局视图（且 `scripts/dida-targets-probe.cjs:36` 已在 Desktop `0.2.2-rc.5` 实测 `tools.get('mcp__magpie__call_tool')` 可用）；但阶段二若要在无活跃会话时通过 `tools.execute(...)` 主动测试 `mcp__magpie__find_tools` 或 `list_projects`，`dsh-mcp-client` 及审批中间件是否允许 `agent: undefined`，**尚未在真实 Desktop 核验**（须在阶段二开发前用探针实测）。
- **待核验 2（Windows / Linux 实机 PATH 与 `PATHEXT` 表现）**：本机为 macOS，Windows 桌面版 Electron 进程继承 `PATH` / `PATHEXT` 以及 `codex.cmd` / `agy.exe` 位置为基于 Node 规范的**推断**，需在阶段三跨平台验收时核实。
- **待核验 3（宿主 `plugins.bundle.config` 容器精确宽度与滚动行为）**：已核实 `ModuleSettings`（`src/client/index.tsx:106-107`）与 `dsh-runtime-bridge`（`dsh-runtime-bridge/lib/client.js:518-520`）均挂载于该槽位，但该宿主弹窗内容列在窄宽 / 深色模式下的实际宽度与内边距需在阶段一真实宿主验收时实测确认。

---

## 2. 面向公开下载者的判断标准

公开下载者打开「插件 → dsh-workplace-pro → 配置」时，设置页必须先回答三个问题：**「我现在能不能直接用？」「哪些是可选增强、现在缺什么？」「如果我想补齐，下一步去哪做？」**。

为此定义三类顶层用户状态（基于核心能力与可选扩展分层判定，避免把「没装可选插件」渲染成整页报错）：

| 用户状态 | 判定条件 | 顶部就绪概览文案与形态 | 各分区应给出的反馈与行动指引 |
|---|---|---|---|
| **状态 A：全新安装 / 未就绪** | 满足任一阻断条件：<br>1. 两个功能模块开关（`profile` 与 `multiProject`）均关闭；<br>2. 宿主 `llm` / `sessionController.modelCatalog()` 返回 **0 个可用模型**（用户尚未在 DSH 配置任何模型）；<br>3. 宿主核心服务缺失（如 `webServer` / 诊断接口不可达）。 | **Neutral Gray Notice Surface**（遵循 DSH 4.0 §1.6 / §2.4.5，不用红底告警）：<br>标题：`需要完成基础配置后才能使用`<br>说明：精确指出缺失项（如「尚未检测到可用模型，请先在 DSH「设置 → 模型」配置至少一个模型提供方」或「全部功能模块已停用，请在下方重新开启」）。 | - **运行环境**：明确标出「宿主未配置模型」，给出跳转指引文案（`前往 DSH「设置 → 模型」配置`）。<br>- **连接与集成**：按实探测展示未接入项，但标注为「可选」，不喧宾夺主。<br>- **模块开关**：若全关，在行旁提示「重新开启即可恢复工作区入口」。 |
| **状态 B：核心已就绪，可选增强缺依赖**（公开下载者最常见状态） | 至少开启一个功能模块，且 DSH 宿主已有 ≥1 个原生可用模型；但以下可选依赖缺失一项或多项：<br>- 未装本机 CLI（`codex` / `agy` / `codebuddy`）<br>- 本机已装 CLI，但 DSH 未安装桥接插件（`modelCatalog` 中无 `*-runtime`）<br>- 未配置 Magpie 或滴答 MCP 工具<br>- 未安装 Apple 日历插件（macOS）或当前非 macOS 平台 | **紧凑状态摘要（Meta + Status Dot，非阻断型 Notice）**：<br>主文：`核心功能已就绪 · N 项可选集成未启用`<br>辅文：`多项目、工作区规则与原生模型编排可直接使用；下方可按需补齐外部 CLI 或日程/任务同步。` | 逐项精准区分缺什么与怎么补：<br>- **未装 CLI**：`未检测到可执行文件` + 说明「仅在使用外部 CLI 编排时需要，不影响原生模型」。<br>- **已装 CLI 但 DSH 未桥接**：`本机已安装（vX.Y.Z），DSH 未桥接` + 说明「已在本机找到命令，但 DSH 当前未注册对应 Runtime 提供方；需在 DSH 安装并启用 CLI 桥接插件后才能派发」。<br>- **未装 Magpie / 无滴答工具**：`未检测到工具` + 说明「需要配置 Magpie MCP（直连或网关模式）并接入 dida365；不影响项目内本地任务管理」。<br>- **macOS 未装 Apple 日历插件**：`未检测到日历插件` + 说明「需要安装并启用 dsh-apple-calendar 插件；不影响项目内本地日程」。<br>- **非 macOS 平台**：`当前系统不支持` + 说明「Apple 日历同步仅支持 macOS；Windows/Linux 可使用项目内日程或滴答清单」。 |
| **状态 C：全能力就绪** | 两个核心模块均已启用、宿主原生模型可用，且本机至少一路 CLI 已安装并接入 DSH 模型目录、滴答工具已注册、（macOS 下）Apple 日历服务可用。 | **普通 Meta 行（遵循 DSH 4.0 §1.6「不硬凑厚重成功卡片」）**：<br>`已就绪 · N 个模型提供方 · M 路外部 CLI · 集成已连接 · 检测于 HH:mm` | 各行显示轻量只读状态（版本号、调用形态、服务可用态），无多余引导噪音，页面保持紧凑可扫。 |

---

## 3. 设置页信息架构

### 3.1 总体布局与视觉规范约束

完全遵循 `DSH-PLUGIN-DESIGN-SYSTEM-4.0-SIDEBAR.md`：
- **承载位置**：沿用宿主官方 `plugins.bundle.config` 槽位（`key: 'dsh-workplace-pro'`，即「设置 → 插件 → dsh-workplace-pro → 配置」）。**严禁重新注册 `settings.section`**（`test/client-panels.test.js:305` 硬守卫）。
- **双层卡片与分组标题（§7.1）**：在宿主插件详情页画布上采用 macOS 系统设置风 —— **13px 外置分组标题**（`color: var(--dsw-alias-label-secondary)`）+ 下方 **12px 圆角纯白/宿主卡底设置卡片**（`var(--dsw-alias-settings-card-fill)` + `0.5px` 细边框）；分组级动作按钮（如「重新检测」）为 **28px 轻量 outline 按钮**，与外置标题**右上角平行对齐**。
- **反嵌套与分隔线节制（§0.8 / §3.6 / §7.1）**：**禁止 Card in Card**；同一分组卡片内多条设置/状态行之间仅使用 **1px 细分隔线**（`--dsw-alias-border-l2`）。
- **配色与状态表达（§2.4 / §2.4.5）**：**不依赖红/黄/绿配色体系**表达业务状态，全部依赖清晰文字 + 中性圆点/徽标 + 图标；Switch 继续直接复用 `@deepseek-ai/dsh-client-ui-primitives` 的原生 `Switch`。
- **防溢出与样式回归（§7.6 + `tests/client-styles.spec.ts`）**：所有分组与行容器声明 `grid-template-columns: minmax(0, 1fr); min-width: 0;`，且新增 CSS **禁止出现 `font-size: 15px`、`font-weight: 600`、`min-height: 44px`**（避免触犯 `tests/client-styles.spec.ts:69-70,114`）。

### 3.2 分区结构（自上而下）

```text
┌─ 顶部就绪概览（紧凑摘要 / 阻断 Notice）                [ ↻ 重新检测 ] ─┐
├─ 分区 1：运行环境（模型与本机 CLI）                                      ─┤
│   ├─ 行：DSH 宿主模型与编排通道（原生提供方数 / 子代理通道状态）         │
│   └─ 表格：本机 CLI Runtime 探测（Codex / AGY / WorkBuddy）              │
├─ 分区 2：连接与集成（可选外部同步）                                      ─┤
│   ├─ 行：滴答清单（MCP）（直连 / 网关 / 未检测到 + 阶段二「测试连接」）   │
│   └─ 行：Apple 日历（macOS 专属）（已就绪 / 未装插件 / 非 macOS 降级）   │
├─ 分区 3：模块开关（保留现有 ModuleSettings 原样契约）                    ─┤
│   ├─ 行：工作区规则与角色 [Switch]                                       │
│   └─ 行：项目工作台与多目录编排 [Switch]                                 │
├─ 分区 4：关于与使用引导                                                  ─┤
│   ├─ 行：插件版本、运行平台、工作区配置入口指引                          │
│   └─ 行：本地数据目录说明（~/.dsh-codex-project/dirs.db 等只读说明）     │
└──────────────────────────────────────────────────────────────────────────┘
```

| 分区 | 目的 | 为什么放插件设置页，而不是「管理工作区」弹窗 |
|---|---|---|
| **顶部就绪概览** | 1 秒汇总本机状态（状态 A / B / C），提供全局「重新检测」入口（与「上次检测时间」）。 | 反映的是**整机 + 宿主插件组合级**健康状态，与任何单个工作区无关；新用户未建立工作区前就能看到。 |
| **分区 1：运行环境** | 展示 DSH 宿主模型目录概况、子代理后端可用性，以及本机三路 CLI（Codex / AGY / WorkBuddy）的安装态与宿主桥接态对照。 | CLI 是否安装、DSH 是否挂了桥接插件、宿主配了哪些模型，全部属于**本机与全局宿主环境**；「管理工作区 → 编排与多智能体」是在此前提下为具体项目选路由，不应重复承担装机排障职责。 |
| **分区 2：连接与集成** | 展示滴答清单 MCP（直连/网关）与 Apple 日历插件的连接状态、平台适配说明与补齐步骤（阶段二补齐只读连通测试）。 | MCP 服务挂载与日历插件安装属于**全局宿主级集成**；把报错从「工作台点同步才炸」提前到设置页统一可见，减少排障成本。 |
| **分区 3：模块开关** | 承载 `features.profile` 与 `features.multiProject` 两个 volatile 开关（即时挂卸，保留数据）。 | 本身就是插件级行配置，且在两模块全关时仍须常驻可恢复；同时完整保留既有 `ModuleSettings` 交互与测试契约。 |
| **分区 4：关于与使用引导** | 展示插件版本、操作系统与架构、配置文件位置、以及指向「左栏工作区 `…` → 管理工作区」和项目工作台的定位指引（阶段二可增「复制脱敏诊断摘要」）。 | 面向公开下载者的基础元信息与排障入口，解决新手装完插件后「去哪打开功能、出问题附什么信息」的困惑。 |

### 3.3 明确不该上设置页的项及理由

| 排除项 | 现归属位置 | 不上插件设置页的理由 |
|---|---|---|
| 工作区项目模式（单项目 / 多项目）、旧项目记录 | 「管理工作区 → 项目与目录」 | 按原生 `workspaceId` 独立保存，属工作区级结构配置，放全局设置页会引发作用域混淆。 |
| 附加可写目录列表与 `FolderPicker` | 「管理工作区 → 项目与目录」 | 按工作区独立授权，强依赖当前工作区主目录上下文。 |
| Profile 类型、默认立场、预设提示词编辑、注入预览、工作区技能目录 | 「管理工作区 → 规则与技能」 | 2026-10 合并已明确撤销 `settings.section` 并统一收口至「管理工作区」（`test/client-panels.test.js:305`），不得回退为双入口。 |
| 主会话模式（`/work`/`/lead`）、派发前确认、自动回流、自定义分流规则、专用子代理模板 | 「管理工作区 → 编排与多智能体」 | 全部按项目或按工作区生效，且依赖具体项目目录与角色策略。 |
| CLI 执行器路径覆盖、代理 URL、审批模式、沙箱开关、子代理默认模型 | `dsh-runtime-bridge` 自身设置页 | 职责属于外部桥接插件，本插件不直接拉起 CLI 进程；在 `dsh-workplace-pro` 里重复建配置项会导致双源冲突。 |
| Magpie MCP Hub 地址、服务器增删、API Key / Token | Magpie 自身或 DSH MCP 设置 | 违反安全红线（不得读取、展示、复制或托管凭据与 `~/.config/magpie/library.json`）。 |
| 默认同步目标日历 / 滴答清单选择 | 项目工作台「同步…」弹窗 | 不同法律项目往往同步到不同案件清单或日历，全局硬绑定反而易写错目标。 |

---

## 4. 设置页字段表

下表按分区列出全部设置与状态字段，可直接作为前后端接口与组件实现清单。

| 分区 | 名称 | 类型 | 数据来源（服务 / 读取方式） | 状态取值与对应文案 | 刷新时机 | 读写性 | 平台限制 | 失败态文案 |
|---|---|---|---|---|---|---|---|---|
| 顶部概览 | 整体就绪摘要 | 只读状态（摘要条 / Notice） | 前端基于诊断接口 `GET /workplace-pro/api/environment` 返回结果 + `configForms` 两开关态聚合计算 | - `blocked`：`需要完成基础配置后才能使用`（附具体阻断原因）<br>- `partial`：`核心功能已就绪 · {n} 项可选集成未启用`<br>- `ready`：`已就绪 · {p} 个模型提供方 · {c} 路 CLI · 集成已连接` | 打开设置页即查；点击「重新检测」刷新；切换模块开关后本地重算 | 只读 | 全平台 | `暂时无法读取运行环境状态，不影响模块开关保存。` +「重试」按钮 |
| 顶部概览 | 重新检测 | 动作按钮（28px outline） | 触发 `GET /workplace-pro/api/environment?refresh=1`（绕过 host 30s 缓存） | 默认：`重新检测`；进行中：`检测中…`（按钮 disabled 且保持同宽） | 手动触发 | 操作 | 全平台 | 保留上次已加载数据，就地显示 `role="alert"` 错误条 |
| 顶部概览 | 检测时间戳 | 只读 Metadata | 诊断响应 `checkedAt`（ISO 字符串转本地 `HH:mm:ss`，`tabular-nums`） | `检测于 22:30:15`；未完成时显示 `—` | 随诊断响应更新 | 只读 | 全平台 | 保留上次时间戳，无历史值时显示 `—` |
| 运行环境 | DSH 宿主模型目录 | 只读状态行 | host 读 `ctx.get('sessionController')?.modelCatalog()`，缺失时回退 `ctx.get('llm')?.listProviders()` | - 有模型：`可用 · {providerCount} 个提供方（{modelCount} 个模型）`（可展开/提示提供方名称列表）<br>- 0 个模型：`未配置模型 · 请先在 DSH「设置 → 模型」添加至少一个模型`<br>- 服务缺失：`宿主未提供模型服务` | 打开即查 + 手动刷新 | 只读 | 全平台 | `读取宿主模型目录失败：{reason}` |
| 运行环境 | 子代理调度通道 | 只读状态行 | host 读 `ctx.get('subagents')`（检查 `getProvider('spawn')` 与 `list()`） | - `spawn` 可用：`可用（已注册：{providers}）`<br>- 无 `spawn`：`未启用原生子代理后端`<br>- 服务缺失：`宿主未挂载子代理服务（不影响独立会话派发）` | 打开即查 + 手动刷新 | 只读 | 全平台 | `读取子代理服务状态失败` |
| 运行环境 | 本机 CLI Runtime 列表（Codex / AGY / WorkBuddy） | 只读表格（4 列：执行器 / 本机 CLI / DSH 桥接 / 说明） | host 并发探测三路可执行文件（`codex` / `agy` / `codebuddy`+macOS app fallback）执行 `--version`，并与 `modelCatalog` 中 `codex-runtime` / `agy-runtime` / `workbuddy-runtime` 及 `subagents.list()` 交叉对照 | 每行状态组合：<br>- `ready`（本机已装 + DSH 已桥接）：`已就绪` · 显示 `vX.Y.Z`、路径（中间截断 + 完整 Tooltip）、`PATH` / `补充目录` 来源与已注册模型数<br>- `cli-only`（本机已装 + DSH 未桥接）：`已安装，未桥接` · 显示版本与路径，提示「需在 DSH 安装并启用 CLI 桥接插件」<br>- `bridge-only`（本机未检出 + DSH 已注册）：`已桥接（自定义路径）` · 提示「DSH 已注册该提供方，但未在默认 PATH 检出可执行文件」<br>- `missing`（均未检出）：`未安装（可选）` · 显示所需命令名与简短安装说明<br>- `timeout` / `error`：`版本检测超时` / `无法执行`（仍展示已发现路径） | 打开即查（命中 host 30s 缓存）+ 手动刷新（`?refresh=1` 强制重扫）；**禁止后台定时轮询** | 只读 | 全平台（macOS/Linux 查 `X_OK`；Windows 兼顾 `PATHEXT`；`WorkBuddy.app` 回退路径仅 macOS） | 单行独立失败不影响其他行；显示 `检测失败：{briefReason}`，保留整表其余行 |
| 连接与集成 | 滴答清单（MCP） | 只读状态行（阶段二增加「测试连接」28px outline 按钮） | host 读 `ctx.get('tools')` 全局视图（`tools.get()` / `tools.schemas()`），判定直连 4 工具 vs 网关 `mcp__magpie__call_tool`；阶段二点击测试时执行只读探针 | - `direct`：`已连接（直连模式 · 4/4 工具就绪）`<br>- `gateway-unverified`（阶段一默认）：`已检测到 Magpie 网关（dida365 连通性待测试或同步时校验）`<br>- `gateway-verified`（阶段二测试通过）：`已连接（Magpie 网关 · {count} 个可写清单）`<br>- `gateway-dida-missing`（阶段二测试发现未接 dida365）：`Magpie 在线，但未发现 dida365 工具`<br>- `missing-mcp`（有其他 MCP 但无 Magpie/滴答）：`未检测到滴答工具（已挂载其他 MCP）`<br>- `none`：`未配置（可选）· 需接入 Magpie 与 dida365 MCP`<br>- `no-runtime`：`宿主未挂载工具运行时` | 静态状态：打开即查 + 手动刷新；<br>主动连通测试（阶段二）：**仅手动点击触发** | 只读（阶段二含只读测试动作） | 全平台 | 测试失败时就地显示真实错误摘要（截断 ≤200 字，复用 `project-dida-sync.ts:122` 口径）+ 重试 |
| 连接与集成 | Apple 日历 | 只读状态行（阶段二 macOS 下增加「测试连接」按钮） | host 先判 `process.platform === 'darwin'`；再查 `ctx.get('appleCalendar')` 5 方法是否齐全，齐全且存在 `getStatus()` 时同步读取桥接态（**打开时不调 `listCalendars()`**）；阶段二点测试再调 `targets()` | - `unsupported-os`：`当前系统不支持（仅限 macOS）`（降级中性态）<br>- `not-installed`：`未安装插件（可选）· 需安装并启用 dsh-apple-calendar`<br>- `incomplete`：`日历服务接口不完整`<br>- `ready`（阶段一）：`插件已就绪（点击工作台同步或测试连接验证权限）`（若 `getStatus()` 返回 `bridge.state`，附注桥接状态）<br>- `verified`（阶段二测试通过）：`已连接 · {count} 个可写日历`<br>- `permission-denied`（阶段二测试）：`缺少日历访问权限 · 请在 macOS「系统设置 → 隐私与安全性 → 日历」授权` | 静态状态：打开即查 + 手动刷新；<br>主动拉取日历列表（阶段二）：**仅手动点击触发** | 只读（阶段二含只读测试动作） | 仅 macOS 可用；Windows/Linux 明确降级为不可用说明 | 测试失败时显示桥接错误原因（不掩盖为“未安装”）+ 重试 |
| 模块开关 | 工作区规则与角色 | 开关（原生 `Switch`） | `ctx.configForms.get('workplace-pro')` 读写 `['features', 'profile']`（volatile，带 `revision`） | 开：`aria-checked="true"`；关：`aria-checked="false"`；保存后提示「已保存。已保存的工作区和目录配置会保留。」（与现有 `module-settings.tsx:36` 一致） | 经 `useSyncExternalStore` 订阅表单实时同步 | 可写 | 全平台 | `保存未成功，请核对当前状态后重试。`（保持原开关态，不丢契约） |
| 模块开关 | 项目工作台与多目录编排 | 开关（原生 `Switch`） | `ctx.configForms.get('workplace-pro')` 读写 `['features', 'multiProject']`（volatile，带 `revision`） | 同上；切换后派发 `dsh-workplace-pro:features` 事件即时挂卸右侧栏与工作区总览 | 经 `useSyncExternalStore` 订阅表单实时同步 | 可写 | 全平台 | 同上 |
| 关于与引导 | 插件版本与运行平台 | 只读信息行 | 版本从 `package.json`（构建/host 注入），平台从 `process.platform` + `process.arch` + `process.versions.node` | 如：`v0.2.0-rc.2 · macOS (arm64) · Node 22.x` | 打开即查 | 只读 | 全平台 | 接口不可达时至少回退显示客户端内联版本号 |
| 关于与引导 | 本地数据与配置入口说明 | 只读说明行 | 静态说明 + host 返回的数据文件脱敏路径（如 `~/.dsh-codex-project/dirs.db` 或环境变量覆盖提示，不展示敏感内容） | 说明「工作区项目模式、附加目录、规则与编排请在左栏工作区 `…` →「管理工作区」配置；停用模块不会删除已保存数据。」 | 打开即查 | 只读 | 全平台 | 始终可静态展示基础引导文案 |
| 关于与引导（阶段二） | 复制诊断摘要 | 动作按钮（28px outline） | 客户端将当前只读诊断快照序列化为脱敏 Markdown（含版本、OS、模型数、CLI 状态与版本、MCP/日历状态；**脱敏用户家目录路径为 `~`，不含工作区名、文件路径或任何凭据**） | 点击后写入剪贴板，瞬时提示 `已复制 ✓`（2.5 秒后自动清除，遵循 §7.4） | 手动触发 | 操作 | 全平台 | 剪贴板 API 不可用时提示 `无法访问剪贴板，请手动复制` |

---

## 5. 三类探测的技术方案与代价

### 5.0 公共传输架构：常驻 Host HTTP 诊断路由

**为什么必须放 Host 侧并走常驻 HTTP 路由**：
1. `tsdown.config.ts:49-69` 的 client purity gate 硬性禁止 browser bundle 引入任何 `node:*` 模块（`node:child_process`、`node:fs`、`node:os`、`node:path` 均只能在 host 侧运行）。
2. 如 §1.1 已核实，现有 `mountDirsHttp` 位于 `mountMultiProjectHost` 内部（`src/multi-project-host.ts:126`），一旦用户关闭 `features.multiProject`，`/codex-project/api/*` 路由全部撤回。而设置页（`plugins.bundle.config`）是**常驻入口**，不能在 `multiProject` 关闭时瘫痪。
3. **对比 Typert Remote vs 独立常驻 HTTP 路由**：
   - 若挂入 `ctx.remote.workspaceProfile`，会迫使 profile 半边直接读取 multiProject 的同步检测器（`ProjectCalendarSync` / `ProjectDidaSync`）或重做一份副本，触犯 `AGENTS.md`「两个半边互不越界」原则，且每次改方法签名均须重新生成 `typert.host.js` / `typert.remote-client.js`。
   - **推荐方案**：在插件顶层 `src/index.ts`（两个半边之外、主 `apply()` 常驻生命周期内）挂载极薄的只读诊断 HTTP 路由，复用 `connection.requestRejection(request) ?? localhostRequestRejection(request)` 同一安全门禁（与 `src/dirs-http.ts:41-48` 保持同等本地回环与宿主鉴权级别）。
   - 路由路径建议：
     - 阶段一：`GET /workplace-pro/api/environment`（支持 `?refresh=1` 绕过缓存）。已定采用独立前缀（§8 Q1 = B），`/codex-project/api/*` 不再承载常驻接口。
     - 阶段二（主动测试）：`POST /workplace-pro/api/environment/test`（`{ target: 'dida' | 'calendar' }`，明确使用 `POST` 表达非纯静态读操作、避免浏览器/代理预取误触发）。

**前缀归属与守卫（已定 B 后新增的硬要求）**：
- 两个前缀并列声明在同一处常量模块（如 `src/api-paths.ts` 导出 `DIRS_API_BASE` 与 `PLUGIN_API_BASE`），`src/dirs-http.ts`、`src/index.ts`、`src/client/api.ts` 均引用，禁止散落字符串字面量。
- `DIRS_HTTP_PATHS` 的注释写明「`multiProject` 半边路由表」，只描述自己那一族，保持名单与挂载点一一对应。
- 新前缀必须与既有路由同级通过 `connection.requestRejection(request) ?? localhostRequestRejection(request)`；**一条不受门禁的常驻路由属于缺陷，不是简化**，需有测试断言覆盖。

**建议响应类型草案（TypeScript）**：

```ts
export interface EnvironmentSnapshot {
  checkedAt: string
  pluginVersion: string
  platform: { os: NodeJS.Platform; arch: string; nodeVersion: string }
  host: {
    modelsAvailable: boolean
    providerCount: number
    modelCount: number
    providers: Array<{ id: string; name: string; modelCount: number }>
    subagentsAvailable: boolean
    spawnProvider: boolean
    subagentProviders: string[]
  }
  clis: Array<{
    id: 'codex' | 'agy' | 'workbuddy'
    displayName: string
    providerId: 'codex-runtime' | 'agy-runtime' | 'workbuddy-runtime'
    binaryNames: string[]
    localStatus: 'found' | 'missing' | 'timeout' | 'error'
    executablePath?: string
    pathSource?: 'PATH' | 'fallback'
    version?: string
    localError?: string
    bridgeStatus: 'registered' | 'unregistered'
    bridgeModelCount: number
    subagentRegistered: boolean
  }>
  integrations: {
    dida: {
      status: 'direct' | 'gateway-unverified' | 'missing-mcp' | 'none' | 'no-runtime'
      route?: 'direct' | 'gateway'
      directToolsPresent: number
      directToolsRequired: number
      hasGatewayCallTool: boolean
      hasGatewayFindTools: boolean
      otherMcpCount: number
    }
    appleCalendar: {
      status: 'unsupported-os' | 'not-installed' | 'incomplete' | 'ready'
      supportedPlatform: boolean
      bridgeState?: string
      defaultCalendarId?: string | null
    }
  }
}
```

### 5.1 方案一：CLI Runtime 发现（双层探测）

1. **探测目标（与现有代码对齐）**：
   - `codex`（对应 `codex-runtime`）：命令 `codex`；
   - `agy`（对应 `agy-runtime`）：命令 `agy`；
   - `workbuddy`（对应 `workbuddy-runtime`）：命令 `codebuddy`（macOS 附加回退 `/Applications/WorkBuddy.app/Contents/Resources/app.asar.unpacked/cli/bin/codebuddy`，口径与 `dsh-runtime-bridge/lib/adapters/workbuddy.js:19` 一致）。
2. **本机可执行文件探测算法（仅 host 侧，纯 Node 内置）**：
   - **步骤 1（定位路径）**：按顺序扫描：
     1. `process.env.PATH` 拆分出的绝对路径目录（记录 `pathSource: 'PATH'`）；
     2. 常见桌面 GUI 进程易缺失的补充搜索目录（记录 `pathSource: 'fallback'`）：
        - macOS：`/opt/homebrew/bin`、`/usr/local/bin`、`~/.local/bin`（`workbuddy` 末尾追加内置 App 路径）；
        - Linux：`/usr/local/bin`、`~/.local/bin`；
        - Windows：优先按 `PATHEXT`（默认 `.EXE;.CMD;.BAT;.COM`）匹配 `PATH` 目录，补充 `%APPDATA%\npm`、`%LOCALAPPDATA%\Programs`。
     - 校验：`stat(file).isFile()` + POSIX 下 `access(file, constants.X_OK)`（Windows 以文件存在及扩展名匹配判定）。
   - **步骤 2（安全读取版本）**：
     - 命中路径后执行 `execFile(executablePath, ['--version'], { timeout: 2500, maxBuffer: 64 * 1024, windowsHide: true, shell: false })`（**严禁 `shell: true`**，规避任何路径空格或元字符注入风险）；
     - 优先取 `stdout` 首行非空文本（部分 CLI 将版本输出到 `stderr` 时回退 `stderr` 首行），正则清洗控制字符并截断 ≤80 字符；
     - 若超时（`err.killed || err.code === 'ETIMEDOUT'`），保留已发现的 `executablePath` 并标 `localStatus: 'timeout'`，不抹掉路径信息。
   - **步骤 3（并发、缓存与防雪崩）**：
     - 三路探测经 `Promise.allSettled` 并行执行，单条超时 2.5s，整体受外层 4s 软预算约束；
     - host 内存维护 **30 秒 TTL 缓存 + single-flight 并发去重**（多窗口同时打开设置页只触发一次子进程探测）；前端传 `?refresh=1` 时丢弃缓存重新探测。
3. **DSH 宿主桥接层交叉对照**：
   - 并行读取 `ctx.get('sessionController')?.modelCatalog()`（回退 `ctx.get('llm')?.listProviders()` + `listModels()`）和 `ctx.get('subagents')?.list?.()`；
   - 将每个 CLI 的 `providerId`（`codex-runtime` / `agy-runtime` / `workbuddy-runtime`）与宿主模型分组比对，输出 `bridgeStatus` 与 `bridgeModelCount`；同时保留宿主全部可用提供方统计（让只用 DeepSeek / OpenAI 等原生模型的用户看到自己已就绪）。
4. **改动面、风险与路由需求**：
   - **新增文件**：`src/environment-probe.ts`（纯探测模块，依赖注入可单测，不依赖真实本机 CLI）、`tests/environment-probe.spec.ts`；
   - **修改文件**：`src/index.ts`（挂载常驻诊断路由）、`src/client/api.ts`（新增 `fetchEnvironment`）、`src/client/plugin-settings.tsx`（新建页面组件）、`src/client/index.tsx`（槽位改为渲染 `PluginSettingsPage`）、`src/client/styles.ts`；
   - **风险与缓解**：
     - *风险 1*：某些包装脚本型 CLI 启动 Node/Electron 较慢，2.5s 可能偶发超时 → 保留路径并提示「已找到文件，版本检查超时」，不误判为未安装；
     - *风险 2*：Windows `.cmd` 文件在 `execFile(..., { shell: false })` 下可能报 `EINVAL`（Node 安全更新 CVE-2024-27980 行为）→ 针对 Windows `.cmd`/`.bat` 需通过 `cmd.exe /d /s /c` 仅传递已校验真实存在的绝对路径 + 固定常量参数 `--version`，或在阶段三 Windows 实机测试时明确验证；
     - *风险 3*：macOS GUI 进程 `PATH` 极短（通常只有 `/usr/bin:/bin:/usr/sbin:/sbin`），易误报未安装 → 已通过 `fallback` 搜索目录覆盖，且 UI 明确标出「位于补充目录（不在当前 GUI PATH 中）」，帮助排障。
   - **是否需要新增路由**：**需要**（1 条常驻只读 `GET` 路由）。

### 5.2 方案二：MCP 接入发现（滴答清单直连 + 网关双形态）

1. **阶段一：零副作用、无需 `Agent` 的静态注册层探测**：
   - 获取 `tools = ctx.get('tools')`（保持 `src/index.ts` 不静态 `inject: ['tools']`，守住 `tests/plugin-shape.spec.ts:11-18` 回归底线）。
   - 优先使用 `tools.get(name)`（已核实 `@deepseek-ai/dsh-tools/lib/types/index.d.ts:690` 与 `scripts/dida-targets-probe.cjs:36` 均支持无 `scope` 全局查询）；若宿主精简测试替身仅有 `schemas()`，则从 `tools.schemas()` 按 `name` 集合查询。
   - 复用 `src/project-dida-sync.ts` 导出的共享常量（抽取 `DIDA_DIRECT_TOOLS`、`DIDA_GATEWAY_TOOL`、`MAGPIE_FIND_TOOLS`，避免判据漂移）：
     - 四条直连名（`mcp__magpie__dida365__list_projects`、`create_task`、`update_task`、`get_project_with_undone_tasks`）全部存在 → `status: 'direct'`、`route: 'direct'`；
     - 否则 `mcp__magpie__call_tool` 存在 → `status: 'gateway-unverified'`、`route: 'gateway'`（同时记录 `mcp__magpie__find_tools` 是否存在）；
     - 否则统计 `tools.schemas()` 中 `name.startsWith('mcp__')` 的工具数量：`> 0` 记 `missing-mcp`，`= 0` 记 `none`。
   - **诚实呈现边界**：在 `gateway-unverified` 状态下，界面明确说明「已检测到 Magpie 网关；是否已接入 dida365 需点击测试或同步时验证」，**绝不把网关在线误报为滴答已连通**。
2. **阶段二：按需触发的只读连通性测试（点击「测试连接」）**：
   - 仅用户显式点击按钮时触发 `POST /workplace-pro/api/environment/test` (`{ target: 'dida' }`)；
   - **执行路径（按可用性降级）**：
     - 优先方案：若存在任意一个已加载工作区的可用会话（经 `sessionController.resolveAgent`），或若阶段二前探针验证 `tools.execute` 允许无 `agent` 执行只读 MCP 调用，则执行只读探测：
       - `direct` 路径：直接调用 `mcp__magpie__dida365__list_projects`（`{}`），统计可写清单数（复用 `ProjectDidaSync.targets` 过滤逻辑，只读不写）；
       - `gateway` 路径：优先调用 `mcp__magpie__call_tool({ name: 'dida365__list_projects', arguments: {} })`（复用 `readValues()` 解析拼接 JSON），一步验证 Magpie 在线 + `dida365` 已注册 + 滴答 OAuth 令牌有效 + 可写清单数；
     - 若当前无活跃会话且宿主不允许无 `agent` 调 `tools.execute`，诚实提示「请先在任意工作区打开一个会话后再测试滴答连接」（不伪造假 `Agent` 对象绕过宿主契约）。
   - 超时限制：10 秒独立 `AbortSignal.timeout(10_000)` + 进程内并发防重入锁。
3. **改动面、风险与路由需求**：
   - **修改文件**：`src/project-dida-sync.ts`（导出常量与静态全局探测辅助方法 `inspectGlobal()`，不改变现有 `route(agent)`/`sync()` 行为）、`src/environment-probe.ts`、`src/index.ts`（阶段二增加 `POST` 测试路由）、`tests/project-dida-sync.spec.ts`；
   - **风险与缓解**：
     - *风险 1*：若未来某会话通过 `tools.restrict()` 屏蔽了 MCP，全局视图显示「已注册」但该受限会话仍无法同步 → 文案注明「以宿主全局工具表为准，受限子会话可能不可用」；
     - *风险 2*：Magpie 启动慢或冷启动未就绪时刚进设置页显示「未配置」→ 提供「重新检测」按钮一键复查；
     - *风险 3*：若用户不走 Magpie、直连官方/第三方 `dida365` MCP（如 `mcp__dida365__list_projects`）→ 阶段一可在扫描 `otherMcpCount` 时识别名称含 `dida365` 的工具并提示「检测到非 Magpie 命名的滴答工具，当前版本仅适配 Magpie 通道」（详见 §8 开放问题 3）。
   - **是否需要新增路由**：阶段一复用同一条 `GET /workplace-pro/api/environment`；阶段二新增 1 条 `POST /workplace-pro/api/environment/test`。

### 5.3 方案三：Apple 日历发现与非 macOS 降级

1. **平台门控与降级（第一判断）**：
   - host 侧先检查 `process.platform === 'darwin'`：
     - **Windows / Linux**：直接返回 `{ status: 'unsupported-os', supportedPlatform: false }`，不探测 `ctx.get('appleCalendar')`；
     - 前端展示：整行以次级文字呈现 `当前系统不支持（仅限 macOS）`，附一行说明「Apple 日历同步依赖 macOS EventKit；Windows / Linux 仍可在项目工作台管理本地日程或同步至滴答清单」，**不显示报错样式，不渲染「测试连接」按钮**。
   - **可选联动优化（顺带提及、列为阶段二可选）**：在工作台同步弹窗 `WorkbenchSync`（`src/client/project-workbench.tsx:583-588`）中，若非 macOS 或未装插件，也可提前给出清晰禁用说明而非点完才报 400。
2. **macOS 下零副作用探测（阶段一）**：
   - 复用 `ProjectCalendarSync` 同一判据（不另写第二份）：
     - `ctx.get('appleCalendar')` 为 `undefined` → `status: 'not-installed'`；
     - 存在但 5 个方法（`listCalendars` / `queryEvents` / `getEvent` / `createEvent` / `updateEvent`）不全 → `status: 'incomplete'`；
     - 5 个方法齐全 → `status: 'ready'`；若 `typeof calendar.getStatus === 'function'`，安全调用 `calendar.getStatus()`（已核实为同步纯读取，不拉起 EventKit 辅助进程、不弹 TCC 窗口）读取 `bridge.state` 与 `defaultCalendarId`。
3. **macOS 下按需权限与清单测试（阶段二）**：
   - 用户手动点击「测试连接」→ 调用 `ProjectCalendarSync.targets()`（触发 `listCalendars()`），返回可写日历数量；若 EventKit 返回权限拒绝错误，映射为明确的 macOS「系统设置 → 隐私与安全性 → 日历」授权引导文案。
4. **改动面、风险与路由需求**：
   - **修改文件**：`src/project-calendar-sync.ts`（新增只读 `inspect()` 方法，封装平台判断、5 方法检查与可选 `getStatus()`）、`src/environment-probe.ts`、`tests/project-calendar-sync.spec.ts`（新增单测，覆盖 macOS 就绪/未装/接口不全与 `win32`/`linux` 降级）；
   - **风险与缓解**：
     - *风险*：不同版本的 `dsh-apple-calendar` 可能修改 `getStatus()` 返回结构 → 对 `getStatus()` 调用包裹 `try/catch` 并做宽容字段读取，绝不因诊断字段变化导致整个环境接口失败。
   - **是否需要新增路由**：复用阶段一 `GET` / 阶段二 `POST` 路由，不单独增路由。

---

## 6. 与现有入口的关系与契约保护

### 6.1 三处入口职责边界矩阵

| 入口 | 宿主位置 / 触发方式 | 作用域 | 负责内容 | 不负责内容 |
|---|---|---|---|---|
| **插件设置页（本次升级主体）** | 宿主「设置 → 插件 → dsh-workplace-pro → 配置」（`plugins.bundle.config` 槽位，常驻） | **全局 / 整机 / 宿主级** | ① 环境就绪概览与重新检测<br>② 宿主模型与本机 CLI Runtime 发现<br>③ 滴答清单 MCP 与 Apple 日历集成状态<br>④ 两个功能模块开关（`profile` / `multiProject`）<br>⑤ 版本、平台、数据位置与入口引导 | 不编辑单个工作区或项目的任何业务配置；不托管第三方插件/MCP 密钥 |
| **插件详情页模块开关（`ModuleSettings`）** | 嵌入上述插件设置页的「模块开关」分区 | **插件级行配置（volatile）** | 保持 `src/client/module-settings.tsx` 作为独立可复用组件，负责 `features.profile` 与 `features.multiProject` 的 `configForms` 读写与 `revision` 围栏 | 不耦合诊断请求，即使诊断 HTTP 路由 500/404，模块开关仍完全可用 |
| **「管理工作区」弹窗（`WorkspaceDialog`）** | 左栏工作区 `…` / 工作区总览 `…` →「管理工作区」 | **工作区级 / 项目级** | 三页签：「项目与目录」「规则与技能」「编排与多智能体」（含按项目配置 `/work`/`/lead` 与自定义分流规则） | 不做整机 CLI 安装探测，不放模块总开关（模块停用时保持现有提示文案，引导去插件设置页重新开启） |

> **关键约束复申**：不恢复 `settings.section`（受 `test/client-panels.test.js:305` 与 2026-10 合并架构硬约束）。

### 6.2 `tests/module-settings.spec.tsx` 契约保护方案

`tests/module-settings.spec.tsx:9-44` 直接导入并渲染 `ModuleSettings`（传入 `{ form: ModuleConfigForm }`），断言以下契约：
- 组件名与导出类型：`ModuleSettings`、`ModuleConfigForm`；
- 开关无障碍标签：`[aria-label="启用项目工作台与多目录编排"]`、`[aria-label="启用工作区规则与角色"]`；
- 写入载荷：`form.mutate([{ op: 'set', path: ['features', key], value }], state.revision)`；
- 状态回读：`aria-checked` 完全由表单快照回读更新；
- 失败态：宿主返回 `false` 时展示包含 `保存未成功` 的文案且原开关态不变。

**保护做法**：
1. **`src/client/module-settings.tsx` 保持最小侵入**：保留全部既有导出、props 签名、`aria-label` 与保存逻辑；仅在样式上允许可选 prop（如 `embedded?: boolean`）去掉重复外框或复用 macOS 分组卡片风格，**默认无新必填 props**，`tests/module-settings.spec.tsx` 无需修改即可 100% 绿灯通过。
2. **新增外层编排组件 `src/client/plugin-settings.tsx`**：导出 `PluginSettingsPage({ form, api })`，将 `<ModuleSettings form={form} />` 作为「模块开关」分区嵌入其中；`src/client/index.tsx:104-109` 改由 `guarded('插件设置', createElement(PluginSettingsPage, { form: scoped.configForms.get('workplace-pro'), ... }))` 渲染。
3. **新增专属前端测试 `tests/plugin-settings.spec.tsx`**：覆盖三类用户状态（全新未配 / 核心就绪缺可选依赖 / 全就绪）、骨架屏与重试、非 macOS 降级渲染、模块开关联动重算。

---

## 7. 分阶段实施计划

本计划拆分为 **3 个阶段**：阶段 1 与阶段 2 均可**独立发布**；阶段 3 的文档与跨平台校验建议随阶段 1 / 阶段 2 发版节奏同步收口。

### 阶段 1（MVP）：常驻环境诊断 + 插件设置页骨架升级（可独立发布）

- **目标**：实现面向公开下载者的零副作用只读体检中心，在插件设置页完整展示「就绪概览 / 运行环境（模型 + 本机 CLI 与 DSH 桥接对照）/ 连接与集成（滴答静态注册态 + Apple 日历平台与插件态）/ 模块开关 / 关于」，并确保即使关闭 `multiProject` 模块，设置页仍正常工作。
- **改动文件清单**：
  - *新增*：
    - `src/api-paths.ts`（`DIRS_API_BASE = '/codex-project/api'` 与 `PLUGIN_API_BASE = '/workplace-pro/api'` 并列声明，host 与 client 共用；Q1 = B 的落点）
    - `src/environment-probe.ts`（Host 侧只读探测：模型目录、子代理通道、三路 CLI 路径与 `--version` 探测、滴答静态检查、日历静态检查、30s 缓存与 single-flight）
    - `src/client/plugin-settings.tsx`（DSH 4.0 §7.1 设置页主容器、四分区骨架、三态同构与重试）
    - `tests/environment-probe.spec.ts`（纯单测：依赖注入模拟 PATH/fallback/超时/错误、直连与网关滴答、macOS 与 win32/linux 平台）
    - `tests/plugin-settings.spec.tsx`（jsdom 组件测试：三类用户状态、非 macOS 降级、错误态保留模块开关、重新检测动作）
    - `scripts/environment-probe.cjs`（只读真实宿主探针，使用本机 Desktop Electron 验证常驻路由与真实返回结构）
  - *修改*：
    - `src/dirs-http.ts`（`DIRS_HTTP_PATHS` 改由 `DIRS_API_BASE` 拼接，注释写明「`multiProject` 半边路由表」，保持名单与挂载点一一对应）
    - `src/project-dida-sync.ts`（导出常量与无副作用全局静态检测方法 `inspectGlobal()`）
    - `src/project-calendar-sync.ts`（新增只读 `inspect()`，含 `process.platform` 判定与安全读取 `getStatus()`）
    - `src/index.ts`（顶层常驻挂载 `GET /workplace-pro/api/environment`，复用 `connection.requestRejection ?? localhostRequestRejection` 同一门禁；该路由不随 `features.multiProject` 撤销）
    - `src/client/api.ts`（新增 `fetchEnvironment(refresh?: boolean)`，base 取自 `PLUGIN_API_BASE`，与既有 `/codex-project/api` 的两个工厂并列声明）
    - `src/client/index.tsx`（`plugins.bundle.config` 槽位切换为 `PluginSettingsPage`）
    - `src/client/styles.ts`（补充插件设置页专用样式，严格避开 `font-size: 15px`、`font-weight: 600`、`min-height: 44px`）
    - `tests/feature-gate.spec.ts`（断言改为按前缀过滤：`routes.filter(path => path.startsWith(DIRS_API_BASE))` 关闭 `multiProject` 时为 0；新增一条「关闭 `multiProject` 后常驻诊断路由仍在」的断言；不得为了绕过失败而放宽为「路由数 ≤ 1」这类模糊口径）
    - `lib/*`（实施时由 `pnpm build` 生成入库）
- **前置依赖**：§8 Q1（B）、Q2（B）、Q5（A）均已定。
- **主要风险**：
  - `tests/feature-gate.spec.ts:115` 现有断言 `expect(routes).toHaveLength(0)` 需明确区分「常驻诊断路由」与「可开关 multi-project 路由」，防止误改导致功能开关回归；
  - `styles.ts` 改动须同时通过 `tests/client-styles.spec.ts` 与浅/深色、窄宽布局检查；
  - 宿主侧不得按值 import 任何宿主类（`AGENTS.md` §1.2）。
- **门禁命令**：
  ```bash
  pnpm typecheck
  pnpm test
  /usr/local/bin/node --test "test/*.test.js"
  pnpm check:remote
  pnpm build
  git diff --check
  ```
- **验收口径**：
  - **静态检查**：`pnpm typecheck`、`pnpm check:remote`、`pnpm build`、`git diff --check` 全部退出码 0；`lib/client.js` 通过 `test/manifest.test.js` 客户端纯度检查（零 `node:*`、零白名单外 `@deepseek-ai/*`）。
  - **自动化测试**：Vitest 全量通过（含原样未改的 `tests/module-settings.spec.tsx`、新增 `environment-probe.spec.ts` / `plugin-settings.spec.tsx` 及 `client-styles.spec.ts`）；`test/` Profile 套件全量通过（含 `settings.section` 零注册断言）。
  - **真实宿主人工验收**：
    1. 重启 DSH Desktop，打开「设置 → 插件 → dsh-workplace-pro → 配置」，确认浅色/深色主题下布局符合 DSH 4.0 §7.1（13px 外置标题 + 12px 圆角白卡、无 Card in Card、长路径不顶飞右侧徽标）；
    2. 验证打开设置页**不弹出** macOS 日历 TCC 权限框，且首次加载响应时间可接受（≤3s）；
    3. 关闭「项目工作台与多目录编排」开关后点击「重新检测」，确认环境诊断仍返回 200 且正常更新；
    4. 运行只读探针 `ELECTRON_RUN_AS_NODE=1 ... scripts/environment-probe.cjs`，对照本机真实 CLI/Magpie/日历状态核验返回 JSON。

### 阶段 2：按需只读连通性测试与一键诊断复制（依赖阶段 1，可独立发布）

- **目标**：补齐「滴答清单（Magpie 网关下实测 `dida365` 可用性与清单数）」「Apple 日历（macOS 下实测权限与可写日历数）」两个手动触发的只读连通测试按钮，以及「复制脱敏诊断摘要」按钮，解决网关态“伪就绪”与公开用户提 Issue 信息不全的问题。
- **改动文件清单**：
  - *修改*：
    - `src/environment-probe.ts`（新增 `testIntegration('dida' | 'calendar')`：10s 超时、并发锁、脱敏错误截断）
    - `src/index.ts`（常驻挂载 `POST /workplace-pro/api/environment/test`）
    - `src/project-dida-sync.ts`（复用只读 `targets` 与错误映射逻辑）
    - `src/client/api.ts`（新增 `testIntegration(target)`）
    - `src/client/plugin-settings.tsx`（行内 28px outline「测试连接」按钮、局部加载态与结果回显、底部「复制诊断摘要」+ 2.5s 自动清除提示）
    - `tests/environment-probe.spec.ts`、`tests/plugin-settings.spec.tsx`（补充测试成功/失败/并发/无会话降级/脱敏路径用例）
    - `lib/*`（实施时由 `pnpm build` 生成入库）
- **前置依赖**：阶段 1 已合并；且需先用真实 Desktop 探针核实 §1.3「待核验 1」（无 `Agent` 时 `tools.execute` 能否调用 Magpie 只读工具）。
- **主要风险**：
  - 在网关模式下触发真实远程请求（滴答 API）可能受网络波动影响，必须加 10s 超时且不得阻塞其他卡片交互；
  - 诊断摘要复制必须严格脱敏（家目录替换为 `~`，严禁包含工作区路径、项目名、任何环境变量或 Header）。
- **门禁命令**：同阶段 1 全部 6 项门禁命令。
- **验收口径**：
  - **静态与自动化**：全部门禁退出码 0；单测覆盖滴答网关有/无 `dida365`、单清单/多清单解析、日历权限拒绝、剪贴板脱敏断言（断言输出不含 `HOME` 真实用户名）。
  - **真实宿主人工验收**：重启 DSH Desktop 后分别点击「测试连接」验证滴答返回真实可写清单数、Apple 日历返回真实可写日历数（确认全程只读，未新建/修改任何外部事项）；负向测试关闭 Magpie 后点测试应返回明确不可达提示而非卡死。

### 阶段 3：跨平台稳健性补强与公开面向文档收口（可随阶段 1 或阶段 2 同步发版）

- **目标**：补强 Windows/Linux 路径探测边界（Windows `PATHEXT` / `.cmd` 安全版本读取），并将公开仓 `README.md` 的安装与依赖说明与新版设置页文案对齐（纯文档改动可按仓库规则单独收口，但代码改动仍走 `feat/*` PR）。
- **改动文件清单**：
  - *修改*：`src/environment-probe.ts`（Windows `.cmd`/`.bat` 兼容处理）、`tests/environment-probe.spec.ts`（跨平台矩阵用例）、`README.md`（补充「安装后体检」「原生可用 vs 可选扩展」章节，明确标注 `dsh-runtime-bridge` 与 `dsh-apple-calendar` 当前公开状态）。
- **依赖与发版说明**：
  - **独立发布关系**：阶段 1 可直接作为 `v0.2.0-rc.3`（或 `v0.2.1`）独立发布，立即改善公开下载者首屏体验；阶段 2 随后独立发布；阶段 3 的文档部分应随阶段 1 同步更新，Windows 实机验证可独立跟进。
- **门禁命令**：同阶段 1 全部门禁命令（纯文档提交除外）。
- **验收口径**：跨平台单测全绿；如具备 Windows/Linux DSH 测试环境，实机验证「Apple 日历降级态」与 `codex.cmd` / `agy` 版本识别（若无 Windows 实机，发布说明须明确标注「Windows 路径探测仅经单元测试验证，待实机反馈」）。

---

## 8. 开放问题（需维护者决策）

| 编号 | 决策点 | 备选方案 | 推荐选项与理由 |
|---|---|---|---|
| **Q1** | 常驻诊断 HTTP 路由的路径命名 | **已定：B（维护者 2026-12-06）**——常驻插件级接口使用独立前缀 `/workplace-pro/api/*`，`/codex-project/api/*` 保持专属于 `multiProject` 半边 | **已定 B。** 判据：「一个名字只对应一个主人」。A 会让同一前缀混装两种生命周期（随开关撤销 / 常驻），`DIRS_HTTP_PATHS` 从「该前缀全部路由」退化为「部分路由」，且挂载点分散在 `src/index.ts` 与 `src/multi-project-host.ts` 两处，后来者须凭记忆判断归属；B 保持前缀与归属一一对应，`DIRS_HTTP_PATHS` 仍是诚实名单。代价：新增一个客户端 base 常量；新前缀必须显式确认同样过 `connection.requestRejection ?? localhostRequestRejection` 门禁，并加断言。<br>**更正（2026-12-06）**：本行原写「选 B 可让 `feature-gate.spec.ts` 归零语义完全不变」，实测不成立——`tests/feature-gate.spec.ts:37-49` 的 `routes` 是全量记录器，任何前缀的 `webServer.register` 都入数组；A 与 B 都必须把断言改为按前缀过滤。B 的价值在命名与归属，不在省测试改动。 |
| **Q2** | 对未公开发布的相邻插件（`dsh-runtime-bridge`、`dsh-apple-calendar`）的界面措辞 | **A.** 直接点名 `dsh-runtime-bridge` / `dsh-apple-calendar` 并附安装说明（假设即将开源或提供仓库链接）<br>**B.** 用通用能力表述（如「需要 DSH CLI 桥接插件」「需要 macOS Apple 日历扩展插件」），仅在文档中注明当前为独立可选扩展，避免公开用户四处搜索搜不到而困惑 | **已定 B（维护者 2026-12-06）。** 原推荐为 B（直到两插件正式公开后再切 A）。理由：实测两插件当前均为 `UNLICENSED` / 未公开发布，在公开插件 UI 中要求陌生用户去安装买不到/下不到的私有包会造成糟糕的新手体验。 |
| **Q3** | 滴答清单探测是否仅认 Magpie，还是同时提示非 Magpie 的直连 `dida365` MCP | **A.** 探测与同步口径严格一致（只认 Magpie 直连与网关；若发现其他名称含 `dida365` 的 MCP，仅做排障提示「当前版本仅支持通过 Magpie 接入」）<br>**B.** 同步扩展 `ProjectDidaSync` 支持任意 `mcp__*__list_projects` 形式的滴答 MCP | **推荐 A**（本轮聚焦设置页升级，不扩大同步核心改造范围）；若后续公开用户反馈普遍不装 Magpie 而直连滴答 MCP，再单开 PR 做 B。 |
| **Q4** | 阶段二「测试滴答连接」在用户尚无任何会话时的处理方式 | **A.** 若宿主不支持无 `agent` 调 `tools.execute`，诚实提示「请先在任意工作区新建或打开一个会话后再测试」<br>**B.** 在设置页里由插件自动创建一个临时隐藏会话来执行探测 | **推荐 A**。理由：绝不为了只读测试在用户侧栏或存储中私自制造会话副作用；先用探针核验宿主是否支持无 `agent` 执行，不支持则走诚实提示。 |
| **Q5** | 插件设置页分区上下顺序 | **A.** 顶部就绪概览 → 运行环境 → 连接与集成 → 模块开关 → 关于（新手体检优先）<br>**B.** 顶部就绪概览 → 模块开关 → 运行环境 → 连接与集成 → 关于（老用户常用开关置顶） | **已定 A（维护者 2026-12-06）。** 原推荐为 A。理由：模块开关属于极低频操作，而公开下载者与排障用户打开设置页的首要目标是看环境与集成是否就绪；整页紧凑排布下，模块开关仍在首屏或轻滚即达。 |
| **Q6** | 是否在「关于与引导」中提供「复制脱敏诊断摘要」按钮 | **A.** 纳入阶段二实现（一键复制 Markdown，自动把 `$HOME` 脱敏为 `~`）<br>**B.** 不做，仅让用户截图 | **推荐 A**。理由：公开仓库维护成本高，一份脱敏结构化摘要可大幅减少 GitHub Issue 来回追问环境信息的时间。 |

---

## 9. 不做清单（显式排除范围）

为遵循「够用即可」、低维护成本与安全边界原则，本轮升级**明确不做**以下事项：

1. **不做一键安装 / 自动下载 / 自动更新本机 CLI**：不同操作系统与包管理器（Homebrew / npm / pnpm / 官方安装包）差异巨大，在插件内执行安装命令存在权限、网络代理与安全审计风险；本轮只做探测与清晰指引。
2. **不做 CLI 登录态探测、账号状态检查或代理/沙箱配置托管**：检查登录态往往触发外网请求、代理超时甚至 OAuth 浏览器弹窗，违背设置页快速、只读、无副作用原则；CLI 代理、审批与沙箱配置归属桥接插件（`dsh-runtime-bridge`）自身，本插件不越界接管。
3. **不做 MCP 服务器配置托管、Magpie 启停控制或任何凭据读取**：严守安全红线，不读取、展示、复制或写入 `~/.config/magpie/library.json` 及任何 Token / Header / API Key。
4. **不将工作区级 / 项目级配置搬回插件设置页，不恢复 `settings.section`**：项目模式、附加可写目录、Profile / 立场、预设提示词、工作区技能、子代理与分流规则全部留在「管理工作区」三页签弹窗，避免入口分裂与破坏 `test/client-panels.test.js:305` 守卫。
5. **不做设置页后台定时轮询子进程**：绝不用 `setInterval` 反复执行 `codex --version` / `agy --version`，避免后台 CPU 唤醒与风扇噪音；仅采用「打开即查（命中 30s 缓存）+ 手动点击重新检测」。
6. **不在打开设置页时自动调用 `appleCalendar.listCalendars()` 或外部写接口**：防止用户仅仅点开设置页就意外触发 macOS TCC 系统日历权限弹窗，或向滴答清单 / 日历产生任何外部请求与写入副作用。
7. **不引入新的前端第三方依赖或突破 `CLIENT_EXTERNALS` 白名单**：继续只使用 React、`@deepseek-ai/dsh-client-ui-primitives`、`@deepseek-ai/dsh-client-ui-slots` 与插件自有样式，守住 `tsdown.config.ts` 纯度门与包体积控制。
