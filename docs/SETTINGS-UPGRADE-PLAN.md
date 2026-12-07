# dsh-workplace-pro 插件设置页升级计划（面向公开下载者）

> 文档状态：已确认决策，待进入阶段 1 实施（只出计划，未改代码）  
> 目标仓库：`dsh-workplace-pro`（GitHub 公开仓 `vansonffff/dsh-workplace-pro`，当前基线 `v0.2.0-rc.2`）  
> 已拍板关键决策：  
> 1. 常驻诊断路由采用独立前缀 **`/workplace-pro/api/environment`**（与 `multiProject` 的 `/codex-project/api/*` 物理隔离）；  
> 2. 面向公开用户的界面文案对未公开发布的外部插件一律采用**通用文字描述**（不硬编码私有包名）；  
> 3. 范围确定为**阶段 1（只读环境体检 + 新设置页骨架 + 顺手修复日历/滴答时区硬编码）→ 阶段 2（按需只读「测试连接」+「复制脱敏诊断摘要」）→ 阶段 3（跨平台边界与 README 公开文档收口）**；  
> 4. 前端交互、视觉尺寸、Token 与三态细则在 §3 中逐项写实，不依赖抽象引用。

---

## 1. 现状基线

本节逐项核验当前代码库及相邻插件的真实能力与缺口，严格区分**已核实**（附源码依据）与**推断 / 待核验**。

### 1.1 前置事实复核与架构关键发现

1. **三处现有设置入口真实形态（已核实）**：
   - **插件详情页模块开关**：`src/client/module-settings.tsx:17-57` 仅包含 `features.profile`（工作区规则与角色）与 `features.multiProject`（项目工作台与多目录编排）两个布尔开关，由 `src/client/index.tsx:104-109` 注册至宿主 `plugins.bundle.config` 槽位（`key: 'dsh-workplace-pro'`），经公开 `ctx.configForms.get('workplace-pro')` 读写并携带 `revision` 围栏，**常驻挂载**（即使两开关全关仍可见）。
   - **「管理工作区」弹窗**：`src/client/workspace-dialog.tsx:34-38` 实际三页签为 **「项目与目录」「规则与技能」「编排与多智能体」**（注：前置摘要所写「编排与多执行器」为旧称，2026-12-06 已更名为「编排与多智能体」，见 `logs/dsh-workplace-pro.md:673`、`tests/client-components.spec.tsx:549`）。
   - **项目编排设置**：`src/client/project-orchestration-settings.tsx:57-377` 承载按项目独立保存的当前项目选择器（多项目时）、主会话模式（`/work` / `/lead`）、派发前确认、独立会话自动回流、内置分流说明与自定义分流规则（执行方式 / 执行器 / 模型 / 思考强度四列联动下拉）。
2. **现有 HTTP 路由与 `multiProject` 开关耦合（已核实）**：
   - 全部 14 条 `/codex-project/api/*` HTTP 路由（`src/dirs-http.ts:10-13`）均在 `mountMultiProjectHost(ctx)` 内挂载（`src/multi-project-host.ts:126`）。
   - `tests/feature-gate.spec.ts:112-115` 显式断言：当 `features.multiProject` 为 `false` 时，这些路由全部撤回（`expect(routes).toHaveLength(0)`）。
   - 因此，设置页环境诊断路由**必须挂在 `src/index.ts` 顶层常驻层**，并使用独立前缀 `/workplace-pro/api/*`，与 `/codex-project/api/*` 物理隔离。
3. **相邻增强插件公开可得性（已核实）**：
   - `dsh-runtime-bridge`：`dsh-runtime-bridge/package.json:6` 为 `"license": "UNLICENSED"`，`dsh-runtime-bridge/README.md:124` 明确标注「内部插件，未对外发布」。
   - `dsh-apple-calendar`：`dsh-apple-calendar/package.json:6-7` 为 `"license": "UNLICENSED", "private": true`，且仅支持 macOS（`dsh-apple-calendar/src/host/index.js:25`）。
   - 结论：公开下载者默认环境中通常没有这两款内部插件，也没有 Magpie。界面不得将其缺失渲染为阻断错误，且文案采用通用文字描述（如「CLI 桥接插件」「macOS 日历扩展插件」），不写死私有包名。
4. **同步模块存在时区硬编码缺陷（已核实）**：
   - `src/project-calendar-sync.ts:62-64` 写死 `const timeZone = 'Asia/Shanghai'` 与 `+08:00`；
   - `src/project-dida-sync.ts:164-165` 同样写死 `const timeZone = 'Asia/Shanghai'` 与 `+08:00`。
   - 对非东八区公开用户会造成同步时间整体偏移，纳入阶段 1 顺手修复为跟随本机系统时区。

### 1.2 三类可发现项的真实能力与缺口

| 维度 | 现状真实能力（已核实） | 源码依据 | 面向公开下载者的真实缺口 |
|---|---|---|---|
| **1. CLI Runtime 与模型执行器** | ① 项目工作台与 `/lead` 编排通过 `ctx.get('sessionController').modelCatalog()` 读取宿主已注册模型分组（30s 缓存），派发前辅以 `ctx.get('llm').listModels(provider)` 校验；内置 `codex`/`agy`/`workbuddy` 别名到 `*-runtime` 映射。<br>② `profile` 半边通过 `ctx.get('llm')` 读模型目录，并通过 `ctx.get('subagents')` 探测 `spawn` 与 `codex` 子代理后端。<br>③ 客户端图标识别 `agy-runtime`、`codex-runtime`、`workbuddy-runtime`。 | `src/project-board-host.ts:141-165`、`183-197`、`444-458`、`774-813`；<br>`src/profile/model-catalog.js:84-129`；<br>`src/profile/index.js:264-296`；<br>`src/profile/subagent-dispatch.js:259-273`；<br>`src/client/runtime-icon.tsx:3-7` | ① **完全没有本机 CLI 可执行文件探测**（是否安装、路径、版本号、是否在 `PATH`）。<br>② **未区分双层状态**：本插件不直接 `spawn` CLI，而是依赖 DSH 模型/子代理注册表。本机装了 `codex` 但 DSH 未装桥接插件时，仅在派发失败时才暴露。<br>③ 设置页看不到宿主已就绪的原生模型与子代理通道，新手无法确认“纯 DSH 能不能直接用”。 |
| **2. MCP 接入（滴答清单）** | ① `ProjectDidaSync.route(agent)` 通过 `tools.executable(name, agent)` 判定两套路径：四条直连工具（`mcp__magpie__dida365__list_projects` / `create_task` / `update_task` / `get_project_with_undone_tasks`）齐全走 `direct`；否则 `mcp__magpie__call_tool` 可执行走 `gateway`；均无则报 `DIDA_UNAVAILABLE`。<br>② `detail()` 返回 `canSyncDida: this.dida.discoverable() && members.length > 0`，但 `discoverable()` 仅查 `tools.execute`/`executable` 是否为函数，未查滴答工具是否注册。<br>③ 前端 `WorkbenchSync` 仅在用户点「同步…」→ 选「滴答清单任务」后才发请求并报错。 | `src/project-dida-sync.ts:25-32`、`89-107`、`133-143`；<br>`src/project-board-host.ts:493`、`497-518`；<br>`src/client/project-workbench.tsx:535-604`；<br>`logs/dsh-workplace-pro.md:677-695` | ① **设置页无状态展示**，直到同步失败才暴露缺 Magpie/滴答。<br>② **强绑定活跃会话**：现有 `route(agent)` 需已有项目会话并 `resolveAgent`，新用户零工作区/零会话时无法体检。<br>③ **网关态“伪就绪”盲区**：`mcp__magpie__call_tool` 存在仅证明 Magpie 网关在线，不能静态证明 Magpie 内部已接入并授权 `dida365`。<br>④ 当前同步硬编码 `magpie` + `dida365` 命名空间。 |
| **3. Apple 日历集成** | ① `ProjectCalendarSync.service()` 查 `ctx.get('appleCalendar')` 是否齐全 5 个方法（`listCalendars` / `queryEvents` / `getEvent` / `createEvent` / `updateEvent`）。<br>② `WorkbenchSync` 仅按 `!item.date` 禁用按钮，未装插件或非 macOS 仍可点击后报 400。<br>③ `dsh-apple-calendar` 实际暴露同步无副作用的 `getStatus()`（返回 `platform`、`supported`、`bridge`、`defaultCalendarId`），当前未被读取。 | `src/project-calendar-sync.ts:36-50`；<br>`src/project-board-host.ts:491`、`497-498`；<br>`src/client/project-workbench.tsx:583-588`；<br>`dsh-apple-calendar/src/services/calendar-service.js:122-129` | ① **设置页无连接状态**。<br>② **无非 macOS 平台降级**：Windows/Linux 下未提示仅支持 macOS。<br>③ 若打开设置页直接调 `listCalendars()` 会拉起 EventKit 辅助进程并可能**意外弹出 macOS 日历 TCC 权限框**。 |

