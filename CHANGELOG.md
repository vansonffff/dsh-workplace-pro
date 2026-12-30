# 更新日志

## 0.3.1-rc.1（2026-12-30）

RC / 试用，非稳定版。基于 `0.3.1-dev.1`（`eb41d00`）发布快照，适配 DSH Desktop `0.4.x`（含 `0.4.0-rc.2`），将 `engines.dsh` 与 `@deepseek-ai/dsh-*` 可选 peer 放宽为 `^0.4.0-rc.1`，开发依赖对齐 `0.4.0-rc.2`，并包含与 CaseBench 前端融合及交互收敛。

## 0.3.0-rc.6（2026-12-18）

RC / 试用，非稳定版。基于 `0.3.0-dev.1`（`3a84c62`）发布快照（分支 `release/v0.3.0-rc.6`，提交 `169c966`），包含 `steer` 默认插队、会话面板「新建与接续」与行内轻量 `5h · 周` CLI 额度、子会话长回执无损落盘与完整保真、`/lead <cli>` 命令重构及 CI 稳定性修复。

## 0.3.0-dev.1（开发版，2026-12-17 增补）

- **默认插队（steer）**：`handoffSession` / `resume-task` / `sendToTask` / `launch` 四处主动 `controller.prompt` 传入 `mode: 'steer'`；异步 `wakeProjectAgent` / `flushCallbacks` 仍在目标会话运行时不打断。
- **会话面板「新建与接续」分栏（方案 2A）**：`conversation.session.panel.section`（`order: 20`）默认「接续当前会话」、可切「空白对话」；内置模型与 AGY / Codex / WorkBuddy CLI 快捷行（复用宿主原生行），可原地展开模型子项；底部「高级接续选项…」（共享 `HandoffModal`，Portal，`z-index: 2147483000`）与「双列对照」。`new-session` 可带 `route` 新建即切模。
- **子会话回传完整保真**：取消 1600 字硬截断；同轮多次 `assistant/message` 累积去重；≤4000 字全文直传，超长回复无损落盘 `Agents/过程稿/callbacks/`（`wx` 不覆盖），4000 字内保留标题纲要与头尾重点（优先完整保留结论章节）；`callbackFullPath` 进入回执链接与工作台「完整回报 .md」芯片；唤醒指令要求先读全文再汇报；交办模板要求列出「核心结论与关键要点」。
- **`/lead <cli>` 重构**：支持 `/lead agy|codex|wb|workbuddy|auto`（兼容 `+` 前缀与中英文冒号），区分一步带任务与纯锁定默认执行器；`parseLeadShortcut` 对 `agenda` / `wb-report` 不误切；附件块随 `/lead` 消息透传；`leadPrompt` 渲染手动锁定的 provider；`/work` 与更换主会话清除锁定。
- 新增回归：四条 prompt 的 `mode: 'steer'`、会话面板分栏、回执落盘/摘要/多步聚合/路径逃逸、`/lead` 六类边界。
- **实机验收收口（2026-12-18）**：修复浅色主题分段轨道背景 token 与尾部模型名省略号截断并优先展示友好模型名；在 Antigravity / Codex CLI 行内通过可选 `remote.runtimeBridge` 轻量展示 `5h · 周` 余量（不含重置时间，WorkBuddy 不占位）；优化 CI 并发与分支触发及 `check:generated` 大 diff 缓冲。

## 0.3.0-dev.1（开发版，2026-12-15）

开发树版本。按工作区约定，`link:` 到 Desktop 的源码目录保持 `dev` 版本；RC 只用于本地 release 仓库和远端发布标签中的发布快照。

- 包含 `0.3.0-rc.4` 的全部功能：左侧会话标签行新增「工作区」（`conversation.view`，`order: 31`，位于「编队」之后），选中后显示工作区总览。
- 修正此前把 workspace 自身 package.json、运行产物和日常链接安装标成 `rc.3` / `rc.4` 的版本管理。对应 RC 快照保持不可变，后续 RC 从独立发布提交构建，不把开发树改回 RC。

## 0.3.0-rc.4（2026-12-14）

RC / 试用，非稳定版。按实际界面位置校正「工作区」入口。

