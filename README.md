# dsh-workplace-pro

DeepSeek Harness 的工作区插件：**一个包、两个可开关的半边、一个统一入口**。

它是 2026-10 由两个插件合并而成：

| 来源 | 现在是什么 |
|---|---|
| `dsh-workspace-profile` | **profile 半边** — 工作区组合：Profile / 默认立场 / 工作区技能 / 可复用子代理定义 |
| `dsh-multi-project` | **multiProject 半边** — 多根共享：附加可写目录、`add_dir`、沙箱 seam、fs 写入授权、上下文提醒 |

## 入口与开关

- **管理工作区**：左侧栏工作区行的 `…` 和工作区总览的 `…` 都打开同一个配置对话框。
- **管理工作区页签**：「项目与目录」管理项目模式和附加可写目录，「规则与技能」管理类型、立场、预设提示词和工作区技能，「编排与执行器」管理项目主会话策略及工作区专家角色模板。
- **模块开关**：**插件 → dsh-workplace-pro → 配置**中的两个开关（`多目录` / `工作区配置`），使用宿主 `configForms` 配置服务和原生 Switch 控件。开关是**行配置的 volatile 字段**：保存成功后 Host 同步挂卸对应注册，无需重启；当前窗口保存后重读状态，其他窗口按约 2 秒轮询同步（另计请求耗时）。关闭动作不取消已在执行的请求/任务，**已保存的配置不动**。

## 包身份 vs 对外契约

| 类别 | 取值 | 改名时 |
|---|---|---|
| **包身份** | `package.json` 的 `name`、`src/index.ts` 的 `name`、`tsdown.config.ts` banner 的注册 id、`cordis.patch.yml` 的 row `id`/`name`、`PLUGIN_NAME`、`TAG_ID`、日志前缀 | 跟包名走 |
| **对外契约** | `/codex-project/api` 路由、`~/.dsh-codex-project/dirs.db`、`DSH_CODEX_PROJECT_CONFIG`、tab kind `codex-project:project`、`@` 源名 `codex-project:file` 与 `workspace-subagents`、Cordis 服务名 `workspaceDirs`、工具名 `add_dir`/`workspace_subagent`、命令 `/adddir`/`/agent`/`/perspective`、remote 命名空间 `workspaceProfile`、systemPrompt section id、存储域 `workspace_profile_session`、runner 失败签名 `codex-project-run: `、消息 source kind `plugin:dsh-multi-project`、DOM 属性 `data-dsh-codex-project-*`、CSS 前缀 `dsh-cxp-`/`wsp7k_` | **一律不动** |
| **内部实现细节** | 合并后的内部模块布局、`PROJECT_TYPE_ID`（`dsh-workplace-pro/project`）、日志文案 | 可动 |

**settings 命名空间例外**：`dsh-settings` 的 `ns` 就是 Loader 行 id（`ns = entry.options.id`），所以行 id 从 `workspace-profile` 改为 `workplace-pro` 时命名空间随之改名。各 profile 的 `cordis.patch.yml` 里旧行的 `config.document` 已随装机迁移搬到新行（逐字节校验），**存储数据没有丢失**。

## 构建与验证

```bash
pnpm typecheck          # tsc --noEmit
pnpm test               # vitest run（tests/：host gate、客户端组件、菜单、对话框）
pnpm test:profile       # node --test "test/*.test.js"（profile 半边回归）
pnpm check:remote       # 校验 Remote 生成产物
pnpm build              # Remote generation + tsc(types) + tsdown
pnpm check:generated    # 构建后与 HEAD 比较：lib/ 与 Remote 无漂移
```

- **产物入库**：`lib/` 是 profile 用 `link:` 加载的东西本身，不是"发布时再生成"的中间物。
- 门禁要看退出码，别用 `| tail` 把失败洗掉。
- 发布检查 `RELEASE_CHECK=1` 使用 `DSH_WORKPLACE_CLIENT_DATA_DENYLIST` 指定仓库外的本地 JSON 字符串数组，逐项排查敏感标识。
- 开发/CI 固定 Node 24.14.0 与 pnpm 11.21.0；CI 在 Linux 与 macOS 运行类型检查、两套测试、构建和 committed 产物漂移门禁。临时目录夹具按真实路径规范化，macOS 不再豁免路径失败。

## 架构