### 1.3 推断与待核验项

- **待核验 1（无 `Agent` 执行只读 MCP 工具）**：已核实 `@deepseek-ai/dsh-tools/lib/types/index.d.ts:690,711` 与 `scripts/dida-targets-probe.cjs:36` 支持无 `scope` 调用 `tools.get(name)` / `tools.schemas()` 读取全局工具表；但阶段 2 点击「测试连接」时，若无活跃会话，DSH `tools.execute()` 及 `dsh-mcp-client` 是否允许 `agent: undefined` 执行只读调用，**尚未在真实 Desktop 核验**（须在阶段 2 开发前用探针实测）。
- **待核验 2（Windows / Linux 实机 PATH 与 `.cmd` 执行行为）**：本机为 macOS，Windows 桌面版 Electron 进程 `PATH`/`PATHEXT` 与 `.cmd` 脚本执行特性属于基于 Node 文档的**推断**，需在阶段 3 跨平台验证时确认。
- **待核验 3（宿主 `plugins.bundle.config` 实机滚动与窄宽表现）**：需在阶段 1 真实 Desktop 浅/深色及窄窗口下目视复核。

---

## 2. 面向下载者的判断标准

设置页先回答**「我现在能不能用？」**，再回答**「哪些是可选增强、缺什么、怎么补？」**。信息权重明确：**先让纯 DSH 用户看到“核心已就绪”，再展示外部 CLI 与同步集成**，避免把未装可选扩展渲染成红字报错。

| 用户状态 | 判定条件 | 顶部就绪概览表现与文案 | 分区反馈口径 |
|---|---|---|---|
| **状态 A：全新安装 / 未就绪** | 命中任一阻断项：<br>1. `features.profile` 与 `features.multiProject` 均关闭；<br>2. 宿主可用模型总数为 `0`；<br>3. 诊断接口自身不可达。 | Neutral 提示条（见 §3.2 顶部概览状态 A 规格）：<br>主标：`需要完成基础配置后才能使用`<br>说明：精准写明原因（如「未检测到可用模型，请先在 DSH「设置 → 模型」配置至少一个模型提供方」或「全部功能模块已停用，请在下方重新开启」）。 | - 运行环境区高亮标明「未配置模型」及操作路径；<br>- 外部 CLI 与同步集成标注「可选」，不喧宾夺主；<br>- 下方「模块开关」始终可独立操作。 |
| **状态 B：核心已就绪，可选增强缺依赖**（公开下载者最常见） | 至少开启一个模块，且宿主已有 ≥1 个可用模型；但外部 CLI、滴答 MCP 或 Apple 日历有一项或多项未接入。 | 紧凑状态摘要条（见 §3.2 顶部概览状态 B 规格）：<br>主标：`核心功能已就绪 · {n} 项可选集成未启用`<br>说明：`多项目、工作区规则与原生模型编排可直接使用；以下外部工具按需配置即可。` | 逐项精准区分：<br>- **未装 CLI**：`未安装（可选）` · 不影响 DSH 原生模型编排；<br>- **已装 CLI 但未桥接**：`已安装，未桥接` · 显示版本号与路径，提示「已在本机找到命令，需在 DSH 安装并启用对应的 CLI 桥接插件后才能由工作台派发」；<br>- **无滴答工具**：`未配置（可选）` · 提示「需在 DSH 接入 Magpie MCP 并配置滴答清单，不影响项目内本地任务」；<br>- **仅见 Magpie 网关**：`待验证（Magpie 网关）` · 提示「已检测到 Magpie 网关，是否已接入滴答清单需点击测试或同步时确认」；<br>- **macOS 未装日历扩展**：`未安装（可选）` · 提示「需在 DSH 安装并启用 macOS 日历扩展插件，不影响项目内本地日程」；<br>- **Windows/Linux**：`当前系统不支持` · 提示「Apple 日历仅支持 macOS；当前系统可使用本地日程或滴答清单」。 |
| **状态 C：全能力就绪** | 两模块均开启、宿主原生模型可用、至少一路外部 CLI 已安装且已桥接、滴答工具已注册、（macOS 下）Apple 日历服务可用。 | 顶部单行紧凑 Meta 栏（不渲染厚重提示卡）：<br>`已就绪 · {p} 个模型提供方 · {c} 路外部 CLI · 集成已连接 · 检测于 HH:mm:ss` | 各行保持轻量只读状态（版本号、调用形态、服务状态），无多余引导噪声。 |

---

## 3. 设置页信息架构与前端具体实现规格

### 3.1 分区架构（共 5 块，自上而下）

```text
┌─ 顶部就绪概览（随状态 A/B/C 呈现对应紧凑形态）          [ ↻ 重新检测 ] ─┐
│                                                                          │
├─ 运行环境（外置 13px 标题）                                               │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ 行 1：DSH 宿主模型目录                      [● 可用 · 3 提供方]    │  │
│  │ ────────────────────────────────────────────────────────────────── │  │
│  │ 行 2：原生子代理通道                        [● 可用]               │  │
│  │ ────────────────────────────────────────────────────────────────── │  │
│  │ 分组子标题：可选外部 CLI 执行器（12px Secondary）                  │  │
│  │ 行 3：Codex CLI     v0.166.0                [● 已就绪]             │  │
│  │       /opt/homebrew/bin/codex · 来自 PATH · DSH 已桥接（4 模型）   │  │
│  │ ────────────────────────────────────────────────────────────────── │  │
│  │ 行 4：AGY CLI       v1.5.21                 [○ 已安装，未桥接]     │  │
│  │       ~/.local/bin/agy · 来自补充目录 · 需安装 CLI 桥接插件        │  │
│  │ ────────────────────────────────────────────────────────────────── │  │
│  │ 行 5：WorkBuddy CLI                         未安装（可选）         │  │
│  │       未检出 codebuddy 命令 · 不影响 DSH 原生模型编排              │  │
│  └────────────────────────────────────────────────────────────────────┘  │
│                                                                          │
├─ 连接与集成（外置 13px 标题）                                             │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ 行 1：滴答清单（MCP）       [○ 待验证 · Magpie 网关]  [测试连接]   │  │
│  │       已检测到 Magpie 网关；是否已接入滴答需测试或同步时确认       │  │
│  │ ────────────────────────────────────────────────────────────────── │  │
│  │ 行 2：Apple 日历            [● 已就绪]                [测试连接]   │  │
│  │       macOS 日历扩展已挂载；测试或同步时将校验系统日历权限         │  │
│  └────────────────────────────────────────────────────────────────────┘  │
│                                                                          │
├─ 模块开关（外置 13px 标题）                                               │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ <ModuleSettings form={form} embedded />                            │  │
│  │ 行 1：工作区规则与角色                                  [Switch]   │  │
│  │ ────────────────────────────────────────────────────────────────── │  │
│  │ 行 2：项目工作台与多目录编排                            [Switch]   │  │
│  └────────────────────────────────────────────────────────────────────┘  │
│                                                                          │
├─ 关于与使用引导（外置 13px 标题）                      [复制诊断摘要]    │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ 行 1：版本与运行环境   v0.2.0-rc.2 · macOS (arm64) · Asia/Shanghai │  │
│  │ ────────────────────────────────────────────────────────────────── │  │
│  │ 行 2：配置入口与数据说明                                           │  │
│  │       工作区级配置请点左栏工作区「…」→ 管理工作区；停用模块保留数据 │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
```

