# dsh-multi-project 仓库规则（AGENTS）

> 本文只含**项目全局开发规则**（面向贡献者与 agent）。项目架构、数据模型、路由、fence 语义、client 结构等 → [README.md](README.md)。

---

## 1. 仓库硬约束（必须遵守）

- **禁止修改 DSH 源码**：对官方仓库（<https://github.com/deepseek-ai/deepseek-harness>）的检出零写入。需要 DSH 没有的能力时，优先用公开/只读 API 或插件自有路由；确实做不到，先向用户说明取舍，不改 DSH。
- **代码改动必须走 PR**：非文档改动在 `feat/*` / `fix/*` 分支开发，review 合并后进 main；**仅纯文档改动**（README / AGENTS.md / docs/）允许直推 main。
- **挂载只走 `cordis.patch.yml` + profile 机制**，插件作为独立包被 profile 引用，不反向侵入 DSH。
- **client 纯度门**：client bundle 只能 value-import 平台模块白名单（`tsdown.config.ts` 的 `CLIENT_EXTERNALS`）；与其他插件的运行时交互一律走 cordis 服务方法调用，`import type {}` 可共享类型但不产生运行时依赖。
- **browser bundle 无 `node:path`**：路径字符串运算必须放 `src/client/paths.ts`（`basename` / `relativePath` / `resolvePath` / `samePath`），不许 import node 内置。
- **侧边栏走产品自己的**：注册**标签类型**（`ctx.sidebarRightTabs.register`）+ 该类型派发的 body
  （keyed `sidebar.right.pane.tab` 槽），导航走 `ctx.sidebarRight`。不自己实现标签栏、面板、停靠或生命周期，
  也不碰 better-sidebar。每个 slot body 必须套 `guarded()` 错误边界（槽位运行时吞掉 render 异常）。
- **fence 只改一处**：所有项目文件操作路由共用 `dirs-api.ts` 的 `fenceFor`；不要另写一份 roots 推导（否则三处漂移）。

### 1.1 包身份 ≠ 对外契约（改名时）

本包已由 `dsh-codex-project` 改名为 **`dsh-multi-project`**（2026-09-14）。三类名字**分开处理**：

| 类别 | 取值 | 改名时 |
|---|---|---|
| **包身份** | `package.json` 的 `name`、`src/index.ts` 的 `name`、`tsdown.config.ts` banner 的注册 id、`cordis.patch.yml` 的 row `id`/`name`、`PLUGIN_NAME`、`TAG_ID`、日志前缀 | **跟着新包名走** |
| **对外契约** | `/codex-project/api` 路由、`~/.dsh-codex-project/dirs.db` 配置路径、`DSH_CODEX_PROJECT_CONFIG`、tab kind `codex-project:project` | **一律不动**（消费方依赖它们） |
| **内部实现细节** | `data-dsh-codex-project-*` DOM 属性、`dsh-cxp-` CSS 类前缀 | 不动（改它们只有 churn，没有收益） |

`tests/dirs-api.spec.ts` 的 `plugin` 字段与 `tests/plugin-shape.spec.ts` 断言的是**包身份**，改名时必须同步。

### 1.2 host 半边**绝不按值 import 宿主的类**（2026-09-14 实测）

`src/fs.ts` 曾 `import { FsError } from '@deepseek-ai/dsh-fs'` + `extends SandboxedFileSystem`。
**这条路在本机的安装式分发上不成立**，且失败得无声：

1. 插件经 profile 的 `link:` 被引用，Node 把软链接解析成**真实路径**，插件内部的裸 import 因此从
   **插件自己的 `node_modules`** 解析 —— 本机是 `0.1.5-rc.2`，而宿主是 `0.1.5-rc.1`：**两份拷贝、两个类**。
   （`tsdown` 把这些包留作 external，本意是「保持 host 模块身份」，那是源码检出里 pnpm 去重后才成立的假设。）
