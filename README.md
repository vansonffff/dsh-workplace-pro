# dsh-workplace-pro

DeepSeek Harness 的工作区增强插件，特别适用于法律事务：在同一个工作区内管理多个项目、编排多个智能体，并调用本机 Codex、AGY 等 CLI 共同处理事务，统一管理项目日历、任务、会话与文件。

## 主要能力

- **多项目**：工作区可选单项目或多项目模式；多项目按一级子目录登记，每个项目有各自的主会话、任务、日程与文件。
- **多智能体编排**：主会话分 `/work`（一般工作）与 `/lead`（任务拆解）两种模式。`workspace_project_delegate` 可把任务派给本机 Codex、AGY、WorkBuddy 或原生模型的新独立会话，完成后自动回流摘要并校验产出文件，任务进入「待验收」。启用官方 Team 时，`workspace_subagent` 按 `team_task_id` 派遣已就绪的任务。
- **项目工作台**：指挥台 / 会话 / 文件 / 日程与任务四页。指挥台含活跃派发与回流，会话支持搜索与主会话筛选，文件为访达蓝目录树并使用系统原生预览，日程与任务共用月历与到期日视图。
- **日程与任务同步**：项目事项可写入 Apple 日历（含 macOS 已登录的 iCloud）或滴答清单；重复同步更新同一条外部记录。事项有日期才能同步到日历。
- **工作区组合**：诉讼、破产重整、非诉、通用四类工作区，各带默认立场；诉讼与破产重整共用一份法律文书语体。可编辑随包预设提示词、管理工作区技能策略、定义可复用专家子代理（规划师、主力码农、复合校验、律师助理、诉讼合伙人五个模板），会话内用 `/perspective` 临时切换立场。
- **多根共享**：为会话附加可写目录（`add_dir` 工具、`/adddir` 命令），沙箱与文件写入授权按授权根生效，并把附加目录提醒注入上下文。
- **文件夹会话**：一个目录可关联多个会话，支持双窗查看与「从交接文件新建」。

## 入口

- 左栏工作区行的 `…`，或「工作区总览」的 `…` → **管理工作区**，三页签：项目与目录 / 规则与技能 / 编排与多智能体。
- 左栏「工作区总览」打开项目工作台；右栏「项目文件夹」在目录内新建或关联会话、查看文件。
- 插件设置 → dsh-workplace-pro → 配置：`多目录`、`工作区配置` 两个模块开关。开关是行配置的 volatile 字段，保存后即时挂卸，无需重启；关闭只撤注册，不动已保存的数据。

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

## 来源与许可

- 本包由两个旧插件合并而成，两个半边可分别开关：`profile`（工作区组合）与 `multiProject`（多根共享）。
- dsh-multi-project（本包骨架的来源）：上游 [luoxunhao/dsh-codex-project](https://github.com/luoxunhao/dsh-codex-project) 的本地分支，MIT 声明保留在 LICENSE。
- dsh-workspace-profile：`src/profile/`、`profiles/`、`perspectives/` 与 `typert.*.js` 的来源，合并后未再同步。
- 第三方组件声明见 `THIRD_PARTY_NOTICES.md`；本包以 MIT 许可发布。