**为什么放这里而不是「管理工作区」弹窗**：
- 插件设置页承载**整机 + 宿主全局级**信息（未创建任何工作区前即可看到）；
- 「管理工作区」承载**单个工作区 / 项目级**配置（目录、项目模式、规则、技能、子代理与分流规则），两者按作用域严格分开，互不重复。

### 3.2 前端视觉、布局、Token 与交互具体规格（可直接照此编码）

#### A. 容器骨架与防溢出
- **挂载位置**：宿主 `plugins.bundle.config` 槽位（`key: 'dsh-workplace-pro'`），由 `guarded('插件设置', ...)` 包裹；**绝不注册 `settings.section`**。
- **页面根容器**（`.dsh-cxp-plugin-settings`）：
  - `display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; gap: 24px;`
  - 背景透明（直接继承宿主插件详情页背景，不额外铺整页灰底）；文字颜色 `var(--dsw-alias-label-primary)`。
- **分组容器**（`.dsh-cxp-ps-group`）：
  - `display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; gap: 8px;`
- **分组外置标题栏**（`.dsh-cxp-ps-group-head`）：
  - `display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 28px; padding: 0 2px; min-width: 0;`
  - 标题 `<h4>`：`margin: 0; font-size: 13px; line-height: 18px; font-weight: 500; color: var(--dsw-alias-label-secondary);`
- **分组设置卡片**（`.dsh-cxp-ps-card`）：
  - `display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; padding: 4px 16px; border-radius: 12px; border: 0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2)); background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1)); box-shadow: none;`
  - **禁止卡片套卡片**；卡内相邻行仅用 `border-top: 1px solid var(--dsw-alias-border-l2)` 分隔，首行无顶线、末行无底线。

#### B. 字号、字重与数字排版（严格避开回归测试禁区）
- 全页仅使用 **3 个字号层级**：
  1. 行主标题 / 概览主文：`font-size: 14px; line-height: 20px; font-weight: 500; color: var(--dsw-alias-label-primary);`
  2. 外置分组标题 / 辅助说明：`font-size: 13px; line-height: 18px;`（外置标题 `font-weight: 500`，说明文字 `font-weight: 400`，颜色 `var(--dsw-alias-label-secondary)`）
  3. 路径 / 版本 / 时间戳 / 徽标 / 按钮：`font-size: 12px; line-height: 18px;`（普通元数据 `font-weight: 400`，徽标与小按钮 `font-weight: 500`）
- **数字与空值**：所有版本号、提供方数、模型数、清单/日历数、时间戳均设 `font-variant-numeric: tabular-nums;`；空值统一显示 `—`，不用 `0` 或空白占位。
- **`styles.ts` 硬禁令检查（受 `tests/client-styles.spec.ts` 断言保护）**：新增 CSS **绝对禁止**出现 `font-size: 15px`、`font-weight: 600`、`min-height: 44px`、硬编码 `#e06c6c` 或 `#58bbe8`；行最小高度统一取 `min-height: 48px`。

#### C. 顶部就绪概览三态形态
- **状态 A（阻断未就绪）**：独立提示面（`.dsh-cxp-ps-banner-blocked`）：`display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 12px 16px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l2);`；左侧 16px 单色 `currentColor` 线框警示图标 + 两行文案（14/20/500 + 13/18 Secondary），右侧 28px「重新检测」按钮。不用红色底色。
- **状态 B（核心就绪，可选未全开）**：同上结构但用轻表面（`background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1)); border: 0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));`），左侧实心状态点 + 两行文案，右侧时间戳（12/18 Tertiary）+ 28px「重新检测」按钮。
- **状态 C（全能力就绪）**：不包卡片，仅顶部单行 Flex 栏（`min-height: 28px; padding: 0 2px;`）：左侧 `13px / 18px` Secondary 单行摘要（含时间戳），右侧 28px「重新检测」按钮。

#### D. 行布局、CLI 语义行、按钮与状态徽标
- **标准设置 / 状态行**（`.dsh-cxp-ps-row`）：
  - `display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; min-height: 48px; padding: 12px 0; min-width: 0;`
  - 左侧文案组：`flex: 1 1 220px; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px;`
  - 右侧控件/状态组：`display: inline-flex; align-items: center; gap: 8px; flex: none;`
- **本机 CLI 列表行（3 行：Codex / AGY / WorkBuddy）**：
  - 不使用易在窄屏撑爆横向滚动的多列 `<table>`，改用双层语义行（与标准行共享 1px 细分隔线，卡片内上下无嵌套框）：
    - **主行**（Flex 左右对齐，支持窄屏自动折行）：左为 `14×14px` 图标（直接复用 `src/client/runtime-icon.tsx` 的 `RuntimeIcon`）+ 名称（14/20/500）+ 版本号（12/18 Secondary，`tabular-nums`）；右为状态徽标。
    - **辅行**（`display: grid; gap: 2px; min-width: 0;`）：
      - 检出路径时显示路径行：`12px / 18px` Secondary，采用单行中间截断（前端工具函数保留前缀盘符/家目录缩写 `~` + 尾部最后两段路径）并挂完整绝对路径 `title` Tooltip，行尾附 `· 来自 PATH` 或 `· 来自补充目录`；
      - 说明/补齐指引行：`13px / 18px` Secondary，允许完整换行，不截断。
- **状态徽标（Pill 胶囊，严禁红/黄/绿彩色体系）**：
  - 基础几何：`display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; border-radius: 999px; font-size: 12px; line-height: 18px; font-weight: 500; white-space: nowrap;`
  - **已就绪 / 可用 / 已连接**：6×6px 实心圆点（`background: var(--dsw-alias-label-primary)`）+ 背景 `var(--dsw-alias-interactive-bg-hover)` + 文字 `var(--dsw-alias-label-primary)`。
  - **已安装，未桥接 / 待验证**：6×6px 空心圆环（`border: 1.5px solid var(--dsw-alias-label-secondary)`）+ 透明背景 + `1px solid var(--dsw-alias-border-l2)` 边框 + 文字 `var(--dsw-alias-label-secondary)`。
  - **未安装（可选）/ 未配置 / 不支持**：无胶囊边框、透明背景、纯 `12px / 18px` `var(--dsw-alias-label-secondary)` 文字，降低视觉噪声。
  - **检测失败 / 超时 / 缺权限**：12px 线框警示符号 + `1px solid var(--dsw-alias-border-l2)` 中性胶囊 + 文字 `var(--dsw-alias-label-primary)`，具体原因写在下方辅行并附同行「重试」按钮。
- **轻量操作按钮（重新检测 / 测试连接 / 复制诊断摘要 / 重试）**：
  - 统一 **28px 高度**轻量 outline 样式：`height: 28px; min-width: 72px; padding: 0 10px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; font-weight: 500; cursor: pointer;`
  - Hover：`background: var(--dsw-alias-interactive-bg-hover);`；Disabled：`opacity: .5; cursor: not-allowed;`（固定 `min-width` 防止切换「检测中…」时按钮宽度抖动）。
- **模块开关**：复用 `ModuleSettings` 内的原生 `@deepseek-ai/dsh-client-ui-primitives` `Switch`（原生 36×20px 胶囊轨道、16px 滑块、2px 内边距与原生键盘交互），绝不另写自定义开关。

#### E. 加载态、错误态、瞬时反馈与键盘无障碍
- **首屏加载态**：
  - 诊断请求未返回前，在概览区、运行环境卡、连接与集成卡内渲染**同构骨架屏**（容器 `aria-busy="true"`，骨架条 `aria-hidden="true"`，背景 `var(--dsw-alias-interactive-bg-hover)`、`border-radius: 6px`，严格匹配真实 48px 行高与 2 行文案高度，数据到达直接替换、无淡入位移动画、页面零高度跳动）。
  - **禁止整页居中 spinner**；**「模块开关」与「关于」静态文案不等待诊断接口，首屏立即可渲染与交互**。