2. 实测：`new (插件 FsError)('x','FS_SANDBOX_DENIED') instanceof 宿主 FsError === false`。
3. 宿主**跨边界用这个类做判断**：`dsh-tool-fs` 的 `mapError` 只在
   `error instanceof FsError && error.code === 'FS_SANDBOX_DENIED'` 时才补沙箱模式标记与**升级提示**，
   否则原样抛出。→ 插件 fence 的拒绝会**丢掉「申请一次审批」入口**（拦截仍生效，是 fail-closed）。

**规矩**：host 半边要与宿主交互，走 **Cordis 服务**（`ctx.*`）或**运行时取到的实例**
（如包装现有 `ctx.fs`、让**核心** fence 去产生拒绝错误），不要 `import` 宿主的类。

**已按此规矩重做（2026-09-14）**：`cordis.patch.yml` 只插入插件行，**不再替换 fs 提供者**；
多根写入授权改由 `src/fs-patch.ts` 实现 —— 它**包装运行时那个 `ctx.fs` 实例**，
只决定**核心 fence 看到哪个 policy**：

- 目标落在记录某个根之下 → 把 policy 的 `workspaceRoot` 收窄到**那个根**，交给核心 → 核心自己的 fence 放行，
  原子写仍是核心的；
- 其余一切（无记录、单根记录、read-only、目标不在任何根下、任何推导失败）→ **原样透传**调用方的 policy，
  于是**拒绝、错误类、沙箱标记与升级提示全是核心的**。

本模块**自己不构造任何错误、也不抛任何错误**。核心在写前会重新 canonicalize（`checkedTarget`），
所以收窄根本身不会放宽任何东西。共享根的**读**本来就放行，未受影响。

**规矩扩写**：host 半边需要宿主行为时，**包装实例 + 让核心产生结果**，比继承/替换提供者安全得多。
导入宿主的类只有在"源码检出 + pnpm 去重"的前提下才保持身份，安装式分发下不成立。

---

## 2. 构建与验证

> **跑门禁要看退出码，别用 `| tail` / `| grep` 把失败洗掉。** 本会话因此把一次
> `typecheck exit=2` 误当成通过并提交了一个编译不过的提交。要么分开跑、回显
> `$?`，要么先重定向到文件再筛。

```bash
pnpm typecheck          # tsc --noEmit
pnpm test               # vitest run（16 个文件 / 201 用例）
pnpm build              # tsc(types) + tsdown（host ESM + client CJS + runner）
pnpm proto:verify       # 多根 runner 原型实证（Windows ACL，需先 build）
```

- **产物**：`lib/index.js`（host，含多根写入授权 `fs-patch`）、`lib/runner.js`、`lib/client.js`（浏览器 bundle，CJS closure 工厂注册 id `dsh-multi-project`）。**没有 `lib/fs.js`** —— fs 提供者不再被替换，见 §1.2。
- **宿主基线**：`@deepseek-ai/dsh-*` peer 一律 `^0.1.7-rc.1`（验证基线 0.1.7-rc.1）；`@deepseek-ai/cordis` `^4.0.4`（0.1.7-rc.1 的 dsh 包 peer 是 `~4.0.4`，4.0.2 会被 `pnpm peers check` 判为不满足）。**别写回 `^0.1.2-alpha.4` / `^0.1.5-rc.1`**——semver 普通范围不匹配预发布版本，`^0.1.5-rc.1` 也天然拒绝 0.1.7-rc.1（预发布身份不同），peer 范围必须显式写到当前 rc 线上。
- **`dsh-client-ui-primitives` 不声明 `dependencies`**：其 bundle 裸 import `shiki` / `@shikijs/langs/*` / `anser` / `clsx` / `katex` / `mdast-util-*` / `micromark-*`，0.1.7-rc.1 起又多了 `@deepseek-ai/dsh-client-store`、`@deepseek-ai/dsh-util-workspace-path`、`diff`、`simple-icons`。这组包**必须留在 devDependencies**（浏览器用例的 resolve 依赖它们），不得"清理"掉；`dsh-client-store` 自己还裸 import `zustand`、`immer`。升级这个包后先用 `pnpm test` 看三个 `client-*.spec` 是否因 `Failed to resolve import` 整套加载失败。
- **`tsconfig.build.json` 的 `rootDir` 必须是 `src`**：设成 `.` 会让声明落到 `lib/types/src/*`，与 package.json 的 `types` 子路径错位，消费者拿不到类型。
- **client 白名单**：`react`、`react/jsx-runtime`、`react-dom`、`react-dom/client`、`cordis`、`@deepseek-ai/dsh-client-ui-slots`、`@deepseek-ai/dsh-client-ui-primitives`。纯度门插件在 resolve 阶段拒绝任何其他 `@deepseek-ai/*` value import 与 node 内置。
- 白名单改动（加新 `@deepseek-ai` 依赖前）务必确认它在 web shell 的 `PLATFORM_MODULES`（`packages/client/web/src/platform.ts`）共享表里，否则运行时解析失败。

