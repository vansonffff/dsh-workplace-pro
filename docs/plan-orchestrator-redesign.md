# `dsh-workplace-pro` 主会话编排与前端界面重构设计方案

> 状态：方案评审稿（尚未修改业务代码）
> 协作前提：与 `dsh-runtime-bridge@0.1.0-dev.9`（AGY / Codex / WorkBuddy 多 CLI Runtime + 原生 `subagent_*`）协同，形成「`dsh-workplace-pro` 管项目与编排 + `dsh-runtime-bridge` 管多 Runtime 执行」的清晰上下层分工。
> 设计基线：严格遵循 `/Users/vanson/Documents/DSH/docs/DSH-PLUGIN-DESIGN-SYSTEM-4.0-SIDEBAR.md`（60px 单标题头、16px 主 Rail、4/8/16/24 垂直节奏、12px 无阴影卡片、保留已批准的访达蓝文件夹例外）。

---

## 一、总体业务闭环

```
用户在项目主会话发言
   ├── 一般工作模式（/work，默认）
   │     └── 直接对话、分析、写作（可随时用 /codex /workbuddy /agy 做单次子代理辅助）
   │
   └── 任务拆解与分配模式（/lead）
         ├── 1. 主会话先产出结构化任务拆解单（任务名 / 执行方式 / 推荐 Runtime / 交付路径）
         ├── 2. 用户确认后一键派发（或指定跳过确认直接派发）
         ├── 3a. 默认路径：新开独立项目会话（workspace_project_delegate + 指定 Runtime/Model）
         │       ├── 自动挂载项目目录、左侧栏显示 AGY/Codex/WorkBuddy 小图标
         │       ├── 保留完整独立上下文，用户随时可点进接管深聊
         │       └── 完成后经 turn/end 自动回流结构化摘要 + 产出文件路径到主会话
         └── 3b. 轻量路径：原生子代理（subagent_agy / subagent_codex / subagent_workbuddy）
                 └── 顶部显示原生子代理运行条，完成后自动回流主会话汇总
```

---

## 二、后端编排与回流机制设计

### 1. 主会话双模式与斜杠命令
- **`/work`**：切回「一般工作模式」（默认态），恢复普通专家对话，不主动拆解任务。
- **`/lead`**：切入「任务拆解与分配模式」；支持 `/lead <任务>` 一步进入并立即拆解。
- **状态持久化**：在 `dsh-workplace-pro` 现有 SQLite 项目表中增加 `lead_mode`（`'work' | 'lead'`）并同步暴露为原生会话投影，重启 DSH 不丢失；在项目指挥台主会话栏与对话注入指令中清晰展示当前模式，避免误用。
- **防误派护栏**：`/lead` 模式下默认先出任务清单等用户确认（回复「派发 / 确认」后再调工具）；仅当用户明确说“直接派发”或在设置中关闭“派发前确认”时才自动执行。

### 2. `workspace_project_delegate` 对接 `dsh-runtime-bridge`
- 在现有 `workspace_project_delegate` 工具参数中新增可选路由字段：
  - `provider?: 'agy-runtime' | 'codex-runtime' | 'workbuddy-runtime' | string`
  - `model?: string`
  - `reasoningEffort?: string`
  - `expectedArtifacts?: string[]`（约定产出文件相对路径，如 `Agents/过程稿/债权审查初稿.md`）
- **新开独立会话流程**：
  1. 创建/复用项目普通会话，绑定工作区有效目录；
  2. 若指定了 `provider` / `model`，自动为该会话设置初始模型路由（左栏随即显示对应 AGY / Codex / WorkBuddy 小图标）；
  3. 投递标准化任务简报（含任务目标、材料位置、预期交付文件路径、禁止假设项、以及「完成后列出所有新增/修改文件路径」的回执要求）；
  4. 在 SQLite 任务表写入记录：`parentMainSessionId`、`childSessionId`、`runtimeProvider`、`dispatchKind: 'session' | 'subagent'`、`callbackPending: 1`。