- **刷新与测试进行中**：保留已有状态内容不清空，仅禁用对应按钮并切文案为「检测中…」/「测试中…」。
- **错误态**：诊断接口报错时，在页面顶部就地显示错误 Notice（`role="alert"`，含一句话原因 + 28px「重试」按钮），保留上次成功加载的数据；下方「模块开关」照常可切换保存。
- **空态（如 0 个宿主模型）**：带 `role="status"`，最多两行（主标题 14/20/500 + 明确操作指引 13/18 Secondary），不加插画、不套多余卡片。
- **瞬时成功反馈（阶段 2）**：「已复制 ✓」用 `role="status"` 渲染在按钮旁，**2.5 秒后自动清除**（卸载时清理定时器），不常驻占行。
- **焦点环**：所有按钮统一 `:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary)); outline-offset: 2px; }`，且卡片及行容器不使用 `overflow: hidden` 裁切焦点环。

### 3.3 明确不该上设置页的项及理由

| 排除项 | 现归属位置 | 不上插件设置页的理由 |
|---|---|---|
| 工作区项目模式、旧项目记录、附加可写目录与目录选择器 | 「管理工作区 → 项目与目录」 | 绑定到具体原生 `workspaceId`，属工作区级配置。 |
| Profile 类型、默认立场、预设提示词、注入预览、工作区技能目录 | 「管理工作区 → 规则与技能」 | 2026-10 合并已撤销 `settings.section` 并统一收口至「管理工作区」，不得回退为双入口。 |
| 主会话 `/work`/`/lead`、派发前确认、自动回流、自定义分流规则、专用子代理模板 | 「管理工作区 → 编排与多智能体」 | 按项目或工作区生效，依赖具体项目上下文。 |
| CLI 可执行路径覆盖、代理 URL、审批模式、沙箱开关 | 外部 CLI 桥接插件自身设置页 | 本插件不直接拉起 CLI，重复托管配置会导致双源冲突。 |
| Magpie 地址、MCP 服务器管理、API Key / Token | Magpie 或 DSH MCP 设置 | 严守安全红线，不读取、展示或写入凭据与 `~/.config/magpie/library.json`。 |
| 默认同步目标日历 / 滴答清单、时区下拉选择器 | 项目工作台「同步…」弹窗 / 跟随系统时区 | 不同法律/业务项目常同步到不同目标；时区直接跟随系统即可，无需额外表单负担。 |

---

## 4. 设置页字段表

下表按分区列出全部字段，可直接作为前后端契约与组件实现清单。

| 分区 | 名称 | 类型 | 数据来源（服务 / 读取方式） | 状态取值与对应文案 | 刷新时机 | 读写性 | 平台限制 | 失败态文案 |
|---|---|---|---|---|---|---|---|---|
| 顶部概览 | 整体就绪摘要 | 只读状态（阻断 Notice / 轻卡 / 单行 Meta） | 前端聚合 `GET /workplace-pro/api/environment` + `configForms` 两开关状态 | - `blocked`：`需要完成基础配置后才能使用`（附具体阻断原因）<br>- `partial`：`核心功能已就绪 · {n} 项可选集成未启用`<br>- `ready`：`已就绪 · {p} 个模型提供方 · {c} 路外部 CLI · 集成已连接` | 打开即查；点「重新检测」刷新；切换模块开关本地重算 | 只读 | 全平台 | `暂时无法读取运行环境状态，不影响下方模块开关保存。` +「重试」按钮 |
| 顶部概览 | 重新检测 | 28px outline 按钮 | 触发 `GET /workplace-pro/api/environment?refresh=1`（绕过 host 30s 缓存） | 默认：`重新检测`；进行中：`检测中…`（disabled，保持同宽） | 手动触发 | 操作 | 全平台 | 保留已有数据，顶部就地显示 `role="alert"` 提示 |
| 顶部概览 | 检测时间 | 只读 Metadata | 响应 `checkedAt` 转本地 `HH:mm:ss`（`tabular-nums`） | `检测于 22:30:15`；未加载时 `—` | 随诊断响应更新 | 只读 | 全平台 | 保留上次时间，无历史值显示 `—` |
| 运行环境 | DSH 宿主模型目录 | 只读状态行 | host 读 `ctx.get('sessionController')?.modelCatalog()`，缺失回退 `ctx.get('llm')?.listProviders()` | - 有模型：`可用 · {providerCount} 个提供方（{modelCount} 个模型）`<br>- 0 个模型：`未配置模型`（辅文：请先在 DSH「设置 → 模型」添加至少一个模型）<br>- 服务缺失：`宿主未提供模型服务` | 打开即查 + 手动刷新 | 只读 | 全平台 | `读取宿主模型目录失败：{reason}` |
| 运行环境 | 原生子代理通道 | 只读状态行 | host 读 `ctx.get('subagents')`（检查 `getProvider('spawn')` 与 `list()`） | - `spawn` 可用：`可用`（辅文列出已注册提供方名）<br>- 无 `spawn`：`未启用原生子代理后端`<br>- 服务缺失：`宿主未挂载子代理服务（不影响独立会话派发）` | 打开即查 + 手动刷新 | 只读 | 全平台 | `读取子代理服务状态失败` |
| 运行环境 | 可选外部 CLI 执行器（Codex / AGY / WorkBuddy） | 只读语义行列表（3 行） | host 并发探测 `codex` / `agy` / `codebuddy`（macOS 附加内置 App 路径）执行 `--version`，并与 `modelCatalog` 中 `codex-runtime` / `agy-runtime` / `workbuddy-runtime` 及 `subagents.list()` 交叉对照 | 每行状态：<br>- `ready`：`已就绪` · 显示 `vX.Y.Z`、路径（中间截断 + 完整 Tooltip）、`来自 PATH` / `来自补充目录`、DSH 已注册模型数<br>- `cli-only`：`已安装，未桥接` · 显示版本与路径，辅文「需在 DSH 安装并启用对应的 CLI 桥接插件后才能由工作台派发」<br>- `bridge-only`：`已桥接（自定义路径）` · 辅文「DSH 已注册该执行器，但未在默认 PATH 检出命令」<br>- `missing`：`未安装（可选）` · 辅文「未检出 `{cmd}` 命令，不影响 DSH 原生模型编排」<br>- `timeout` / `error`：`版本检测超时` / `无法执行`（仍保留已发现路径） | 打开即查（命中 host 30s 缓存）+ 手动刷新（`?refresh=1`）；**禁止后台定时轮询** | 只读 | 全平台（POSIX 查 `X_OK`；Windows 兼顾 `PATHEXT`；`WorkBuddy.app` 回退仅 macOS） | 单行独立失败不影响其余行；展示简短原因，保留路径信息 |
| 连接与集成 | 滴答清单（MCP） | 只读状态行（阶段 2 右侧增 28px「测试连接」按钮） | host 读 `ctx.get('tools')` 全局视图（`tools.get()` / `tools.schemas()`）判直连 4 工具 vs Magpie 网关 `mcp__magpie__call_tool`；阶段 2 点击测试执行只读 `list_projects` | - `direct`：`已连接（直连 · 4/4 工具）`<br>- `gateway-unverified`：`待验证（Magpie 网关）`（辅文：已检测到 Magpie 网关，是否已接入滴答清单需测试或同步时确认）<br>- `gateway-verified`（阶段 2）：`已连接（Magpie 网关 · {count} 个可写清单）`<br>- `gateway-dida-missing`（阶段 2）：`Magpie 在线，但未接入滴答清单`<br>- `missing-mcp`：`未检测到滴答工具`（辅文：已挂载其他 MCP 工具，当前仅支持经 Magpie 接入滴答清单）<br>- `none`：`未配置（可选）`（辅文：需在 DSH 接入 Magpie MCP 并配置滴答清单，不影响本地任务）<br>- `no-runtime`：`宿主未挂载工具运行时` | 静态检查：打开即查 + 手动刷新；<br>连通测试（阶段 2）：**仅手动点击触发** | 只读（阶段 2 含只读测试动作） | 全平台 | 测试失败时就地显示真实错误摘要（≤200 字，复用 `project-dida-sync.ts:122` 口径）+「重试」 |
| 连接与集成 | Apple 日历 | 只读状态行（阶段 2 macOS 下右侧增 28px「测试连接」按钮） | host 先判 `process.platform === 'darwin'`；再查 `ctx.get('appleCalendar')` 5 方法是否齐全，齐全且有 `getStatus()` 时同步读桥接状态（**打开时不调 `listCalendars()`**）；阶段 2 点测试调 `targets()` | - `unsupported-os`：`当前系统不支持`（辅文：Apple 日历仅支持 macOS；当前系统可使用项目内日程或滴答清单）<br>- `not-installed`：`未安装（可选）`（辅文：需在 DSH 安装并启用 macOS 日历扩展插件，不影响本地日程）<br>- `incomplete`：`日历扩展接口不完整`<br>- `ready`：`已就绪`（辅文：macOS 日历扩展已挂载；测试或同步时将校验系统日历权限）<br>- `verified`（阶段 2）：`已连接 · {count} 个可写日历`<br>- `permission-denied`（阶段 2）：`缺少系统日历权限`（辅文：请在 macOS「系统设置 → 隐私与安全性 → 日历」授权后重试） | 静态检查：打开即查 + 手动刷新；<br>权限与列表测试（阶段 2）：**仅手动点击触发** | 只读（阶段 2 含只读测试动作） | 仅 macOS 可用；Windows/Linux 中性降级且不渲染测试按钮 | 测试失败时就地展示桥接或权限错误原因 +「重试」 |
| 模块开关 | 工作区规则与角色 | 原生 `Switch` | `ctx.configForms.get('workplace-pro')` 读写 `['features', 'profile']`（volatile + `revision`） | 保持现有 `ModuleSettings` 全部状态、文案与 `aria-label="启用工作区规则与角色"` | `useSyncExternalStore` 实时订阅 | 可写 | 全平台 | `保存未成功，请核对当前状态后重试。`（保持原开关态） |
| 模块开关 | 项目工作台与多目录编排 | 原生 `Switch` | `ctx.configForms.get('workplace-pro')` 读写 `['features', 'multiProject']`（volatile + `revision`） | 保持现有 `ModuleSettings` 全部状态、文案与 `aria-label="启用项目工作台与多目录编排"`，切换派发 `dsh-workplace-pro:features` | `useSyncExternalStore` 实时订阅 | 可写 | 全平台 | 同上 |
| 关于与引导 | 版本、平台与系统时区 | 只读信息行 | host 返回 `package.json` 版本、`process.platform` / `arch` / Node 版本、以及系统默认时区（`Intl.DateTimeFormat().resolvedOptions().timeZone`） | 如：`v0.2.0-rc.2 · macOS (arm64) · Node 22.x · 时区 Asia/Shanghai`（`tabular-nums`） | 打开即查 | 只读 | 全平台 | 诊断不可达时回退显示客户端内联版本号与浏览器时区 |
| 关于与引导 | 配置入口与本地数据说明 | 只读说明行 | 静态引导文案 + host 返回的脱敏数据位置说明（家目录缩写为 `~`，如 `~/.dsh-codex-project/dirs.db`） | 说明「工作区项目模式、附加目录、规则与编排请在左栏工作区「…」→「管理工作区」配置；停用模块不会删除已保存数据。」 | 打开即查 | 只读 | 全平台 | 始终展示静态基础引导文案 |
| 关于与引导（阶段 2） | 复制诊断摘要 | 28px outline 按钮（外置标题栏右上角） | 客户端将当前只读诊断结果序列化为脱敏 Markdown（家目录替换为 `~`，不含工作区名、项目路径、凭据） | 默认：`复制诊断摘要`；成功：`已复制 ✓`（2.5 秒后自动恢复） | 手动触发 | 操作 | 全平台 | 剪贴板不可用时提示 `无法访问剪贴板，请手动复制` |