工作区类型和立场由 Workplace Pro 的工作区配置提供，适用的 `AGENTS.md` 和项目规则决定具体做法，原始材料与经核实的项目记忆提供事实、决定和进展依据。CaseBench 的案件资料可由用户按需引用，工作区配置和派遣独立运行。

「管理工作区 → 配置 → 编辑预设提示词」可编辑随包的工作区类型和立场正文。保存从下一次提示词组装起生效，并应用到同一 DSH profile 内使用该预设的各个工作区。可保存空正文，或恢复并保存随包预设。每个工作区独立选择类型和默认立场，会话仍可用 `/perspective` 临时切换立场。

「添加子 Agent」提供五种内置模板：规划师、主力码农、复合校验、律师助理和诉讼合伙人。模板预填角色资料，用户在创建前选择模型提供方和模型，可沿用模型的默认推理力度。已有子代理继续使用各自已保存的角色及模型配置。

### Profile 法律文书语体

已配置的诉讼（`litigation`）与破产（`bankruptcy`）工作区共用
`profiles/shared/legal-writing-style.md`，在 Profile 正文后注入一份；General 和未配置工作区不注入。
规范仅适用于正式对外法律文书的起草、修改和润色，普通法律问答、讨论与解释仍采用日常交流语体。
由当前模型按任务判断适用范围，无关键词程序或额外模型调用。

随包文本在 Host 启动时读取并缓存，预览和实际组装都以它为默认值，并读取已保存的共享正文。
文件缺失或读取失败时告警并省略该块，继续使用原有 Profile；AGENTS.md、项目规则、工具权限、审批与沙箱仍优先。
**修改随包 Markdown 文件或更新插件后，需要重启 DSH Host 才能生效**（本地源码安装须先构建）。
配置方式、`/perspective`、Subagent、Skill 推荐及注入状态显示保持原有契约。

「工作区技能」显示宿主在工作区根目录的 `.dsh/skills` 与 `.agents/skills` 中发现的技能。例如 `.agents/skills/my-workflow/SKILL.md`。DSH 将技能摘要加入会话目录，在任务需要时通过原生 `skill` 工具加载正文。会话预设需要提供 DSH 的文件系统技能与技能工具。会话进入独立 Git 仓库时，技能发现使用宿主识别的项目根目录。

旧开关记录保留在配置文档中，启用和禁用值停止生效。宿主统一处理全局技能与工作区技能的发现和同名优先级。

在「项目文件夹」右键主工作区根目录或其子目录，选择「文件夹会话」。可以关联当前或已有会话、打开已关联的原生会话、解除关联，或在该目录新建会话。每个目录可关联多个会话，一个会话在同一工作区对应一个目录。关联已有会话只保存目录关系。新建会话通过宿主设定实际工作目录，同时保留原生工作区归属。解除关联只删除目录关系，会话仍可通过 DSH 打开。关联至少两个会话后可选「双窗查看」，两侧使用宿主原生聊天，各自处理历史、草稿和发送。每个文件夹上次选择的会话组合保存在本机，重新打开双窗时恢复。「从交接文件新建」接受该文件夹内已有文件的相对路径，在全新会话中填入引用该文件的草稿，由用户确认发送。

从左栏「工作区总览」查看项目任务，列表第一行「根目录」管理明确归属到根目录的会话与任务。也可在右栏「项目文件夹」右键根目录或其子目录，选「在总览中查看」，打开目录所属的项目。可直接新建、关联、指定项目主会话和选用工作区子代理角色。启用官方 Team 后，主会话可通过 `workspace_subagent` 的 `team_task_id` 派遣已就绪的任务。官方 Team 完成的任务进入「待验收」。`workspace_project_delegate` 用于主会话交办到独立的普通项目会话，首次可新建，之后可通过会话 ID 续派。开发与验收范围见 [工作区项目总览开发计划](docs/project-overview-plan.md)。

项目工作台包含「指挥台」「会话与文件」「日程与任务」。指挥台可切换主会话模式、验收分派任务并打开回流文件。会话搜索和项目文件树并列显示，窄屏上下堆叠。日程与任务共用到期日视图，每条事项可打开同步面板。


加载与预览契约、人工验收用例见 [Profile 语体契约](docs/profile-writing-style.md)。

