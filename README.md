# dsh-workplace-pro

DeepSeek Harness 的通用工作区增强插件。在同一个工作区内管理多个项目、编排多个智能体，并结合本机 Codex、AGY、WorkBuddy 等 CLI 共同处理事务，统一管理项目日历、任务、双列会话、跨会话交接与文件。

## 与 `dsh-runtime-bridge` 的关系

两个插件**各自独立、按需安装**，合用时解锁完整的多项目 × 多 CLI 编排能力：

- **单独安装 `dsh-workplace-pro`（本插件）**：使用 DSH 原生模型即可完整运行多项目工作台、双列会话、跨会话交接、工作区组合、日历/滴答同步与多目录授权。
- **配套安装 [`dsh-runtime-bridge`](https://github.com/vansonffff/dsh-runtime-bridge)**：把本机 AGY / Codex / WorkBuddy 接入 DSH 模型列表与原生子代理，并提供 AGY `file://` 链接归一化与插件唤醒投递；与本插件配合后，项目主会话可将不同任务直接路由给三路 CLI，并打通 **原生↔CLI** 与 **CLI↔CLI** 的双向提问、回复与回流。

## 主要能力

- **多项目**：工作区可选单项目或多项目模式；多项目按一级子目录登记，每个项目有各自的主会话、任务、日程与文件。默认配置库位于 `~/.dsh-workplace-pro/dirs.db`（旧版 `~/.dsh-codex-project/dirs.db` 自动平滑复制迁移并保留备份）。
- **多智能体编排与双向通信**：主会话分 `/work`（一般工作）与 `/lead`（任务拆解）两种模式。`workspace_project_delegate` 支持编排批次（`run_id`）、前置依赖（`depends_on`）、人工决策门（`decision_gate`）与并发上限（`maxConcurrency`）；配合 `project_send` / `project_ask` / `project_reply` / `project_status` / `project_cancel` 及 CLI 回合尾 `dsh-orch` 协议块，实现主/子会话双向追问、遇疑提问与用户行内直接回复；支持任务取消、连续失败熔断与宿主重启后中断状态恢复。启用官方 Team 时，`workspace_subagent` 按 `team_task_id` 派遣已就绪的任务。
- **双列会话与跨会话交接**：项目工作台标题栏「双列对话」、会话行「右栏对照」、工作区右键菜单「双列会话」与文件夹会话（放宽至单条会话可见）四处一级入口直达双列分屏，支持单会话打开、工具条 `+ 新对话` / `交接到对侧` / `全屏`；提供 `/handoff` 命令与工作台交接弹窗，自动过滤后台注入与思考块、核验项目内文件，默认预填交接草稿（可选落盘至 `Agents/过程稿/` 或立即发送）。
- **项目工作台**：指挥台 / 会话 / 文件 / 日程与任务四页。指挥台含主会话模式切换、项目进展（待处理优先、验收标准、按交付版本批准或退回、取消与继续）与回流产物直达；会话支持搜索、主会话筛选、右栏对照与交接；文件为访达蓝目录树并使用系统原生预览；日程与任务共用月历与到期日视图。
- **日程与任务同步**：项目事项可写入 Apple 日历（含 macOS 已登录的 iCloud）、标准日历 MCP、零依赖导出 `.ics` 文件，或同步至滴答清单（自动发现直连滴答 MCP 与 Magpie 网关通道）；全站跟随系统时区。
- **工作区组合**：诉讼、破产重整、非诉、通用四类工作区，各带默认立场；诉讼与破产重整共用一份法律文书语体。可编辑随包预设提示词、管理工作区技能策略、定义可复用专用子代理模板，会话内用 `/perspective` 临时切换立场。
- **多根共享**：为会话附加可写目录（`add_dir` 工具、`/adddir` 命令），沙箱与文件写入授权按授权根生效，并把附加目录提醒注入上下文。

## 交办与验收

简单事项在当前会话处理。需要多轮修改时，优先接续已有项目任务。一次性 CLI 子代理不能接收追加消息。成员需要互相协调时可启用官方 Team。专业工作流可用工作区配置和技能提供，无需安装特定业务插件。

- 开启“派发前确认”后，项目主会话通过交办工具、内置子代理工具、三路 Runtime 子代理工具或 CLI 的 `dsh-orch delegate` 新派发时，由宿主确认。严格角色模式下，主会话只能用被允许的工作区角色派遣子代理。手动命令、已交办任务的追加要求和项目交办是不同操作。
- 相同任务键重试沿用原批次。变更依赖、审批要求或验收标准需使用新任务键，原任务不会自动取消。
- 设置 `decision_gate` 后，在指挥台对本轮交付批准放行，或填写意见发回原会话。重交后需再次批准。关闭自动回流仍会跟踪需审批的交付，但不自动通知主会话。版本号按任务成功提交的轮次递增，不跟踪磁盘文件的手工编辑。批准只放行项目内依赖任务。

## 入口

- 左栏工作区行的 `…`，或「工作区总览」的 `…` → **管理工作区**，三页签：项目与目录 / 规则与技能 / 编排与多智能体。
- 左栏「工作区总览」打开项目工作台；工作区右键菜单新增「双列会话」；右栏「项目文件夹」在目录内新建或关联会话、查看文件。
- 插件设置 → `dsh-workplace-pro`：三标签设置页（**通用 / 运行环境 / 关于**），提供 `工作区配置`、`项目工作台与多目录编排`、`Magpie MCP 网关通道` 实时热开关、常驻环境诊断（`/workplace-pro/api/environment`）、按需连通测试、渐进式安装引导与脱敏诊断摘要。

## 安装

- 官方通道：桌面端插件管理页；或 `dsh plugin --profile <name> add <本目录>`。
- `lib/` 是加载产物并已入库，profile 以 `link:` 直接使用本目录。host 改动需重启 DSH，client 改动硬刷新即可。

## 开发

```bash
pnpm typecheck     # tsc --noEmit
pnpm test          # vitest run
pnpm test:profile  # node --test "test/*.test.js"
pnpm check:remote  # 校验 Remote 生成产物
pnpm build         # Remote 生成 + 类型 + tsdown
```

提交前同时跑通以上命令，并确认 `lib/` 与源码一致。

代码入口：`src/index.ts`（两半边挂载）、`src/profile/`（工作区组合）、`src/multi-project-host.ts`（多根共享）、`src/client/`（界面）。

## 致谢与许可

- Workplace Pro 由工作区配置与多目录共享两部分合并演进，在此基础上加入多项目工作台、双列会话、跨会话交接与智能体编排。除下列逐项列明的沿用与改编外，本仓代码均自行编写并持续维护。
- 工作台的项目组织与多会话并行交互参考了 [Orca](https://github.com/stablyai/orca) 的产品思路和交互设计。
- 多目录共享与基础文件读写沿用了 [dsh-codex-project](https://github.com/luoxunhao/dsh-codex-project) 的部分代码；其版权与 MIT 许可声明保留在本仓 `LICENSE`。
- 项目日历的月视图计算改编自 [LegalWork](https://github.com/eigenweltlabs/legalwork/tree/59e43b70f1ee2fd04a4e9260a56f72fe438e7542) v0.3.22（`59e43b7`）的 `calendar-format.ts`；其版权与 MIT 许可声明见[第三方代码声明](THIRD_PARTY_NOTICES.md)。
- 本插件以 MIT 许可发布。构建产物中内联的第三方组件、上述上游代码的版权声明与许可正文，统一见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- **使用本仓库代码请标注作者信息**：复制、修改、分发本仓库代码（全部或部分）时，请保留 `LICENSE` 中的版权声明，并在你的项目 README、文档或发布说明中注明原作者 **Vanson** 与本仓库地址 <https://github.com/vansonffff/dsh-workplace-pro>。