---

## 5. 三类探测与时区修复的技术方案与代价

### 5.0 常驻 Host HTTP 路由（`/workplace-pro/api/*`）

- **挂载位置**：直接在 `src/index.ts` 主 `apply()` 顶层挂载（独立于 `mountProfileHost` 与 `mountMultiProjectHost`），通过 `ctx.inject(['connection'], ...)` 注册精确路由，并复用 `connection.requestRejection(request) ?? localhostRequestRejection(request)` 安全门禁（与 `src/dirs-http.ts:41-48` 完全同级）。
- **路由清单**：
  - 阶段 1：`GET /workplace-pro/api/environment`（支持 `?refresh=1` 跳过 30s 缓存）；
  - 阶段 2：`POST /workplace-pro/api/environment/test`（请求体 `{ target: 'dida' | 'calendar' }`，明确用 `POST` 表达非纯静态读操作、防止浏览器/代理预取误触发）。
- **与既有路由关系**：现有 `/codex-project/api/*` 14 条路由继续 100% 由 `features.multiProject` 控制挂卸，互不干扰。

**响应数据结构草案（TypeScript）**：

```ts
export interface EnvironmentSnapshot {
  checkedAt: string
  pluginVersion: string
  platform: {
    os: NodeJS.Platform
    arch: string
    nodeVersion: string
    timeZone: string
    dataFileDisplay: string // 已将 $HOME 替换为 ~
  }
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

### 5.1 方案一：CLI Runtime 双层发现

1. **本机可执行文件层（仅 Host 侧，纯 Node 内置模块）**：
   - 探测目标与命令映射：`codex` → `['codex']`；`agy` → `['agy']`；`workbuddy` → `['codebuddy']`（macOS 追加回退路径 `/Applications/WorkBuddy.app/Contents/Resources/app.asar.unpacked/cli/bin/codebuddy`）。
   - 目录扫描顺序：先扫描 `process.env.PATH` 拆出的绝对目录（标记 `pathSource: 'PATH'`），未命中再扫桌面 GUI 常见缺失补充目录（标记 `pathSource: 'fallback'`：macOS `/opt/homebrew/bin`、`/usr/local/bin`、`~/.local/bin`；Linux `/usr/local/bin`、`~/.local/bin`；Windows `%APPDATA%\npm`、`%LOCALAPPDATA%\Programs`，并结合 `PATHEXT` 匹配 `.exe`/`.cmd`/`.bat`）。
   - 版本探测：命中文件后调用 `execFile(executablePath, ['--version'], { timeout: 2500, maxBuffer: 64 * 1024, windowsHide: true, shell: false })`（**严禁 `shell: true`**），取 `stdout`（为空回退 `stderr`）首行非空文本，清洗控制字符并截断 ≤80 字；超时则标 `localStatus: 'timeout'` 但保留 `executablePath`。
   - 并发与防雪崩：三路经 `Promise.allSettled` 并行执行（单路超时 2.5s），带 30 秒 TTL 内存缓存 + single-flight 并发去重；`?refresh=1` 绕过缓存。
2. **DSH 宿主桥接层**：
   - 读取 `ctx.get('sessionController')?.modelCatalog()`（缺失回退 `ctx.get('llm')?.listProviders()` + `listModels()`）与 `ctx.get('subagents')?.list?.()`，对照 `codex-runtime` / `agy-runtime` / `workbuddy-runtime` 及对应子代理提供方，计算 `bridgeStatus` 与 `bridgeModelCount`。
3. **改动面、风险与路由**：
   - *改动文件*：新增 `src/environment-probe.ts`、`tests/environment-probe.spec.ts`；修改 `src/index.ts`、`src/client/api.ts`、`src/client/plugin-settings.tsx`（新增）、`src/client/index.tsx`、`src/client/styles.ts`。
   - *风险与缓解*：部分包装脚本型 CLI 首次启动较慢可能超时 → 保留路径并提示「版本检测超时」，不误判为未安装；Windows `.cmd` 在 `shell: false` 下可能报 `EINVAL` → 阶段 3 针对 `.cmd`/`.bat` 使用 `cmd.exe /d /s /c` 仅传入已校验真实绝对路径与固定常量 `--version` 并配单测。
   - *是否新增路由*：是（`GET /workplace-pro/api/environment`）。

### 5.2 方案二：MCP 接入发现（滴答清单直连 + 网关）

1. **阶段 1（零副作用静态全局检测，不依赖活跃 `Agent`）**：
   - 读取 `ctx.get('tools')`（保持 `src/index.ts` 不静态 `inject: ['tools']`，守住 `tests/plugin-shape.spec.ts:11-18`）。
   - 优先通过 `tools.get(name)`（不传 `scope` 即全局视图）判定，容错降级到 `tools.schemas()` 按名称查找；判据常量统一从 `src/project-dida-sync.ts` 导出复用（四条直连名 + 网关 `mcp__magpie__call_tool` + `mcp__magpie__find_tools`）：
     - 四条直连工具全在 → `direct`；
     - 否则 `mcp__magpie__call_tool` 在 → `gateway-unverified`（诚实说明需测试或同步时确认 `dida365`）；
     - 否则统计 `mcp__` 前缀工具数，`> 0` 记 `missing-mcp`，`= 0` 记 `none`。
2. **阶段 2（手动点击「测试连接」触发只读验证）**：
   - 经 `POST /workplace-pro/api/environment/test` (`{ target: 'dida' }`) 触发，设 10s 超时与进程内防重入锁；
   - 直连/网关均执行只读 `list_projects` 并复用 `ProjectDidaSync` 的 `readValues()`（兼容拼接 JSON 与单清单响应）及可写过滤逻辑，返回可写清单数；失败时保留工具错误前 200 字。
   - 若阶段 2 探针证实宿主不允许无 `agent` 调 `tools.execute`，优先复用任意已加载工作区的现有会话（经 `resolveAgent`），完全无会话时诚实提示「请先在任意工作区打开一个会话后再测试」，绝不伪造假 `Agent` 或私自创建会话。
3. **改动面、风险与路由**：
   - *改动文件*：`src/project-dida-sync.ts`（导出常量与静态 `inspectGlobal()`）、`src/environment-probe.ts`、`src/index.ts`、`tests/project-dida-sync.spec.ts`。
   - *风险与缓解*：单会话若被 `tools.restrict()` 屏蔽，全局表仍显示可用 → 辅文注明「以全局工具表为准，受限子会话可能不可用」；网关远程查询慢 → 独立 10s 超时且仅阻塞本行测试按钮。
   - *是否新增路由*：阶段 1 复用 `GET` 路由；阶段 2 新增 `POST /workplace-pro/api/environment/test`。

### 5.3 方案三：Apple 日历发现与非 macOS 降级

1. **平台首判**：
   - `process.platform !== 'darwin'` → 直接返回 `{ status: 'unsupported-os', supportedPlatform: false }`，不查服务，前端中性降级且不渲染测试按钮。
2. **macOS 阶段 1（零副作用）**：
   - 复用 `ProjectCalendarSync` 同一判据新增 `inspect()`：检查 `ctx.get('appleCalendar')` 是否存在及 5 方法是否齐全；齐全且存在 `getStatus()` 时用 `try/catch` 安全同步读取 `bridge.state` 与 `defaultCalendarId`，**严禁调用 `listCalendars()`**，彻底杜绝打开设置页弹出 macOS TCC 权限框。
3. **macOS 阶段 2（按需测试）**：
   - 用户点击「测试连接」时调用 `ProjectCalendarSync.targets()` 返回可写日历数；若抛权限拒绝类错误，映射为明确的 macOS 系统设置授权路径指引。
4. **改动面、风险与路由**：
   - *改动文件*：`src/project-calendar-sync.ts`（新增 `inspect()`）、`src/environment-probe.ts`、`tests/project-calendar-sync.spec.ts`（新增）。
   - *是否新增路由*：复用上述 `GET` / `POST` 路由。

### 5.4 顺手修复：同步时区去硬编码（纳入阶段 1）

- 新增小型公共工具函数（如 `src/local-time.ts`）：
  - `resolveSystemTimeZone()`：读取 `Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'`；
  - `formatLocalDateTime(date, time)`：按给定日期与时间计算该日期在本地时区的真实 UTC 偏移（支持夏令时，形如 `+08:00` / `-05:00` / `+00:00`），替代写死的 `+08:00` 与 `'Asia/Shanghai'`。