- 两个独立旧包 `dsh-multi-project` 与 `dsh-workspace-profile` 已弃用，暂不维护。本仓库中的模块是当前实现的维护入口；保留旧服务名、Remote 命名空间和 URL 是为了维持对外契约，不代表依赖或继续维护旧包。
- **host 半边**（`src/index.ts`）：按 `config.features` 挂载两个半边；`loader/volatile-update` 上重读开关并做 diff；监听使用 `global`，以配置对象身份筛选所属实例，兼容静态 inject 产生的依赖子 fiber。
  - `mountProfileHost`（`src/profile/`，原 dsh-workspace-profile 的 ESM JS 模块）：settings 文档与 Remote 服务**常驻**（关掉半边也要能读配置）；提示词 section、`workspace_subagent`、`/agent` `/perspective`、会话立场存储随开关挂/卸。
  - `mountMultiProjectHost`（`src/multi-project-host.ts`）：`/codex-project/api` 路由、`add_dir`、`/adddir`、沙箱 seam、fs 写入授权、上下文提醒、`workspaceDirs` 服务随开关挂/卸。
- **client 半边**（`src/client/`）：`index.tsx` 常驻注册「管理工作区」菜单注入与对话框，并通过常驻 Remote 读取和定时同步开关状态，动态挂卸客户端入口（右栏「项目文件夹」tab/胶囊、Files 头 `⋯`、两个 `@` 源）；`workspace-dialog.tsx` 是管理工作区的三页签对话框；`profile/index.js` 仅导出公共入口。实现按 tokens/styles、copy、helpers/select、templates、mentions、section/skills/subagents/injection 和 runtime 物理分模块，组件逻辑保持。
- **Remote**：命名空间 `workspaceProfile`；唯一契约源是 `src/profile/remote/invocations.js`。Host 直接派生，构建生成 `typert.remote-client.js`，浏览器打包同一生成产物，禁止手工复制清单。`features`（读）与 `setFeature`（volatile 写、带 revision 围栏）是合并新增的两个方法。
- **多目录 HTTP 权限**：`src/dirs-http.ts` 通过宿主 `connection.requestRejection()` 检查浏览器认证；额外校验 loopback 对端、精确 localhost Host、同 Host/端口 Origin 与跨站 Fetch Metadata。只注册既有路径的精确路由，认证服务缺席时不发布接口。`dirs-api.ts` 只接受登记工作区或已加载会话的 cwd，统一围栏确定授权根；`project-fence.ts` 解析真实目标及未创建文件的现存祖先，文件操作使用检查后的规范路径。`open-directory` 接受 `{ cwd, path }`，同样走 `fenceFor`，只打开可信工作区、加载会话及其授权共享目录中的文件/目录；不能借符号链接打开根外目标。Windows 系统打开拒绝 shell 特殊字符路径。目录选择器只提供认证后的目录浏览，不授予读取文件或系统打开权限。

## 视觉

外部 DSH 工作区提供共同设计规范 `DSH-PLUGIN-DESIGN-SYSTEM-4.0-SIDEBAR.md`（位于工作区根的 `docs/`，不随本独立仓库发布）。对话框按规范骨架组织：Page Title 20/28/500、Header Context 13/18 Secondary、透明 tab 条 + Accent 底部 Indicator（tab 底线即 Header/Content 唯一公共 Divider）、16px 主 Rail、4/8/16/24 节奏；模块开关按用户要求放入插件设置页，使用宿主原生表单。实现和差异记录见本仓库 `docs/fixes/`，外部工作区另维护插件日志。

## 挂载

1. **官方通道**：插件管理页（`plugin_manager`）或 `dsh plugin --profile <name> add <本目录>`。
2. **注意 CLI 版本**：本机 `dsh`（npm-global）是 0.1.7-rc.2，而桌面端运行时是 0.2.0-rc.2；peer 范围 `^0.2.0-rc.1` 会被旧 CLI 判为不兼容。桌面 profile 请用插件管理页（它跑在运行时自己的版本上）。
3. **热加载**：client 改动硬刷新即可；**host 改动（路由、seam、fs、runner）需重启实例**。

## 历史

- `dsh-multi-project`（本包骨架的来源）：上游 [`luoxunhao/dsh-codex-project`](https://github.com/luoxunhao/dsh-codex-project) 的本地分支，MIT 声明保留在 `LICENSE`。
- `dsh-workspace-profile`：`src/profile/` 与 `profiles/`、`perspectives/`、`typert.*.js` 的来源，公开仓 <https://github.com/vansonffff/dsh-workspace-profile>（合并后未再同步）。