---

## 3. 挂载

1. **官方通道**：`dsh plugin --profile <name> add <pkg>`（协调 `dsh.profile.bundles` 并应用 `cordis.patch.yml`）。
2. **本地开发**：dsh 源码检出根目录 `pnpm dsh web --patch <本仓库绝对路径>/cordis.patch.yml`。**该 patch 只插入插件行**——多根写入授权由 host 半边包装 `ctx.fs` 完成，无需替换提供者（§1.2）。
3. **热加载**：client 改动浏览器硬刷新即可；**host 改动（路由、seam、fs、runner）需重启 `dsh web`**。
4. `pnpm plugin add` 报 `ERR_PNPM_IGNORED_BUILDS` 时，把 `<profile>/pnpm-workspace.yaml` 的 `allowBuilds` 占位符改成布尔值后重跑。

---

## 4. 测试守护

`tests/`（vitest，browser 组件用 jsdom）：

- `dirs-api.spec.ts` — CRUD + 锚定 + 失效根 + 项目解析 + 目录列表（排序/fence 403/跨盘根）+ 读/写/文件字节与下载 disposition。
- `project-tab.spec.tsx` — 无配置回退单根、根行（主/共享/缺失）、懒加载、点击即把路径交给产品预览、右键菜单。
- `file-reference.spec.ts` — @ 引用源注册 / 注入 / 序列化。
- `client-apply.spec.tsx` / `client-components.spec.tsx` — 插件形态、菜单注入、管理弹窗。
- `fs-fence.spec.ts` / `seam-wiring.spec.ts` — 多根 fence 收窄/隔离/自愈、runner 接线。
- `context-injection.spec.ts` — 上下文提醒（文本组成/折叠位置/去重/缺失标注）。
- `add-dir.spec.ts` — add-dir 工具（校验/审批/持久化）。
- `workspace-dirs.spec.ts` — 只读面 `workspaceDirs`（答案形状 / 失效根 / 不建库 / 与 fence 同源），
  以及真实 Cordis 上下文里的提供方—消费方一对（含未挂载时不执行）。
- `plugin-shape.spec.ts` — 插件导出形态。

新增或**删除** `SpacesApi` 的面时，必须同步更新各测试里的 fake —— **fake 不得提供真实对象没有的成员**，
也不得缺少它有的成员，否则 typecheck 会因缺方法/多余属性失败。删除时尤其要全仓搜一遍：
`file-reference.spec.ts` 曾因一个已无调用者的 `list` 假实现而连带 `WorkspaceDirs` 一起悬空。

---

## 5. 开发规则速查

- **文件不在这里预览**：树只把路径交给产品的预览标签页（`openResource(productFileAddress(...))`），
  由产品的注册表按扩展名分派渲染器。**不要再引入自己的预览栈**——它曾经存在，
  带来的是一整套 CodeMirror、一个 1.6 MB 的 client bundle，和一条比产品更弱的渲染路径。
- **`import.meta` / node 内置**：只存在于 host 侧 `src/*.ts`；client 一律用 `paths.ts`。
- **路径比较大小写**：Windows 上 `samePath`/`relativePath`/`isPathUnder`（`containment.ts`）都按平台大小写约定处理；跨盘符返回绝对路径回退。
- **驱动界面做验证时**：别用模糊选择器找按钮（`新标签页` 与 `新建会话` 挨得很近，一次误点就会真的建一个会话）。
  用精确的 `aria-label` 或类名，并在动作后**读回状态**确认到底发生了什么。