- 替换位置：`src/project-calendar-sync.ts:62-64`、`src/project-dida-sync.ts:164-165`；同时在诊断响应 `platform.timeZone` 透出当前生效时区供「关于与使用引导」只读展示。
- 补齐对应单测（固定时区与非东八区格式化断言），确保现有 `tests/project-board.spec.ts` 与 `tests/project-dida-sync.spec.ts` 全部兼容。

---

## 6. 与现有入口的关系与契约保护

### 6.1 三处入口边界

| 入口 | 位置 | 作用域 | 职责 |
|---|---|---|---|
| **插件设置页（本次升级）** | 设置 → 插件 → dsh-workplace-pro → 配置（`plugins.bundle.config`，常驻） | 全局 / 整机 / 宿主 | 环境体检（模型/CLI/MCP/日历）、模块开关、版本/平台/时区与使用引导 |
| **模块开关组件（`ModuleSettings`）** | 嵌入上述设置页「模块开关」分区 | 插件行配置（volatile） | 独立保留 `configForms` 读写与 `revision` 围栏；即使诊断接口异常，开关仍可独立读写 |
| **「管理工作区」弹窗（`WorkspaceDialog`）** | 左栏工作区 `…` / 总览 `…` | 工作区 / 项目 | 项目与目录 / 规则与技能 / 编排与多智能体三页签；模块停用时维持现有提示引导回插件设置页 |

### 6.2 `tests/module-settings.spec.tsx` 契约保护方案

- `src/client/module-settings.tsx` 保留全部既有导出名（`ModuleSettings`、`ModuleConfigForm`）、props 签名、`aria-label="模块设置"`、两个开关的 `aria-label`（`启用工作区规则与角色` / `启用项目工作台与多目录编排`）、`form.mutate` 载荷结构与失败提示 `保存未成功`。
- 仅增加**可选** prop `embedded?: boolean`：默认 `false` 时渲染原样独立卡片（`tests/module-settings.spec.tsx` 零改动 100% 通过）；在 `PluginSettingsPage` 内传 `embedded={true}` 时去掉重复 `<h4>模块设置</h4>` 外标题（由统一外置分组标题承载），共享 12px 设置卡片样式与行间 1px 细分隔线。
- `src/client/index.tsx:104-109` 改由 `PluginSettingsPage` 渲染整个配置槽，内部包含 `<ModuleSettings form={form} embedded />`。

---

## 7. 分阶段实施计划

### 阶段 1（MVP，可独立发布）：常驻体检接口 + 新设置页骨架 + 系统时区修复

- **目标**：落地面向公开下载者的零副作用只读体检中心、新版插件设置页（含全部 §3.2 视觉/三态细节）以及系统时区去硬编码；关闭 `multiProject` 时设置页诊断与模块开关均保持完全可用。
- **改动文件清单**：
  - *新增*：
    - `src/local-time.ts`（系统时区与本地偏移格式化工具）
    - `src/environment-probe.ts`（Host 侧常驻诊断：模型目录、子代理通道、三路 CLI 探测、滴答静态检查、日历静态检查、30s 缓存与 single-flight）
    - `src/client/plugin-settings.tsx`（新版插件设置页主容器、五块骨架、三态同构与重试）
    - `tests/environment-probe.spec.ts`（纯单测：依赖注入覆盖 PATH/fallback/超时/错误、直连与网关滴答、macOS 与 win32/linux）
    - `tests/project-calendar-sync.spec.ts`（日历静态探测、平台降级与本地时区格式化单测）
    - `tests/plugin-settings.spec.tsx`（jsdom 测试：状态 A/B/C、骨架屏与错误重试、非 macOS 降级、模块开关独立可用）
    - `scripts/environment-probe.cjs`（只读真实宿主探针脚本，验证 `/workplace-pro/api/environment`）
  - *修改*：
    - `src/project-dida-sync.ts`（导出工具常量、新增 `inspectGlobal()`、改用 `src/local-time.ts`）
    - `src/project-calendar-sync.ts`（新增 `inspect()`、改用 `src/local-time.ts`）
    - `src/index.ts`（顶层常驻挂载 `GET /workplace-pro/api/environment`）
    - `src/client/api.ts`（新增 `fetchEnvironment(refresh?: boolean)`）
    - `src/client/module-settings.tsx`（仅新增可选 `embedded?: boolean`，既有契约零破坏）
    - `src/client/index.tsx`（`plugins.bundle.config` 切至 `PluginSettingsPage`）
    - `src/client/styles.ts`（补充 `.dsh-cxp-plugin-settings` / `.dsh-cxp-ps-*` 样式，严格避开 `15px`、`font-weight: 600`、`min-height: 44px`）
    - `tests/feature-gate.spec.ts`（明确断言：关闭 `multiProject` 时撤回全部 `/codex-project/api/*` 路由，保留常驻 `/workplace-pro/api/environment`）
    - `lib/*`（构建产物入库）