### 3. 独立会话完成后的主会话自动回流（Auto Callback）
- 监听宿主原生会话结束事件 **`turn/end`**（仅对 SQLite 中 `callbackPending === 1` 的被派发独立会话触发）：
  1. 读取该子会话本轮最终助手回复文本，提取结论摘要与产出文件路径清单（校验文件在项目目录内真实存在，不搬运整段长历史）；
  2. 将任务状态自动推进为 `review`（待验收），并把产出文件路径列表写入任务记录（供指挥台一键点开预览），同时将 `callbackPending` 置为 `0`（**防死循环与防打扰护栏**：后续用户点进子会话自行追问时不会反复打扰主会话）；
  3. 向项目主会话投递一条结构化回执（`inject` + `steer`，或在主会话正忙时排队待本轮结束后触发），唤醒主会话向用户汇报：
     - 任务名、执行 Runtime、完成状态；
     - 核心结论要点；
     - 可直接点击预览的产出文件列表；
     - 下一步建议（例如「是否由我直接做交叉复核，或标记验收通过？」）。

### 4. 产出文件在会话与工作台中的点开体验
- 子会话 / 子代理写出的文件均落在当前项目目录（`cwd`）内；
- 主会话回复中以标准 Markdown 链接列出文件路径，且项目指挥台任务行直接挂载可点击的文件芯片（点击 Word / Markdown 直接切入 DSH 原生预览，其他格式交系统默认应用）。

---

## 三、前端重构设计（解决界面零散问题）

### 1. 主界面（项目指挥台）：由 6 个零散 Tab 收口为 3 个聚焦视图

| 旧版（6 Tab） | 新版（3 Tab） | 重构理由 |
|---|---|---|
| `首页` + `回顾` + 活跃分派流 | **`指挥台`**（默认） | 聚焦「主会话状态与模式切换」「进行中/待验收的 AI 分派流（含 Runtime 图标 + 产出文件直达）」「近期截止与项目动态/回顾」，编排链路一屏直达 |
| `会话` + `文件` | **`会话与文件`** | 项目关联会话（带 AGY/Codex/WorkBuddy 图标与筛选）与项目文件树（保留访达蓝文件夹）合并为清晰视图，查上下文和找文件一步到位 |
| `日程` + `任务` | **`日程与任务`** | 日程与全量任务清单共享到期日和 Apple 日历 / 滴答清单同步，收束为统一的时间与待办视图（月历 + 任务状态筛选/新建/同步） |

### 2. 设置弹窗（管理工作区）：由 4 个零散 Tab 收口为 3 个清晰分组

| 旧版（4 Tab） | 新版（3 Tab） | 包含内容 |
|---|---|---|
| `目录` | **`项目与目录`** | 单/多项目模式切换、已登记项目列表、附加可写目录（FolderPicker） |
| `配置` + `工作区技能` | **`规则与技能`** | 工作区类型与立场、编辑预设提示词、工作区技能策略与注入预览 |
| `子智能体` | **`编排与执行器`** | 主会话默认模式（`/work` vs `/lead`）、派发前确认开关、独立会话自动回流主会话开关、三路 Runtime 默认分派路由、可选专家角色模板 |

---

## 四、分阶段实施与验收计划（待方案确认后执行）

1. **阶段 A（后端编排核心，Codex 执行 + 主 Agent 验收）**：
   - SQLite 扩展 `lead_mode`、`dispatchKind`、`runtimeProvider`、`artifactsJson`、`callbackPending`；
   - 实现 `/work`、`/lead` 命令与模式注入；
   - 扩展 `workspace_project_delegate` 支持指定 Runtime/Model；
   - 实现 `turn/end` 独立会话自动回流主会话 + 防打扰护栏 + 产出文件校验。
2. **阶段 B（前端重构，Codex 执行 + 主 Agent 验收）**：
   - 按你确认后的预览图，重构 `project-workbench.tsx`（6 Tab → 3 Tab 指挥台）与 `workspace-dialog.tsx`（4 Tab → 3 Tab）；
   - 保留全部既有功能（访达蓝文件夹、原生预览、Apple 日历/滴答同步、预设编辑、技能策略、多目录）；
   - 补齐 Vitest + Profile 测试，并在隔离 Desktop 中验证宽屏/窄屏浅深色效果。
3. **阶段 C（联调验收与打包）**：
   - 在真实 Desktop 中联调：`dsh-workplace-pro` 主会话 `/lead` → 拆解「债权审查 + 诉讼分析」→ 新开 Codex / WorkBuddy 独立会话写文件 → 完成后自动回流主会话汇总与点击预览。
