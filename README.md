# dsh-workplace-pro

DeepSeek Harness 的工作区插件：**一个包、两个可开关的半边、一个统一入口**。

它是 2026-10 由两个插件合并而成：

| 来源 | 现在是什么 |
|---|---|
| `dsh-workspace-profile` | **profile 半边** — 工作区组合：Profile / 默认立场 / Skill 策略 / 可复用子代理定义 |
| `dsh-multi-project` | **multiProject 半边** — 多根共享：附加可写目录、`add_dir`、沙箱 seam、fs 写入授权、上下文提醒 |

## 入口与开关

- **唯一的配置入口**：左侧栏工作区行的 `…` → **管理工作区**（对话框）。设置页不再有「工作区」分区。
- **对话框**：横向四个 tab —— `目录`（multiProject 半边）｜`配置`｜`技能`｜`子智能体`（profile 半边）。
- **模块开关**：**插件 → dsh-workplace-pro → 配置**中的两个开关（`多目录` / `工作区配置`），使用宿主 `configForms` 配置服务和原生 Switch 控件。开关是**行配置的 volatile 字段**——写入即生效，不重挂载插件、不重启；被关闭的半边撤出它的全部注册，**已保存的配置不动**。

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
pnpm test:profile       # node --test "test/*.test.js"（profile 半边 327 用例）
pnpm build              # tsc(types) + tsdown（lib/index.js、lib/runner.js、lib/client.js）
```

- **产物入库**：`lib/` 是 profile 用 `link:` 加载的东西本身，不是"发布时再生成"的中间物。
- 门禁要看退出码，别用 `| tail` 把失败洗掉。
- 环境性失败：`pnpm test` 里 `/var` ↔ `/private/var` 规范化的 9 条用例在 macOS 上恒红，判据是"同名同数"，不是零失败。
- 本机 `node` 不在 PATH，用 `/usr/local/bin/node`（`pnpm` 内部已走对）。

## 架构

- 两个独立旧包 `dsh-multi-project` 与 `dsh-workspace-profile` 已弃用，暂不维护。本仓库中的模块是当前实现的维护入口；保留旧服务名、Remote 命名空间和 URL 是为了维持对外契约，不代表依赖或继续维护旧包。
- **host 半边**（`src/index.ts`）：按 `config.features` 挂载两个半边；`loader/volatile-update` 上重读开关并做 diff；监听使用 `global`，以配置对象身份筛选所属实例，兼容静态 inject 产生的依赖子 fiber。
  - `mountProfileHost`（`src/profile/`，原 dsh-workspace-profile 的 ESM JS 模块）：settings 文档与 Remote 服务**常驻**（关掉半边也要能读配置）；提示词 section、`workspace_subagent`、`/agent` `/perspective`、Skill 策略、会话立场存储随开关挂/卸。
  - `mountMultiProjectHost`：`/codex-project/api` 路由、`add_dir`、`/adddir`、沙箱 seam、fs 写入授权、上下文提醒、`workspaceDirs` 服务随开关挂/卸。
- **client 半边**（`src/client/`）：`index.tsx` 常驻注册「管理工作区」菜单注入与对话框，并通过常驻 Remote 读取和定时同步开关状态，动态挂卸客户端入口（右栏「项目文件夹」tab/胶囊、Files 头 `⋯`、两个 `@` 源）；`workspace-dialog.tsx` 是四 tab 对话框；`profile/index.js` 是原 profile 的 `client.js`（去掉 `settings.section` 注册，改为 `mountProfileRuntime` + `mountProfileMentions` + 面板组件）。
- **Remote**：命名空间 `workspaceProfile`；`features`（读）与 `setFeature`（volatile 写、带 revision 围栏）是合并新增的两个方法，host manifest、客户端内联副本与 `typert.remote-client.js` 三处由测试锁一致。
- **多目录 HTTP 权限**：`src/dirs-http.ts` 通过宿主 `connection.requestRejection()` 检查 Host／Origin 与浏览器认证，只注册既有路径的精确路由；认证服务缺席时不发布接口。`dirs-api.ts` 只接受登记工作区或已加载会话的 cwd，统一围栏确定授权根；`project-fence.ts` 解析真实目标及未创建文件的现存祖先，文件操作使用检查后的规范路径。

## 视觉

一律以 `../docs/DSH-PLUGIN-DESIGN-SYSTEM-4.0-SIDEBAR.md` 为准。对话框按规范骨架组织：Page Title 20/28/500、Header Context 13/18 Secondary、透明 tab 条 + Accent 底部 Indicator（tab 底线即 Header/Content 唯一公共 Divider）、16px 主 Rail、4/8/16/24 节奏；模块开关按用户要求放入插件设置页，使用宿主原生表单。与规范的差异逐条记在 `../logs/dsh-workplace-pro.md`。

## 挂载

1. **官方通道**：插件管理页（`plugin_manager`）或 `dsh plugin --profile <name> add <本目录>`。
2. **注意 CLI 版本**：本机 `dsh`（npm-global）是 0.1.7-rc.2，而桌面端运行时是 0.2.0-rc.2；peer 范围 `^0.2.0-rc.1` 会被旧 CLI 判为不兼容。桌面 profile 请用插件管理页（它跑在运行时自己的版本上）。
3. **热加载**：client 改动硬刷新即可；**host 改动（路由、seam、fs、runner）需重启实例**。

## 历史

- `dsh-multi-project`（本包骨架的来源）：上游 [`luoxunhao/dsh-codex-project`](https://github.com/luoxunhao/dsh-codex-project) 的本地分支，MIT 声明保留在 `LICENSE`。
- `dsh-workspace-profile`：`src/profile/` 与 `profiles/`、`perspectives/`、`typert.*.js` 的来源，公开仓 <https://github.com/vansonffff/dsh-workspace-profile>（合并后未再同步）。