- **风险**：
  - `styles.ts` 改动触碰 `tests/client-styles.spec.ts` 断言 → 门禁自动化把关；
  - host 侧不得按值 import 宿主类（`AGENTS.md` §1.2）→ 仅 `import type` 与 `ctx.get(...)`。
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
  - **静态检查**：以上 6 项命令退出码全 0；`test/manifest.test.js` 校验 `lib/client.js` 零 `node:*`、零白名单外 `@deepseek-ai/*`。
  - **自动化测试**：Vitest 全量通过（`tests/module-settings.spec.tsx` 零改动通过，新增单测与组件测试全绿）；Profile 套件全量通过（`settings.section` 零注册断言通过）。
  - **真实宿主人工验收**：
    1. 重启 DSH Desktop，打开「设置 → 插件 → dsh-workplace-pro → 配置」，浅色/深色主题及窄窗口下核对 13px 外置标题、12px 卡片、1px 行分隔线、长路径中间截断与完整 Tooltip、不横向溢出；
    2. 确认打开设置页**不触发** macOS 日历 TCC 权限弹窗，首次渲染 ≤3s；
    3. 关闭「项目工作台与多目录编排」后点「重新检测」，确认 `/workplace-pro/api/environment` 仍返回 200 且正常刷新；
    4. 运行只读探针 `ELECTRON_RUN_AS_NODE=1 ... scripts/environment-probe.cjs`，核对输出 JSON 与本机真实状态一致。

### 阶段 2（依赖阶段 1，可独立发布）：按需「测试连接」与「复制脱敏诊断摘要」

- **目标**：补齐滴答清单（实测 Magpie 内部 `dida365` 与可写清单数）和 Apple 日历（macOS 实测 TCC 权限与可写日历数）两个手动只读测试按钮，以及一键「复制诊断摘要」（脱敏）。
- **改动文件清单**：
  - *修改*：`src/environment-probe.ts`、`src/index.ts`（挂载 `POST /workplace-pro/api/environment/test`）、`src/project-dida-sync.ts`、`src/client/api.ts`、`src/client/plugin-settings.tsx`、`tests/environment-probe.spec.ts`、`tests/plugin-settings.spec.tsx`、`lib/*`。
- **前置核验**：先用真实 Desktop 探针确认无 `Agent` 调用 `tools.execute()` 的行为（§1.3 待核验 1）。
- **风险**：滴答远程请求超时或 Magpie 断线 → 独立 10s 超时 + 并发锁 + 失败错误截断 ≤200 字；剪贴板脱敏遗漏 → 自动化测试显式断言输出不含真实 `$HOME` 用户名与工作区路径。
- **门禁与验收**：同阶段 1 六项门禁全 0；真实 Desktop 点击两次「测试连接」验证返回真实只读数量（未创建/修改任何外部事项），并做关闭 Magpie 的负向验证。

### 阶段 3（可随阶段 1 / 2 发版节奏同步收口）：跨平台补强与公开文档对齐

- **目标**：补齐 Windows `.cmd`/`.bat` 版本探测兼容与跨平台单测矩阵；更新公开仓 `README.md`（将产品定位收口为通用多项目与多智能体工作台 + 内置法律模板，补充「纯 DSH 可用 vs 可选扩展」与设置页体检说明）。
- **发版关系**：阶段 1 + README 文档更新可直接作为 `v0.2.0-rc.3`（或 `v0.2.1`）独立发布；阶段 2 随后独立发布；Windows 实机验证可独立跟进并在 Release Note 中如实标注验证覆盖面。

---

## 8. 决策记录与剩余待定项

### 已确认决策（不再反复讨论）
- **D1（常驻路由前缀）**：采用独立前缀 `/workplace-pro/api/environment`（阶段 2 加 `POST /workplace-pro/api/environment/test`），与 `/codex-project/api/*` 物理隔离。
- **D2（外部插件文案）**：面向公开下载者的 UI 统一采用通用文字描述（「CLI 桥接插件」「macOS 日历扩展插件」），不写死未公开发布的私有包名。
- **D3（范围与时区）**：按阶段 1（只读体检 + 设置页骨架 + 系统时区去硬编码）→ 阶段 2（按需测试 + 脱敏诊断复制）→ 阶段 3（跨平台补强 + README 收口）分步推进。
- **D4（前端实现口径）**：视觉尺寸、Token、徽标与三态全部按 §3.2 显式规格落地。

### 剩余轻量化待定项（实施前或阶段 2 确认即可）

| 编号 | 待定项 | 选项 | 推荐 |
|---|---|---|---|
| **Q1** | 阶段 2 滴答清单若用户未用 Magpie、直接挂载了其他命名（如 `mcp__dida365__*`）的滴答 MCP，是否仅提示还是扩展适配 | A. 仅在状态辅文提示「当前仅支持经 Magpie 接入」<br>B. 同步改造 `ProjectDidaSync` 支持任意服务器名 | **推荐 A**（本轮聚焦设置页，待公开用户有实际诉求再单开 PR 做 B）。 |
| **Q2** | 阶段 2 是否顺手把工作台同步弹窗 `WorkbenchSync`（`src/client/project-workbench.tsx:583-588`）在非 macOS 下的 Apple 日历按钮改为禁用并显示「仅支持 macOS」 | A. 顺手一起改，让工作台与设置页口径一致<br>B. 留到后续单独修 | **推荐 A**（改动量仅 ~10 行，体验连贯）。 |

---

## 9. 不做清单（显式排除范围）

1. **不做一键安装 / 自动下载 / 自动升级本机 CLI**：跨平台包管理器差异大且存在权限与安全审计风险，本轮只做探测与指引。
2. **不做 CLI 登录态检测、账号探针或代理/沙箱托管**：登录探针易触发外网请求、代理超时或 OAuth 弹窗；代理/沙箱配置归属外部桥接插件。
3. **不做 MCP 服务器配置托管、Magpie 启停或任何凭据读取**：严守安全红线，不碰 `~/.config/magpie/library.json` 与任何 Token / Header。
4. **不打破双半边边界、不将工作区/项目配置搬回设置页、不恢复 `settings.section`**：工作区级配置继续统一留在「管理工作区」三页签弹窗。
5. **不做设置页后台定时轮询子进程**：禁止 `setInterval` 反复执行 CLI `--version`，仅支持打开即查（命中 30s 缓存）与手动「重新检测」。
6. **不在打开设置页时自动调用 `appleCalendar.listCalendars()` 或任何外部写接口**：杜绝意外触发 macOS TCC 权限弹窗或外部写入副作用。
7. **不新增前端第三方依赖或突破 `CLIENT_EXTERNALS` 白名单**：继续仅使用 React、`@deepseek-ai/dsh-client-ui-primitives`、`@deepseek-ai/dsh-client-ui-slots` 与插件自有样式。
8. **暂不做 0.3.0 级大重构项**（自定义 Profile 模板系统、全局角色库、全局并发/派发硬限流、多第三方日历适配层）：留待后续独立版本评估立项，不与本轮设置页升级混做。