- 「工作区」现在是左侧会话视图标签行（「对话 / 轨迹 / 上下文 / 编队」同一行）里的正式 `conversation.view` 标签，`order: 31`，紧邻 `dsh-context` 的「编队」（`order: 30`），显示名称恰为 **工作区**；选中后在主会话区域渲染工作区总览，自动跟随当前会话所属工作区。
- 删除 rc.3 误放到右侧会话头部 utilities（在「…」与右栏按钮附近）的 28px 图标入口及其提示样式；不再向 `conversation.session.header.utilities` 注册任何内容。
- 回归测试改用真实 host 契约：仅注册 `conversation.view`，断言 id / label / order / 渲染与卸载；`typecheck`、全量 Vitest 与 profile 测试见发布记录。

## 0.3.0-rc.3（2026-12-14）

RC / 试用，非稳定版。在 DSH Desktop `0.3.0-rc.1` 上修复会话头部「工作区总览」入口无法打开，并纳入 0.3.x 兼容范围。

- 修复：`conversation.session.header.utilities` 的 owner props 在 0.3.0 只是标记字段，不含 `sessionId`。入口改为在 slot 注册的 `inject(sessionId)` 工厂里接收会话 ID、工作区列表和总览打开回调，再由宿主展开给组件；此前从 owner props 读取永远是 `undefined`，点击只会显示「该会话未归属任何工作区」。补充挂载契约回归测试，按真实宿主契约从 `inject` 取 ID 并点击打开对应工作区。
- 兼容声明放宽为任意 `0.3.x` DSH 宿主（`>=0.3.0-rc.1 <0.4.0`），覆盖 0.3.0-rc.2；核心包仍全部为可选 peer，`zod ^4.6.5` 仍为插件自身运行依赖。

## 0.3.0-rc.2（2026-12-14）

RC / 试用，非稳定版。在 DSH Desktop `0.3.0-rc.1` 上修复工作区总览打不开与接口 400。

- 客户端：补齐 `inject` 声明。Cordis 4.2 只让 `ctx.reflect.get` 解析**已声明**的服务，未声明的静默返回 `undefined`，导致 `layout` / `uiWorkspace` 判空后「工作区总览」从不挂载、左栏入口消失；现声明 `layout`、`sessions`、`uiSession`、`uiSession.sessionStatus`、`uiWorkspace`（`conversation`、`contextMenus` 仍为可选）。
- 宿主：容忍缺少 `connection.requestRejection` 的宿主构建。0.3.0-rc.1 把 HTTP 准入移进 webserver，该门不存在时原代码抛错，宿主回一个无正文的 400；现仅在存在时调用（webserver 自身仍强制鉴权）。
- 宿主：目录路由异常改报 500 并带原文，不再让面板只显示「HTTP 400」。
- 工作区记录 ID 通过 `workspaceRecordId()` 兼容读取，取不到时对话框给明确提示而不是发出缺字段的请求。

## 0.3.0-rc.1（2026-12-13）

RC / 试用，非稳定版。

- 适配 DSH Desktop `0.3.0-rc.1` 的 UI 插槽和会话接口。双列会话显式订阅对话内容。
- 由宿主提供 Cordis 和 DSH 核心模块，更新类型声明、构建产物和依赖锁。
- 升级后请打开已有项目，检查会话列表和双列对话。

## 0.2.0-rc.3（2026-12-09）

### 智能体编排与双 CLI 双向通信

- 新增编排批次（`runId`）、编排往来日志（`ProjectDispatchLog`）与统一双向通信总线：原生会话新增 `project_send` / `project_ask` / `project_reply` / `project_status` / `project_cancel` 工具，CLI Runtime 会话支持回合尾 `dsh-orch` 协议块解析（含角色越权拦截与幂等去重），打通原生↔CLI 与 CLI↔CLI 双向协同。
- 新增轻量任务 DAG（`dependsOn` 依赖阻塞与自动放行）、法律人工决策门（`decisionGate` 批准放行 / 退回修改）、并发上限（`maxConcurrency` 默认 2）、任务取消、连续失败熔断与宿主重启后中断状态核对恢复（`interrupted` / `resume-task`）。
- 指挥台活跃分派流新增批次徽标、待答复状态胶囊、律师行内「直接回复」以及决策门/取消/继续操作；回执产出文件链接改为 DSH 原生可点击的裸绝对路径。

