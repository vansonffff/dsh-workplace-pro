# dsh-workplace-pro

DeepSeek Harness（DSH Desktop `^0.4.0-rc.1`）的通用工作区增强插件。在同一个工作区内提供多项目工作台、双列会话与跨会话交接、多智能体编排与验收、项目日程与任务同步，以及工作区组合（Profile、默认立场、技能策略与专用子代理）。

## 与 `dsh-runtime-bridge`、`dsh-legal-casebench` 的关系

三个插件**各自独立、零强依赖、按需组合安装**。单独安装 `dsh-workplace-pro` 即可凭 DSH 原生模型完整运行全部通用工作区能力；按场景配套另外两个插件时，形成清晰的三层分工：

| 插件 | 核心职责 | 能否单独安装 | 与本插件合用时新增的能力 |
| --- | --- | --- | --- |
| **`dsh-workplace-pro`**（本插件） | 通用工作区与编排层：多项目工作台、双列会话、跨会话交接、任务验收、日程/任务同步与工作区组合 | 可以（直接使用 DSH 原生模型） | — |
| [`dsh-runtime-bridge`](https://github.com/vansonffff/dsh-runtime-bridge) | 执行器接入层：将本机 AGY / Codex / WorkBuddy CLI 接入 DSH 模型列表与原生子代理 | 可以（不依赖项目工作台） | 多 CLI 路由与双向编排、会话面板行内额度、运行环境诊断引导 |
| [`dsh-legal-casebench`](https://github.com/vansonffff/legal-casebench) | 法律案件业务层：案件知识库（Matter / 成果 / `_practice/`）、律师工作底稿与案件协作 | 可以（独立右侧栏「案件工作台」） | 宿主案件关联桥接、工作台融合为 5 页签（新增「底稿」）、指挥台待核/程序节点/成果联动 |

### 与 `dsh-runtime-bridge` 的关系（执行器接入层）

- **独立运行**：单独安装 `dsh-workplace-pro` 时，使用 DSH 原生模型即可完整运行多项目工作台与工作区配置。单独安装 [`dsh-runtime-bridge`](https://github.com/vansonffff/dsh-runtime-bridge) 时，可直接把本机 AGY / Codex / WorkBuddy 接入 DSH 原生模型下拉框与原生子代理（`subagent_agy`、`subagent_codex`、`subagent_workbuddy` 及 `/agy`、`/codex`、`/workbuddy`），无需依赖项目工作台。
- **合用联动**：
  1. **多 CLI 路由与双向编排**：主会话可用 `/lead agy|codex|wb|workbuddy|auto` 锁定默认执行器或带任务与附件一步派发；配合 `workspace_project_delegate`、三路 Runtime 子代理与回合尾 `dsh-orch` 协议块，打通 **原生↔CLI** 与 **CLI↔CLI** 的双向提问、回复与回流。`dsh-runtime-bridge` 会白名单放行 `plugin:dsh-workplace-pro` 唤醒消息，并对 AGY 输出的 `file://` 链接做归一化处理。
  2. **会话面板轻量额度**：客户端通过可选 Cordis 服务 `remote.runtimeBridge` 读取额度，在右上角会话面板「新建与接续」的 `Antigravity CLI` / `Codex CLI` 行内显示 `5h · 周` 剩余比例；未安装 `dsh-runtime-bridge` 时静默降级，不报错、不占位。
  3. **运行环境诊断**：插件设置页「运行环境」检测本机三路 CLI 与桥接就绪状态，并提供安装引导。

### 与 `dsh-legal-casebench` 的关系（法律案件业务与底稿融合层）

- **独立运行**：`dsh-workplace-pro` 是通用多项目工作区插件，不包含案件数据模型、Python 运行时或法律案件库；未安装 CaseBench 时，项目工作台保持通用 4 页签（**指挥台 / 会话 / 文件 / 日程与任务**）。[`dsh-legal-casebench`](https://github.com/vansonffff/legal-casebench) 也可单独安装，以右侧栏独立「案件工作台」标签页运行，并始终以 CaseBench 文件（Matter、成果与 `_practice/`）为唯一事实源。
- **合用时的宿主与前端双向融合**（基于两个版本化的可选 Cordis 服务，均为 `v1`；任一方停用或卸载均自动解绑回退，互不阻塞）：
  1. **宿主侧案件关联桥接（`workplaceCases`）**：`dsh-workplace-pro` 向同宿主公开受控的项目案件通道，按项目串行校验目录与会话归属，维护「项目 ↔ 案件」的绑定、切换与解绑；案件事实、争点、底稿与成果数据仍完全由 CaseBench 持有与持久化，不复制第二套案件库。
  2. **客户端视图融合（`workplaceCaseViews`）**：`dsh-legal-casebench` 检测到 `workplaceCaseViews` 且能力就绪后，将案件视图接入 `dsh-workplace-pro` 工作台，并**自动收起自身独立的右侧栏「案件工作台」标签页**（若存在未保存底稿或独立阅读视图则暂缓切换以防丢失草稿；若本插件停用或卸载，CaseBench 自动恢复独立侧栏）。
  3. **融合后的工作台体验**：
     - 顶栏支持为当前项目关联、切换或解除关联案件，并展示精简案件身份信息（案名、角色、阶段）；
     - 项目关联案件后，工作台页签由 4 页自动扩展为 **5 页签**（**指挥台 / 底稿 / 会话 / 文件 / 日程与任务**），「底稿」页承载 CaseBench 律师工作底稿与案件资料，AI 修改指令可直接预填进当前会话草稿框，且支持工作台内直开案件文件；
     - 「指挥台」自动融合 CaseBench 案件摘要：待核事项（支持直接勾选核销与跳转）、近期开庭/程序节点，以及最近案件成果直达；
     - 「日程与任务」与案件待核及庭审准备联动展示与更新。

### 选型建议

- **通用多项目、多会话工作区**：仅安装 `dsh-workplace-pro`。
- **需要同时编排本机 AGY / Codex / WorkBuddy**：搭配 `dsh-runtime-bridge`。
- **法律诉讼、仲裁办案并需要案件知识库与律师底稿工作台**：搭配 `dsh-legal-casebench`（也可与 `dsh-runtime-bridge` 三者合用）。

## 主要能力

- **多项目与会话归属**：工作区可选单项目或多项目模式；多项目按一级子目录登记，每个项目独立维护主会话、关联会话、任务、日程与文件。项目绑定仅记录归属，不改写会话原生 `cwd`。默认配置库位于 `~/.dsh-workplace-pro/dirs.db`（旧版 `~/.dsh-codex-project/dirs.db` 自动非破坏性复制迁移并保留备份，兼容 `DSH_WORKPLACE_PRO_CONFIG` / `DSH_CODEX_PROJECT_CONFIG`）。
- **多智能体编排与双向通信**：主会话分 `/work`（一般工作）与 `/lead`（任务拆解）两种模式，`/lead agy|codex|wb|workbuddy|auto` 可锁定默认执行器或带任务与附件一步派发。`workspace_project_delegate` 支持编排批次（`run_id`）、前置依赖（`depends_on`）、人工决策门（`decision_gate`）与并发上限（`maxConcurrency`）；配合 `project_send` / `project_ask` / `project_reply` / `project_status` / `project_cancel` 及回合尾 `dsh-orch` 协议块，实现主/子会话双向追问、遇疑提问与用户行内直接回复。主动派发、接续与续跑走 `mode: 'steer'`；超长回执（> 4000 字）无损归档至 `Agents/过程稿/callbacks/` 并附摘要与直达芯片；支持任务取消、连续失败熔断与宿主重启后中断状态恢复。启用官方 Team 时，`workspace_subagent` 按 `team_task_id` 派遣已就绪的任务。
- **双列会话、会话面板与跨会话交接**：项目指挥台、会话行「右栏对照」、工作区右键菜单「双列会话」与右栏项目文件夹会话四处一级入口直达双列分屏，支持单会话打开及工具条 `+ 新对话` / `交接到对侧` / `全屏`。右上角会话面板提供「新建与接续」分栏（默认空白新建，可切换接续当前会话；内置与 CLI 模型行原地展开；配套 `dsh-runtime-bridge` 时显示轻量额度）。`/handoff` 命令与交接弹窗自动过滤后台注入与思考块、核验项目内文件，默认预填交接草稿（可选落盘至 `Agents/过程稿/` 或立即发送）。
- **项目工作台**：左栏「工作区总览」与会话主区左侧「工作区」标签共用统一页签结构——默认 4 页签（**指挥台 / 会话 / 文件 / 日程与任务**），关联 CaseBench 案件后扩展为 5 页签（新增**底稿**）。指挥台含主会话模式切换、项目进展（待处理优先、验收标准、按交付版本批准或退回、取消与继续）与回流产物直达；会话支持搜索、主会话筛选、右栏对照与交接；文件为目录树视图（Word 与 Markdown 复用宿主阅读器，其余走系统打开）；日程与任务共用月历与到期日视图。
- **日程与任务同步**：项目事项可写入 Apple 日历（含 macOS 已登录的 iCloud）、标准日历 MCP、零依赖导出 `.ics` 文件，或同步至滴答清单（自动发现直连滴答 MCP 与 Magpie 网关通道）；全站跟随系统时区。
- **工作区组合**：诉讼、破产重整、非诉、通用四类工作区，各带默认立场；诉讼与破产重整共享 `profiles/shared/legal-writing-style.md` 法律文书语体规范。可编辑随包预设提示词、管理工作区技能策略、定义可复用专用子代理模板，支持 `/perspective`、`/agent` 与 `@子代理`。
- **工作区目录边界（DSH 0.4.x）**：附加可写目录统一由 DSH 0.4.x 原生「编辑工作区 / 环境」管理；本插件通过只读 `workspaceDirs` 服务向同宿主插件提供目录视图，并对项目文件读写、搜索与预览路由做项目围栏校验。

## 交办与验收

简单事项在当前会话处理。需要多轮修改时，优先接续已有项目任务。一次性 CLI 子代理不能接收追加消息。成员需要互相协调时可启用官方 Team。专业工作流可用工作区配置和技能提供，无需安装特定业务插件。

- 开启“派发前确认”后，项目主会话通过交办工具、内置子代理工具、三路 Runtime 子代理工具或 CLI 的 `dsh-orch delegate` 新派发时，由宿主确认。严格角色模式下，主会话只能用被允许的工作区角色派遣子代理。手动命令、已交办任务的追加要求和项目交办是不同操作。
- 相同任务键重试沿用原批次。变更依赖、审批要求或验收标准需使用新任务键，原任务不会自动取消。
- 设置 `decision_gate` 后，在指挥台对本轮交付批准放行，或填写意见发回原会话。重交后需再次批准。关闭自动回流仍会跟踪需审批的交付，但不自动通知主会话。版本号按任务成功提交的轮次递增，不跟踪磁盘文件的手工编辑。批准只放行项目内依赖任务。

## 入口

- 左栏工作区行的 `…`，或「工作区总览」的 `…` → **管理工作区**，三页签：**项目与目录 / 规则与技能 / 编排与多智能体**。
- 左栏「工作区总览」与会话主区左侧「工作区」标签打开项目工作台；工作区右键菜单提供「双列会话」；右上角会话面板提供「新建与接续」；右栏「项目文件夹」在目录内新建或关联会话、查看文件。
- 插件设置 → `dsh-workplace-pro`：三标签设置页（**通用 / 运行环境 / 关于**），提供 `工作区配置`、`项目工作台`、`Magpie MCP 网关通道` 实时热开关、常驻环境诊断（`/workplace-pro/api/environment`）、按需连通测试、安装引导与脱敏诊断摘要。

## 安装与运行要求

- **运行要求**：DSH Desktop `^0.4.0-rc.1`，Node.js `>= 22.5`。
- **安装方式**：桌面端插件管理页；或 `dsh plugin --profile <name> add <本目录>`。
- **构建产物**：`lib/index.js` 与 `lib/client.js` 已入库，profile 以 `link:` 直接使用本目录。Host 改动需重启 DSH，Client 改动硬刷新即可。

## 开发

```bash
pnpm typecheck        # tsc --noEmit
pnpm test             # vitest run
pnpm test:profile     # node --test "test/*.test.js"
pnpm check:remote     # 校验 Remote 生成产物
pnpm build            # Remote 生成 + 类型 + tsdown
pnpm check:generated  # 校验提交产物无漂移
```

提交前跑通以上命令，并确认 `lib/` 与源码一致。

代码入口：`src/index.ts`（两半边挂载）、`src/profile/`（工作区组合）、`src/multi-project-host.ts`（项目工作台与宿主服务挂载）、`src/project-case-links.ts`（CaseBench 宿主桥接）、`src/client/`（客户端界面与 CaseBench 视图桥接）。

## 致谢与许可

- Workplace Pro 由工作区配置与多目录共享两部分合并演进，在此基础上加入多项目工作台、双列会话、跨会话交接与智能体编排。除下列逐项列明的沿用与改编外，本仓代码均自行编写并持续维护。
- 工作台的项目组织与多会话并行交互参考了 [Orca](https://github.com/stablyai/orca) 的产品思路和交互设计。
- 多目录共享与基础文件读写沿用了 [dsh-codex-project](https://github.com/luoxunhao/dsh-codex-project) 的部分代码；其版权与 MIT 许可声明保留在本仓 `LICENSE`。
- 项目日历的月视图计算改编自 [LegalWork](https://github.com/eigenweltlabs/legalwork/tree/59e43b70f1ee2fd04a4e9260a56f72fe438e7542) v0.3.22（`59e43b7`）的 `calendar-format.ts`；其版权与 MIT 许可声明见[第三方代码声明](THIRD_PARTY_NOTICES.md)。
- 本插件以 MIT 许可发布。构建产物中内联的第三方组件、上述上游代码的版权声明与许可正文，统一见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- **使用本仓库代码请标注作者信息**：复制、修改、分发本仓库代码（全部或部分）时，请保留 `LICENSE` 中的版权声明，并在你的项目 README、文档或发布说明中注明原作者 **Vanson** 与本仓库地址 <https://github.com/vansonffff/dsh-workplace-pro>。