---

## 10. 阶段 2 深化规划（2026-12-07 确认：多通道解耦 + 渐进式安装引导）

> 本章在阶段 1（3-Tab 设置页与常驻体检接口）落地后追加，正式覆盖并细化原 §7「阶段 2」及 §8 中 Q1、D2 的演进方向。

### 10.1 新增已确认决策

- **D5（滴答清单多通道 + Magpie 网关开关）**：
  - 废止原 Q1 的「仅提示」方案，改为改造 `ProjectDidaSync` 支持**直连任意滴答 MCP（优先）+ Magpie 网关（可开关）**双通道；
  - 新增 volatile 插件配置项 `features.magpieGateway`（默认 `true`），在设置页提供「启用 Magpie MCP 网关通道」开关（默认开启检测）；关闭后不再探测或走 `mcp__magpie__call_tool`，仅匹配直连滴答 MCP（任意 `<server>` 下具备 `list_projects`、`create_task`、`update_task`、`get_project_with_undone_tasks` 四个工具）。
- **D6（外部日历解耦私有插件）**：
  - 将日历同步抽象为多后端接口（`inspect / targets / sync`），按能力分层：**后端 A** 保留 `ctx.get('appleCalendar')`（DSH 日历扩展插件，已装优先）；**后端 B** 增加标准日历 MCP 探测框架；**后端 C** 增加零依赖 `.ics` 导出（全平台开箱即用兜底）。
- **D7（CLI 桥接安装指引链接）**：
  - 更新原 D2 中关于 CLI 桥接的口径：面向「已安装 CLI 但未桥接」场景，给出 `dsh-runtime-bridge` 的安装指引链接；链接统一收口在单一前端常量（`GUIDE_LINKS.runtimeBridge`），待 `dsh-runtime-bridge` 公开建仓后填入真实 URL，留空时优雅降级为纯文字步骤，不硬编码猜测链接或死链。
- **D8（设置页三标签形态）**：
  - 阶段 1 已按方案 A 收口为顶部页头（`插件设置` 20/28/500 + 副标题）+ 透明底 3 横向 Tab（`通用 / 运行环境 / 关于`），「本地数据 / 数据库位置」不展示；阶段 2 的引导与测试能力统一落在「运行环境」Tab 内。

### 10.2 阶段 2A：多通道同步解耦（后端）

1. **滴答清单多通道（`src/project-dida-sync.ts`、`src/index.ts`、`src/environment-probe.ts`）**：
   - `Schema` 新增 volatile 叶子 `features.magpieGateway`（默认 `true`）；
   - `ProjectDidaSync` 新增任意直连 MCP 服务器发现：扫描 `tools.schemas()` 中所有 `mcp__<server>__<tool>`，按 `<server>` 聚合，命中全部 4 个核心工具即返回 `{ route: 'direct', server }`（同时兼容旧式 `mcp__magpie__dida365__*`）；
   - 当 `magpieGatewayEnabled === true` 且未命中直连时，检测 `mcp__magpie__call_tool` 并返回 `{ route: 'gateway', server: 'magpie' }`；开关关闭时跳过网关探测与转发；
   - `DidaInspection` 补充 `server?: string`、`gatewayEnabled: boolean` 字段，供设置页展示当前命中通道。
2. **日历多后端与 `.ics` 兜底（`src/project-calendar-sync.ts`、`src/project-ics.ts`）**：
   - 抽象 `CalendarBackend`，保留 `appleCalendar` 后端并新增标准日历 MCP 静态探测占位与通用 `.ics` 生成工具（纯 RFC 5545 文本拼装，零新增第三方依赖，使用 `src/local-time.ts` 时区）；
   - `CalendarInspection` 补充 `activeBackend: 'apple-calendar-plugin' | 'mcp' | 'ics-only'`，非 macOS 或未装插件时明确告知支持 `.ics` 导出与可选日历 MCP。
3. **验证与守卫**：
   - 单测覆盖：直连 `mcp__dida365__*`、自定义 server 名 `mcp__my_ticktick__*`、Magpie 网关开启 vs 关闭、`.ics` 单条与批量导出（含时区与转义）；
   - 本机真机 Magpie 网关与 Apple 日历回归零破坏。

### 10.3 阶段 2B：设置页渐进式安装引导与按需测试（前后端）

1. **后端按需连通测试（`POST /workplace-pro/api/environment/test`）**：
   - 入参 `{ target: 'dida' | 'calendar' }`，同过 `connection.requestRejection ?? localhostRequestRejection` 鉴权门禁；
   - 独立 10s 超时 + 进程内防重入锁；仅调用只读 `list_projects` / `listCalendars`，返回可写目标数；失败保留清洗后错误前 200 字；
   - 前置先用 Desktop Electron 探针确认无 `Agent` 调用 `tools.execute()` 的行为，不支持时优先复用已有工作区活跃会话，无会话时明确提示先打开任一工作区会话。
2. **前端渐进式引导 UI 规格（`src/client/plugin-settings.tsx`、`src/client/styles.ts`）**：
   - **Magpie 网关开关**：放在「运行环境 → 日程与任务集成」卡片内（或「滴答清单（MCP）」行下方独立紧凑子行），复用宿主 `Switch`，走 `configForms` volatile 写入 `['features', 'magpieGateway']`，变更后触发一次环境刷新。
   - **渐进式折叠指引 `<details className="dsh-cxp-ps-guide">`**（仅未就绪 / 未桥接 / 异常行渲染，已就绪行默认隐藏）：
     - `<summary>`：`12px / 18px / 500`，颜色 `var(--dsw-alias-label-secondary)`，hover 切 `var(--dsw-alias-label-primary)`，距上方辅行 `6px`，无边框无卡片；
     - 展开体：左侧 `2px solid var(--dsw-alias-border-l2)`，`padding-left: 12px`，`margin-top: 8px`，`display: grid; gap: 8px`；
     - 内容：2–3 条编号步骤（`13px / 18px Secondary`）+ 只读提示词 `<pre>`（等宽 `12px / 18px`，背景 `var(--dsw-alias-bg-layer-2)`，`border-radius: 8px`，`padding: 8px 10px`）+ `height: 28px; border-radius: 8px`「复制给 AI 配置」按钮（反馈 `已复制`，2.5s 自动清除）+ 官方/仓库外链（`↗`，`target="_blank" rel="noopener noreferrer"`，其中 `dsh-runtime-bridge` 走 `GUIDE_LINKS.runtimeBridge` 常量）。
   - **按需「测试连接」按钮**：滴答清单与外部日历已检测到通道时，在右侧状态徽标旁渲染 `height: 28px; border-radius: 8px` 的「测试连接」次按钮，点击后仅本行进入 `测试中…`，不阻塞模块开关与其他行。
   - **脱敏诊断复制**：在「关于」Tab 分组标题右侧提供 `height: 28px; border-radius: 8px`「复制诊断摘要」按钮，输出脱敏文本（强制断言不含真实 `$HOME` 与本机用户名）。
3. **测试守卫**：
   - `tests/plugin-settings.spec.tsx`：验证已就绪行无展开引导；未就绪/未桥接行有 `<details>` 与复制反馈；切换「启用 Magpie MCP 网关通道」调用 `form.mutate` 写入 `['features', 'magpieGateway']`；点击「测试连接」发 `POST /workplace-pro/api/environment/test` 并展示只读结果或失败重试；脱敏摘要不含 `$HOME`；
   - `tests/client-styles.spec.ts`：守卫 `.dsh-cxp-ps-guide` 不引入 `15px`、`font-weight: 600` 或 Card 嵌套。

### 10.4 阶段 2C：跨平台补强与公开文档对齐

- 补齐 Windows `.cmd`/`.bat` CLI 版本探测兼容与跨平台单测；
- 更新 `README.md` 与 `CHANGELOG.md`，清晰区分「纯 DSH 零依赖可用能力」与「CLI / 滴答 MCP / Magpie 网关 / 外部日历可选接入」。