### 双列会话与跨会话交接

- 双列会话提升为一级入口（项目工作台标题栏「双列对话」、会话行「右栏对照」、工作区右键菜单「双列会话」与文件夹会话单条放宽），支持单会话打开双列及侧边工具条直接 `+ 新对话` / `交接到对侧` / `全屏`。
- 新增跨会话交接（`/handoff` 命令、工作台交接弹窗与双列交接）：自动过滤 `dsh-mnemon` 与思考块、核验项目内文件并生成结构化交接纪要，默认预填草稿，可选保存至 `Agents/过程稿/` 或立即发送。

### 插件设置、日历任务集成与命名清理

- 插件设置页升级为三标签（通用 / 运行环境 / 关于）并新增常驻诊断接口 `/workplace-pro/api/environment`、按需连通测试、渐进式安装引导、脱敏诊断摘要、滴答多通道与 Magpie 网关开关、日历多后端与 `.ics` 零依赖导出，以及全站跟随系统时区。
- 统一工作区总览图标（实心窄栏窗口 + 右下三点节点 W）、工作区菜单双列图标与会话行按钮样式。
- 独立清理上游 `codex-project` 命名：默认数据库平滑迁移至 `~/.dsh-workplace-pro/dirs.db`（自动复制并保留旧文件备份）、项目接口前缀迁至 `/workplace-pro/api/project/*`、包内 DOM 与样式前缀统一为 `data-dsh-workplace-*` / `.dsh-wp-*`。

## 0.2.0-rc.2（2026-12-06）

自 `0.1.2-rc.5`（2026-12-04）以来的全部改动，含未单独出安装包的 `0.2.0-rc.1`。

### 项目与编排

- 项目级多 Runtime 编排：主会话分 `/work` 与 `/lead` 两种模式。`workspace_project_delegate` 可指定 Codex、AGY、WorkBuddy 或原生模型，派发到独立项目会话；派发会话结束时自动回流摘要、校验项目目录内的产出文件，并把任务转入「待验收」。
- 可配置分流规则（执行方式、执行器、模型、思考强度）与内置任务形态分流；`/lead` 提示词按宿主当前可用的执行器与模型目录注入。
- 委托改为宿主原生「启动并回报」流程，并修正激活 seam 的信号传递。
- 左侧栏主会话星标，区分 `/work` 与 `/lead` 状态。

### 工作台与界面

- 项目工作台分页为指挥台、会话、文件、日程与任务；含主会话模式切换、活跃派发与回流产物直达。
- 主工作台与管理工作区视觉重构：微灰画布与白色卡片、分段控制器、开关、居中模态；工作区与插件图标。
- 项目卡片、月历、文件与会话交互优化。
- 修复新建日程 / 任务弹窗因宿主符号缺失报错，以及任务状态圆点压字。

### 日历与任务

- 项目事项可同步到 Apple 日历（含 macOS 已登录的 iCloud）或滴答清单；重复同步更新同一条外部记录。
- 任务到期日可直接在任务行编辑：只写入 `dueDate` 的窄口更新，派发、会话与回流字段逐字段不变。
- 滴答清单同步适配 Magpie hub 的 DSH 工具面：认 `call_tool` 网关，同时兼容旧式直连工具名与网关返回的多值正文。
- 无任务标题的会话行按会话名称同步，不再因标题为空而禁用同步。

### 测试与维护

- 测试夹具改用虚构案号与示例企业名。
- 新增只读探针 `scripts/dida-targets-probe.cjs`、`scripts/task-due-probe.cjs` 及对应回归用例。
- 版本号 `0.1.2-rc.5` → `0.2.0-rc.2`；宿主核心包保持 optional peer。

### 已知限制

- 最终安装包尚未经官方入口做全新安装与跨版本升级验收，完整 Desktop 冷启动、配置保存后冷启动、实际分发组合与跨机验收均待完成。
- 服务端 bundle 仍按既有打包边界内联部分 `@deepseek-ai/*` 工具包。
