# dsh-multi-project

> 本包是 [`luoxunhao/dsh-codex-project`](https://github.com/luoxunhao/dsh-codex-project) 的本地分支，已改名为 `dsh-multi-project`。
> **包身份**用新名；**对外契约**（`/codex-project/api`、`~/.dsh-codex-project/`、tab kind `codex-project:*`）保持 `codex-project` 不变 —— 见仓库 `AGENTS.md`。

> **文件不由本插件预览。** 项目树点一行时，打开的是**产品自己的**文件地址
> `dsh-resource://file/session/<sessionId>/<path>`，于是产品的预览标签页拥有读取与渲染器选择，
> 并按扩展名分派到已注册的渲染器：`.docx` → `dsh-office-preview`，`.md` → `dsh-markdown-editor`，
> 其余交给产品自带的图片 / PDF / HTML / 代码查看器。本插件只负责「文件在哪、能不能写」。

**DSH 工作区共享子目录插件** —— 源自 Codex 的项目处理思想：一个工作区可以挂载任意数量的**共享子目录**（可跨盘符），该工作区的 DSH 会话可以像对待自己的工作区一样读写这些目录——全程保持 `workspace-write` 权限，**永远不需要 `danger-full-access`**。

---

## 设计思想

Codex 处理项目时，一个"项目"往往横跨多个目录：主代码库、共享库、文档、数据目录。传统做法要么给模型 full access（危险），要么逐个授权（繁琐）。

本插件的模型是 **Codex 式的项目共享**：

```
一个共享配置（记录）= 一个主根（该工作区自身的 path）+ 任意数量的共享子目录（跨盘符）
命中该配置的会话 → 可读写该配置的全部可写根（主根 ∪ 现存共享子目录）
```

- **单配置模型**：会话的可写集合 = 其 cwd 命中的那一条配置的可写根（无并集、无叠加），行为可预期；
- **单边命中**：会话 cwd（规范路径）== 某条记录的 `path` 即命中该条记录（锚定）；共享子目录里的会话不会仅因该目录出现在别人配置里而命中；
- **不强制注册**：共享子目录可以是裸目录，不必是 DSH 注册的工作区；
- **不升级权限**：仍在 `workspace-write` 权限级内，只是把可写集合从单根扩展为多根（Windows：ACL 受限令牌 + 空间级 SID；macOS：核心 Seatbelt profile 追加 allow 子句）。

## 功能特性

| 能力 | 说明 |
|---|---|
| 共享子目录配置 | 每个工作区可配置任意数量共享子目录（跨盘符、可裸目录） |
| 「管理工作区」弹窗 | 原生工作区「…」菜单注入入口：添加/移除共享子目录 |
| 「项目文件夹」tab | **产品原生右侧栏**里的项目多根目录树（度量按 DSH 插件设计体系 2.0：正文 14/22、Nav Row 30px、行内只放 16px 图标、Search 36px；胶囊图标用原生 `FileTypeIcon kind="folder"` 换成 macOS 蓝）：主根 + 共享子目录（跨盘符），按层懒加载；工具栏只留**搜索 / 刷新 / 添加附加目录**（就在树里把文件夹加成本工作区的共享根，复用页内选择器），其余操作都在行右键菜单——文件行有 用默认程序打开 / 下载 / 引用到对话 / 复制路径，目录行有 用文件管理器打开 / 上传文件到此处 / 上传文件夹到此处 / 引用到对话 / 复制路径 |
| 「打开本地目录」 | 原生「…」菜单注入入口：用系统默认程序打开该工作区路径（插件自有路由，按平台 spawn `open` / `explorer.exe` / `cmd /c start`——不走 workspaces.openPath，避免被 better-sidebar 等插件劫持到侧边栏编辑器） |
| 多根沙箱 runner | 命中配置的会话，shell/subprocess 自动扩到全部可写根：Windows 走受限令牌（`lib/runner.js`），macOS 追加核心 Seatbelt profile 的 allow 子句，Linux 透传核心 |
| 多根 fs fence | 进程内 fs 工具（read/write/edit）同样按配置可写根放行——包装运行时那个 `ctx.fs`，只把核心 fence 看到的 policy 收窄到目标所在的根（`src/fs-patch.ts`），拒绝错误与升级提示仍由核心产生 |
| 会话上下文提醒 | 第一条 user 消息后折叠 `<system-reminder>` 目录清单（注明附加目录与主目录权限一致） |
| 配置 CRUD + 持久化 | `/codex-project/api` JSON 路由，SQLite 存于 `~/.dsh-codex-project/dirs.db` |
| `add_dir` 模型工具 | 模型可通过工具请求添加目录（用户确认后生效）——工具名下划线，与 dsh 模型工具命名一致 |
| `/adddir` 指令 | 人类在 composer 输入 `/adddir` → 弹系统目录选择框，把选中目录加入当前会话工作区（对应模型工具 `add_dir`） |
| `workspaceDirs` 服务 | 只读地把「这个工作区覆盖哪些目录」交给兄弟插件（`ctx.provide`，随插件行撤销）；根集合与 fence 共用同一处推导，消费方按可选依赖使用 |

## 架构总览

```
┌─────────────────────────── DSH web ───────────────────────────────────┐
│  (client half)                                                        │
│  侧边栏工作区「…」菜单 ──注入「打开本地目录」+「管理工作区」──▶ 本地动作/弹窗  │
│        │ fetch()                                                      │
│        ▼                                                              │
│  /codex-project/api  (CRUD + 项目目录树，loopback 守卫)                │
└───────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌───────────────────────────────────────────────────────────────────────┐
│  (host half)  四个独立钩子，共用命中判定 matchingWorkspace              │
│                                                                       │
│  ① ctx.webServer.register    ─── HTTP 路由（CRUD / 文件读写）         │
│  ② ctx.on('agent/pre-step')  ─── 折叠 <system-reminder> 目录清单     │
│  ③ ctx.tools.register        ─── add_dir 模型工具                    │
│  ④ sandbox.confine wrap      ─── 多根沙箱：Windows 走 lib/runner.js， │
│                                  macOS 追加核心 Seatbelt profile      │
│                                                                       │
│  ⑤ 包装运行时那个 ctx.fs                                              │
│     └── src/fs-patch.ts 多根 fence：只收窄核心 fence 看到的 policy    │
│         （不替换 fs 提供者，拒绝错误由核心产生）                      │
│                                                                       │
│  ⑥ ctx.commands.register     ─── /adddir 指令（原生目录选择器）      │
│                                                                       │
│  配置外 / 单根 / 无 cwd 的会话 → 四个钩子全部纯透传（零影响）         │
└───────────────────────────────────────────────────────────────────────┘
```

## 工作原理

本插件通过 Cordis（DSH 的 IoC 框架）提供的四个钩子切入 DSH 的运行循环，不侵入 DSH 源码。

### 1. HTTP 路由 — client/host 之间的桥梁

```ts
ctx.webServer.register({ kind: 'prefix', path: '/codex-project/api', handler: ... })
```

DSH 启动时，插件把 `/codex-project/api/*` 路由挂到宿主 HTTP 服务器上。client 的 `api.ts` 通过 `fetch()` 调用这些路由，host 侧处理后返回 JSON。配置 CRUD、文件读写、目录列表全部走这条路。

### 2. `agent/pre-step` 事件 — 折叠上下文提醒

```ts
ctx.on('agent/pre-step', async ({ agent, messages }, next) => {
  const decision = await next()
  return foldWorkspaceContext(decision, messages, agent.session)
})
```

DSH 的 agent 循环是：**收消息 → pre-step 事件链 → 模型推理 → 工具执行 → 输出**。`agent/pre-step` 是推理前的最后一道关卡。

插件在这里计算当前会话的共享目录清单，生成 `<system-reminder>` 消息插入模型上下文。提醒只在附加目录集合变化时重新折叠：新会话首次播种一次，`add_dir` 工具 / `/adddir` 指令 / 管理弹窗改动目录后才在下一轮重新注入，目录未变时跨轮不重复叠加。提醒列出主目录与附加目录，并注明**附加目录与主目录权限一致**——它们处在同一个 workspace-write 边界下（插件在每个存活根上授予工作区级 SID，附加目录绝不超出主根权限），模型可统一对待。

### 3. `ctx.tools.register()` — 注册 add_dir 模型工具

```ts
ctx.tools.register(defineAddDirTool(deps))
```

注册后模型在推理时可以看到 `add_dir` 工具的 schema，并主动调用它添加新目录。工具名下划线 `add_dir` 与 dsh 模型工具命名一致。执行流程：

```
模型调用 add_dir(path)
  → 插件通过 ctx.approval.request() 请求用户确认
  → 用户批准 → 写入 SQLite（`dirs.db`）
  → 目录立即进入可写集合（无状态重校验）
```

#### `/adddir` 指令（用户侧）

模型工具 `add_dir` 的**用户侧镜像**：在 composer 里输入 `/adddir` 并回车，会弹出一个系统原生目录选择框（宿主 `ctx.directoryPicker` 的 native 能力）。选中某文件夹后，它会直接加入**当前会话所属工作区**的附加可写目录——因为是用户主动明确选择，所以**不再弹确认框**。命令只在宿主组合了 native directory picker 时注册；未组合（如纯 browse/远程后端）时命令不注册，插件其余功能不受影响。

```
用户输入 /adddir
  → 宿主弹原生目录选择框
  → 选中目录 → 写入当前会话工作区的 SQLite（`dirs.db`）
  → 目录立即进入可写集合
```

### 4. `sandbox.confine` 包装 — 劫持进程沙箱

```ts
const original = sandbox.confine
sandbox.confine = (argv, policy) => {
  // 非 workspace-write / 无匹配记录 / 单根 → 透传原逻辑（与 DSH 原生逐位一致）
  // Windows + 多根 → 返回插件 runner.js 的 ConfinedArgv
  //   { argv: [node, runner.js, --bind root1, --bind root2, --, ...原命令], ... }
  // macOS + 多根 → 先取核心自己的 ConfinedArgv，再往它的 Seatbelt profile
  //   末尾追加一条 (allow file-write* (subpath …))
}
```

DSH 在执行 shell 命令时调用 `sandbox.confine(argv, policy)` 决定如何隔离进程。插件 wrap 了这个方法：**无共享目录时行为与 DSH 原生完全一致**；有多根时按平台用**核心已有的机制**把可写集合扩到每个存活根：

| 平台 | 机制 | 结果 |
|---|---|---|
| Windows | 路由到插件 `runner.js`：受限令牌 + 每个根的 workspace SID Write ACE（`enforcement: 'partial'`） | shell 可写 |
| macOS | 取核心的 `ConfinedArgv`，把 `(allow file-write* (subpath …))` **追加**到核心已生成的 Seatbelt profile 末尾（SBPL 后规则覆盖先规则） | shell 可写 |
| Linux | 透传核心逻辑（bwrap mount / Landlock 授权由核心按 policy 生成，插件无法在不重述他人 profile 的前提下加根） | shell 不可写；`ctx.fs` 与文件工具可写 |

macOS 分支只**追加**、不重述：profile 文本从核心产出的 argv 里读出来（形状不符即原样透传），因此核心改基础规则时会自动继承。追加的根必须与核心 `writableRoots` 一样是**规范化路径**——macOS 上 `tmpdir()` 位于 `/var` → `/private/var` 符号链接之后，Seatbelt 匹配真实 vnode 路径，未规范化的写法会被静默拒绝（实测见 `tests/seatbelt-grant.spec.ts` 的内核用例）。

### 5. `ctx.provide('workspaceDirs')` — 只读地把目录集合交给兄弟插件

```ts
ctx.provide('workspaceDirs', {
  dirsFor(workspaceId) // → { dirs: string[], missingDirs: string[] } | undefined
})
```

记录集是本插件自己的 SQLite 存储，根集合的推导也只应存在一处（AGENTS.md「fence 只改一处」）。因此把推导**发布成 Cordis 服务**，而不是让每个需要知道"这个工作区覆盖哪些目录"的插件各读一次库：读库的那份会静默漂移，并且在存储位置变化或设置了 `DSH_CODEX_PROJECT_CONFIG` 时直接失效。

| 约定 | 取值 | 理由 |
|---|---|---|
| 服务名 | `workspaceDirs` | 与 `workspaceRegistry` 同一命名层级：说的是"工作区的目录"，不是"本插件的状态" |
| 方法 | `dirsFor(workspaceId)` | 按工作区 id 查，不按路径——路径匹配是 fence 的事，调用方手里是 id |
| 返回 | **只含附加目录** | 主根以工作区注册表为准；这里再回一份会产生两个答案，工作区被重新指向后二者会不一致 |
| `undefined` vs `{dirs: []}` | 分开 | "没有记录"与"声明了但没有附加目录"是两件事，合并后调用方分不清未配置与配置为空 |
| 失效根 | 进 `missingDirs`，不丢 | "原来放案件的那个目录没了"是调用方可能要展示的事实 |
| 写操作 | 无 | 只读面：增删仍走 `/codex-project/api` 与 `add_dir` |
| 读是否建库 | **不建** | `loadWorkspaceDirs()` 会创建库文件和父目录——写路径如此正确，查一次配置不该如此 |
| 生命周期 | 随插件行 | `ctx.provide` 绑定当前 fiber，卸载即撤销 |

消费方按可选依赖使用：`ctx.inject(['workspaceDirs'], …)` 在未挂载本插件时**回调永不执行**，于是对方退化成"单目录工作区"，而不是拒绝激活。首个消费方是 `dsh-workspace-profile`：它用这个集合去找可能位于附加目录里的 CaseBench `matter.yaml`。

### 数据流全景

```
用户在 GUI 输入命令
  ↓
DSH agent 循环启动
  ↓
pre-step 事件触发 → 插件折叠 <system-reminder>（钩子 2）
  ↓
模型推理（已看到共享目录清单）
  ↓
模型决定执行 shell 命令
  ↓
sandbox.confine → 插件 wrap 决定路由（钩子 4）
  ↓
  ├─ 无共享目录 → 核心 runner（单根 workspace-write）
  └─ 有多根共享目录 → 插件 runner.js（多根受限令牌 + SID）
  ↓
子进程执行，fs 操作经过 ctx.fs（插件的 CodexProjectFileSystem）
  ↓
fs fence 按可写根集合放行/拒绝（与 runner 共用同一命中判定）
```

## 安全模型

- **权限不升级**：多根 runner 仍是 `workspace-write` 受限令牌（拒绝列表 + 空间级 SID 写授权），只是 Write ACE 覆盖配置的可写根；
- **空间级 SID**：每条配置一个专属 SID（`config 目录 + workspace id` 摘要）——核心单根会话的 SID 无法沿着共享目录的 ACE 进入其他根，空间会话的令牌也无法使用别的根的 ACE；
- **失败契约**：runner 任何失败输出 `codex-project-run: <detail>` 并以 127 退出，绝不以非受限方式 spawn 子进程；
- **失效根收窄（narrowing）**：配置里某个共享子目录事后被删除（被动失效）时，可写集合收窄到**现存根**——死根本身物理上已不可写，其存在性失败不阻塞其余根，也不影响任何无关会话；上下文提醒给死根加 `(⚠ directory missing)` 标注，host 日志对每个空间首次 warn 一次、之后 debug；root 目录恢复后无需重启或改配置即可重新进入可写集合（无状态重校验）；
- **权限提示不升级**：上下文提醒说明附加目录与主目录权限一致——即所有根共享同一个 `workspace-write` 边界，绝不暗示高于该边界（如 full access）。`[sandbox: …]` 拒绝标记不变；实际读写仍以沙箱实测为准。

### 已知边界（设计取舍）

- **重叠根歧义**：同一目录同时是两条记录的 `path` 时，cwd 落在该目录的会话匹配**配置文件中靠前的那条**（可写集合随配置顺序漂移）。建议共享子目录互不重叠；
- **standing ACE 常驻**：runner 在每个根上物化的空间 SID Write ACE 是常驻的（跨会话复用缓存，dispose 只回收私有 temp）。删除配置不会回收已打上的 ACE（孤立 ACE 无令牌携带，无害但会累积）；
- **无只读共享**：所有根都授予读写——想"只读共享"（如只允许读 DSH 源码树）需要后续特性；
- **提醒不重注入**：每会话一次性；恢复的会话若已有相同提醒不再折叠（带着旧文案恢复的会话会在下一条 user 消息后折叠进当前文案）；
- **增删仍校验存在性**：通过 API 保存的共享子目录要求存在（主动操作 fail loud）；只有目录事后消失的被动失效会被收窄，不阻塞其余根。

## 配置文件

默认存于 SQLite `~/.dsh-codex-project/dirs.db`（环境变量 `DSH_CODEX_PROJECT_CONFIG` 可覆盖），由 Node 内置 `node:sqlite` 驱动——无需额外原生依赖，写操作为单事务整表替换，不依赖「临时文件 + rename」原子写（后者在 Windows 目标被占用/查杀时会报 `EPERM`）。一张 `workspaces` 表，一行一个工作区，逻辑模型：

```json
{
  "workspaces": {
    "<workspaceId>": {
      "path": "主根（该工作区自身的路径）",
      "dirs": ["共享子目录1", "共享子目录2"]
    }
  }
}
```

- `path` 恒为该工作区自己的主根（锚定，记录键即工作区 id）；`dirs` 为额外可写目录；
- 缺省/空库 = 无配置 = 纯透传；
- **失效根不自动清理**：目录消失不会改写配置（对齐 DSH 核心"被动失效保留记录、降级显示"策略）；通过「管理工作区」弹窗或 API 显式移除。

## HTTP API

`/codex-project/api` 前缀（loopback Host 守卫），全部 JSON：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/ping` | 挂载冒烟 |
| GET | `/dirs?workspaceId=<id>` | 某工作区的共享子目录列表（无记录返回空数组；只有未知 id 才 404） |
| PUT | `/dirs` | 替换某工作区的共享子目录（`{ workspaceId, dirs }`）；首次添加自动锚定该工作区 |
| GET | `/project?cwd=<path>` | cwd 命中的项目：`{ path, dirs, missingDirs }` 或 `null`（无项目配置） |
| GET | `/list?cwd=<path>&path=<abs>` | 列一个项目根目录层级（fence 到项目可写根，越界 403） |
| GET | `/read?cwd=<path>&path=<abs>` | 文本读取，上限 4MB，超出返回 `truncated: true` |
| POST | `/write` | 保存文本（`{ cwd, path, content }`），fence，自动建父目录 |
| GET | `/file?cwd=<path>&path=<abs>` | 原始字节（图片/PDF/二进制）；`&download=1` → attachment disposition |
| POST | `/open-directory` | 把一条存在的绝对路径交给系统打开：文件 → 默认程序，目录 → 文件管理器。路由名保留以兼容既有调用方（插件自有路由） |

错误：400 非法输入、403 项目根之外（fence）、404 未知工作区、405 未知方法/路由。

## 安装

**前置**：已装好 DSH（`dsh web` 能正常运行），Node.js ≥ 22.5、pnpm ≥ 10。

本插件当前基线为 **DSH 0.2.0-rc.1**：peer、运行依赖和开发依赖均已迁至该版本；桌面端的组件显示“运行中”，项目文件夹及 `/codex-project/api/ping` 已实测。旧版 0.1.7 的迁移记录见下方历史章节。

```sh
dsh plugin --profile web add dsh-multi-project
```

装完**硬刷新浏览器**（Cmd/Ctrl+Shift+R）即可看到「项目文件夹」入口——右上角 guide 选择页里的一个胶囊，以及原生 Files tab 头部刷新按钮旁的 `⋯` 下拉。client 改动无需重启 DSH；host 改动需重启。

<details>
<summary><b>本地开发</b></summary>

```sh
git clone <repo-url> && cd dsh-multi-project
pnpm install && pnpm build
dsh plugin --profile web add <本仓库绝对路径>
```

也可用 `dev.patch.yml` 挂载（无需 install 进 profile）：

```sh
dsh --profile web --patch <本仓库绝对路径>/dev.patch.yml
```

client 改动浏览器硬刷新即可；host 改动（路由、seam、fs、runner）需重启 `dsh web`。

</details>

<details>
<summary><b>常见问题</b></summary>

| 现象 | 原因与解决 |
|---|---|
| 报 `Ignored build scripts` | pnpm 拦截构建脚本。在 profile 目录下跑 `pnpm approve-builds --all`。 |
| 报 `minimum release age` | 版本发布不足 24 小时。等 24h 或重跑一次。 |
| 报「找不到 profile 目录」 | 先跑一次 `dsh web`，让它初始化 profile。 |
| 「项目文件夹」tab 不出现 | 该 tab 注册在**产品原生右侧栏**（`ctx.sidebarRightTabs`）。先确认插件已启用（设置 → 插件），再硬刷新页面（旧页面不会卸载已注册的类型）。 |
| Windows 下终端/runner 异常 | 确认 `@deepseek-ai/dsh-sandbox-windows-acl` 已正确安装（koffi 需构建脚本）。 |

</details>

## 开发

```bash
pnpm typecheck          # 类型检查（tsc --noEmit）
pnpm test               # 单元测试（vitest，18 个文件；11 个失败是本机环境的既有基线）
pnpm build              # 构建 lib/（tsc types + tsdown：host ESM + client CJS + runner）
pnpm proto:verify       # 多根 runner 原型实证（Windows ACL，需先 build）
```

**架构约束**：

- client bundle 禁止 value-import 其他插件的运行时符号（纯度门）；与 DSH 源码的集成只走公开/只读 API；
- browser bundle 无 `node:path`——路径运算放 `src/client/paths.ts`；
- 「项目文件夹」tab 走**产品原生右侧栏**：`ctx.sidebarRightTabs.register` 注册类型 + keyed `sidebar.right.pane.tab` 槽注册 body，导航 `ctx.sidebarRight.openResource`。不自己实现标签栏/面板/生命周期，也不碰 better-sidebar；
- fence 只改一处：复用 `dirs-api.ts` 的 `fenceFor`，不要另写一份 roots 推导。

## 宿主版本基线（0.2.0-rc.1）

当前 peer 与锁文件均使用 `0.2.0-rc.1`。在该版本下，`pnpm typecheck`、`pnpm build` 通过；桌面端冷启动后项目文件夹可见，`/codex-project/api/ping` 返回成功。`pnpm test` 为 209 通过、9 失败、3 跳过，9 个失败均是既有 macOS `/var` 与 `/private/var` 路径差异。Windows 专用的 `proto:verify` 无法在本机 macOS 完成。

### 历史：0.1.7-rc.1 迁移

| 项 | 值 |
|---|---|
| peer 范围 | `@deepseek-ai/dsh-*` 一律 `^0.1.7-rc.1` |
| 验证基线 | **DSH 0.1.7-rc.1**（`pnpm typecheck` / `pnpm build` 绿；`pnpm test` 232 通过 / 11 失败 / 3 跳过，失败集与 2026-09-14 记录的环境基线逐条同名，见 `logs/dsh-multi-project.md`） |
| `@deepseek-ai/cordis` | `^4.0.4`（0.1.7-rc.1 的 dsh 包 peer 为 `~4.0.4`；4.0.2 会让 `pnpm peers check` 报 unmet peer） |

**升级时必须知道的坑**（0.1.7-rc.1 迁移实测）：

1. **预发布范围不跨 rc 线**。`^0.1.2-alpha.4` 拒绝 `0.1.5-rc.1`，`^0.1.5-rc.1` 同样拒绝 `0.1.7-rc.1`——semver 普通范围不匹配预发布版本，peer 必须显式写到当前 rc 线。
2. **`dsh-client-ui-primitives` 不声明 `dependencies`**，其 bundle 裸 import `shiki` / `@shikijs/langs/*` / `anser` / `clsx` / `katex` / `mdast-util-*` / `micromark-*`；0.1.7-rc.1 又加了 `@deepseek-ai/dsh-client-store`、`@deepseek-ai/dsh-util-workspace-path`、`diff`、`simple-icons`，而 `dsh-client-store` 自己还裸 import `zustand`、`immer`。这些**必须由消费者提升进 `devDependencies`**，否则 vitest 的 browser 用例整套加载失败（`Failed to resolve import`），表现为「测试文件数从 19 掉到 16」而不是某条断言红。**这组 devDependencies 不得回退。**
3. **图标改名**：`dsh-client-ui-primitives` 的 `<Glyph>16` 变成 `<Glyph>Regular` / `<Glyph>Medium`（1px / 1.3px 描边），尺寸改由 `size` prop 给。产品自己一律用 `Regular`，本插件照抄。
4. **`source.kind: 'plugin'` 已废止且会被拒绝**：0.1.7-rc.1 的 V4 会话格式要求消息来源是「生产者自有 kind」（非空、且不等于 `plugin`），`dsh-session-persistence-jsonl` 在解码每一行时执行该准入。本插件注入的提醒因此改用 `plugin:dsh-multi-project`（＝ V3→V4 转换给旧包装器分配的 kind），**绝不可写回 `{ kind: 'plugin', plugin }`**——那会让带该提醒的整个会话无法还原，界面表现就是「旧会话点开是空白页」。

> client bundle 的产物名与注册 id 必须等于 loader 行的 `name`（`dsh-multi-project`）；tab 类型 id（`codex-project:project`）与路由前缀（`/codex-project/api`）是**对外契约**，改名时不动。文件不在插件里预览：树只把路径交给产品的预览标签页（`openResource(dsh-resource://file/session/<sid>/<path>)`），由产品注册表按扩展名分派渲染器。

## 测试

`tests/`（vitest，browser 组件用 jsdom）：

- `dirs-api.spec.ts` — CRUD + 锚定 + 失效根 + 项目解析 + 目录列表（排序/fence 403/跨盘根）+ 读/写/文件字节与下载 disposition
- `project-tab.spec.tsx` — 无配置回退单根、根行（主/共享/缺失）、懒加载、点击即把路径交给产品预览、右键菜单
- `file-reference.spec.ts` — @ 引用源注册 / 注入 / 序列化
- `client-apply.spec.tsx` / `client-components.spec.tsx` — 插件形态、菜单注入、管理弹窗
- `fs-fence.spec.ts` / `seam-wiring.spec.ts` — 多根 fence 收窄/隔离/自愈、多根沙箱接线（Windows runner / macOS profile 追加 / 其余透传）
- `seatbelt-grant.spec.ts` — macOS 授权的纯变换（含负向对照）+ **真内核**实证：同一 profile 下未授权的写入被 Seatbelt 拒绝（`Operation not permitted`），追加规范化根后同一写入成功。**内核用例需要一个不在沙箱里的测试进程**：被沙箱包住的进程不能再套一层 Seatbelt（内核报 `sandbox_apply: Operation not permitted`），此时该用例**可见地跳过**并打印原始证据，其余原因仍然报错；从普通终端跑 `pnpm test` 才会真正执行它
- `context-injection.spec.ts` — 上下文提醒（文本组成/折叠位置/去重/缺失标注）
- `add-dir.spec.ts` / `adddir-command.spec.ts` — add_dir 模型工具（校验/审批/持久化）与 /adddir 指令
- `dirs-store-write.spec.ts` — SQLite 单事务整表替换
- `open-path.spec.ts` / `pick-browse.spec.ts` — 打开路径路由（校验 + 各平台命令矩阵）、跨盘符目录选择器
- `search-upload.spec.ts` — 目录树搜索与上传
- `client-api.spec.ts` / `plugin-shape.spec.ts` — client API 面、插件导出形态
- `workspace-dirs.spec.ts` — 只读面 `workspaceDirs`：答案形状（只含附加目录）、失效根上报、不建库、与 fence 同源推导，外加**真实 Cordis 上下文**里两个插件的一问一答（提供方 `provideWorkspaceDirs` + 按 `inject: ['workspaceDirs']` 书写的消费方），以及未挂载提供方时消费方不执行的那一半

新增 API 面（如 `SpacesApi` 加方法）时，记得同步更新各测试里的 fake，否则 typecheck 会因缺方法失败。
