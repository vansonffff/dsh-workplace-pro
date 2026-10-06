# dsh-workplace-pro 仓库规则（AGENTS）

> 本文只含**项目全局开发规则**（面向贡献者与 agent）。项目架构、数据模型、路由、fence 语义、client 结构、四个 tab 与模块开关 → [README.md](README.md)。
> 本包由 `dsh-workspace-profile` + `dsh-multi-project` 合并而来（2026-10），两边的硬约束都在这里，不要只读一半。

---

## 1. 仓库硬约束（必须遵守）

- **禁止修改 DSH 源码**：对官方仓库的检出零写入。需要 DSH 没有的能力时，优先用公开/只读 API 或插件自有路由；确实做不到，先向用户说明取舍。
- **代码改动必须走 PR**：非文档改动在 `feat/*` / `fix/*` 分支开发，review 合并后进 main；**仅纯文档改动**（README / AGENTS.md / docs/）允许直推 main。
- **挂载只走 `cordis.patch.yml` + profile 机制**（或插件管理页），插件作为独立包被 profile 引用，不反向侵入 DSH。
- **client 纯度门**：client bundle 只能 value-import 平台模块白名单（`tsdown.config.ts` 的 `CLIENT_EXTERNALS`）；与其他插件的运行时交互一律走 cordis 服务方法调用。
- **browser bundle 无 `node:path`**：路径字符串运算必须放 `src/client/paths.ts`，不许 import node 内置。
- **侧边栏走产品自己的**：注册**标签类型**（`ctx.sidebarRightTabs.register`）+ 该类型派发的 body（keyed `sidebar.right.pane.tab` 槽），导航走 `ctx.sidebarRight`；每个 slot body 必须套 `guarded()` 错误边界。
- **fence 只改一处**：所有项目文件操作路由共用 `dirs-api.ts` 的 `fenceFor`；不要另写一份 roots 推导。
- **两个半边互不越界**：profile 半边不得直接读 multiProject 的存储，只经 `ctx.workspaceDirs` 服务；multiProject 半边不得读工作区策略文档。

### 1.1 包身份 ≠ 对外契约（改名时）

| 类别 | 取值 | 改名时 |
|---|---|---|
| **包身份** | `package.json` 的 `name`、`src/index.ts` 的 `name`、`tsdown.config.ts` banner 的注册 id、`cordis.patch.yml` 的 row `id`/`name`、`PLUGIN_NAME`、`TAG_ID`、日志前缀、`PROJECT_TYPE_ID` | **跟着新包名走** |
| **对外契约** | `/codex-project/api`、`~/.dsh-codex-project/dirs.db`、`DSH_CODEX_PROJECT_CONFIG`、tab kind `codex-project:project`、`@` 源名 `codex-project:file` / `workspace-subagents`、服务名 `workspaceDirs`、工具名 `add_dir`/`workspace_subagent`、命令 `/adddir` `/agent` `/perspective`、remote 命名空间 `workspaceProfile`、systemPrompt section id、`workspace_profile_session`、`codex-project-run: `、`plugin:dsh-multi-project` 消息 source kind | **一律不动** |
| **内部实现细节** | `data-dsh-codex-project-*` DOM 属性、`dsh-cxp-` / `wsp7k_` CSS 前缀、内部模块布局 | 不动（改它们只有 churn） |

`tests/plugin-shape.spec.ts`、`tests/dirs-api.spec.ts` 的 `plugin` 字段、`test/manifest.test.js` 断言的是**包身份**，改名时必须同步。

**settings 命名空间随行 id 走**：`dsh-settings` 用 `ns = entry.options.id`。行 id 改了，命名空间就改了，存量 document 必须随装机迁移（`config.document` 搬到新行，逐字节校验）——这是合并时踩过的一条真规则，不是理论。

### 1.2 host 半边**绝不按值 import 宿主的类**

插件经 profile 的 `link:` 被引用，Node 把软链接解析成真实路径，插件内部的裸 import 从**插件自己的 `node_modules`** 解析 → 与宿主**两份拷贝、两个类**。宿主跨边界用 `instanceof` 做判断时（`dsh-tool-fs` 的 `mapError` 只在自家 `FsError` 上补沙箱标记与升级提示），插件自造的错误会**静默丢掉「申请一次审批」入口**。

**规矩**：host 半边要与宿主交互，走 **Cordis 服务**（`ctx.*`）或**运行时取到的实例**（包装现有 `ctx.fs`、让**核心** fence 产生拒绝错误），不要 import 宿主的类。多根写入授权就是按这条做的（`src/fs-patch.ts` 包装实例、只决定核心看到的 policy）。

### 1.3 子功能开关是 volatile 行配置（合并的关键机制）

- `features.profile` / `features.multiProject` 在 `Config` 里标 `.volatile()`：改值**不重挂载 fiber**，loader 发 `loader/volatile-update`，合并入口做 diff 后挂/卸整个半边。
- **volatile 字段解析出来是 ref**（`{ get() }`），不是布尔值——读的时候必须 `.get()`（见 `volatileLeaf`）。忘了这一步的症状是开关永远读到 `undefined` → 默认全开。
- **Settings 写入面只接受 volatile 路径**（`mutate` 会拒非 volatile 字段），这就是开关必须是 volatile 的第二个理由。
- 关掉一个半边**只撤注册，不碰数据**：把这条写进任何新加的 seam 里。

---

## 2. 构建与验证

> **跑门禁要看退出码，别用 `| tail` / `| grep` 把失败洗掉。**

```bash
pnpm typecheck          # tsc --noEmit
pnpm test               # vitest run（tests/**/*.spec.ts[x]）
pnpm test:profile       # node --test "test/*.test.js"（profile 半边的原套件）
pnpm build              # tsc(types) + tsdown（host ESM + client CJS + runner）
```

- **产物**：`lib/index.js`（host，两个半边 + 打包进去的 `src/profile/**`）、`lib/runner.js`、`lib/client.js`（浏览器 bundle，注册 id `dsh-workplace-pro`）。**产物入库**——profile 的 `link:` 指向的就是它们。
- **宿主基线**：`@deepseek-ai/dsh-*` peer 与 devDep 当前是 `^0.2.0-rc.1`（桌面端运行时 0.2.0-rc.2）。本机 npm-global 的 `dsh` CLI 是 0.1.7-rc.2，**比运行时旧**，用它安装会被判不兼容——桌面 profile 走插件管理页。
- **本机 `node` 不在 PATH**：用 `/usr/local/bin/node` 跑 `test/` 的 node:test 套件。
- **`tsconfig.build.json` 的 `rootDir` 必须是 `src`**。
- **client 白名单**：`react`、`react/jsx-runtime`、`react-dom`、`react-dom/client`、`cordis`、`@deepseek-ai/dsh-client-ui-slots`、`@deepseek-ai/dsh-client-ui-primitives`。
- **环境性失败**：`pnpm test` 里 `/var` ↔ `/private/var` 规范化的 9 条（context-injection 5 / dirs-api 2 / search-upload 2）在 macOS 上恒红，判据是"同名同数"。
- **profile 半边的 JS 不过 tsc**：`src/profile/**` 是 ESM JS，靠 `src/profile/index.d.ts` 薄 shim 提供类型；改它的导出要同步 shim。

---

## 3. 挂载

1. **官方通道**：插件管理页（`plugin_manager` 工具）或 `dsh plugin --profile <name> add <本目录>`。
2. **本地开发**：`pnpm dsh web --patch <本仓库绝对路径>/cordis.patch.yml`（`cordis.patch.yml` 只插入插件行，不替换任何提供者）。
3. **热加载**：client 改动浏览器硬刷新；**host 改动需重启实例**。

---

## 4. 测试守护

`tests/`（vitest，浏览器组件用 jsdom）：

- `feature-gate.spec.ts` — volatile 开关：默认全开、各自关闭、`loader/volatile-update` 的挂-卸-复挂循环、Config 解析成 ref。
- `client-apply.spec.tsx` — `inject` 数组、菜单挂载与拆卸、tab 类型/body 契约、运行时 context 回归。
- `client-components.spec.tsx` — 菜单注入、四 tab 对话框、目录增删、模块开关（写入用 revision 围栏、被拒时报错不吞）。
- 其余来自 multiProject 半边：`dirs-api`、`project-tab`、`file-reference`、`fs-fence`、`seam-wiring`、`context-injection`、`add-dir`、`workspace-dirs`、`plugin-shape` 等。

`test/`（node:test，profile 半边）：

- `client-panels.test.js` — 原 `client-bundle.test.js`，用 vm 改写 ESM 源加载：断言**永远不会再注册 `settings.section`**、runtime/mention 经 cordis 挂载、对话框模式与自由模式的面板差异、模板与 DICTS 不变量。
- `mention-source.test.js`、`panel-copy.test.js` — 同法移植。
- `manifest.test.js` — 包名/行名/注册 id 三方一致、`lib/` 产物与 exports 对应。
- 其余为 host 侧：policy、settings-store、skill-policy、subagents、matter、integration-plugin（真 Cordis）等。

**新增或删除对外面时**：同步更新各测试里的 fake —— **fake 不得提供真实对象没有的成员**，也不得缺少它有的成员。

---

## 5. 开发规则速查

- **文件不由本插件预览**：树只把路径交给产品的预览标签页。不要再引入自己的预览栈。
- **`import.meta` / node 内置**：只存在于 host 侧。
- **驱动界面做验证时**：用精确的 `aria-label` 或类名，动作后**读回状态**；别用模糊选择器。
- **测量前先复位 UI**，**先量宽度再定布局**（对话框宽度就是实测出来的 720px）。
- **样式表注入**：`document.querySelector` 未命中返回 `null`；热重载时文本不同要替换，否则改样式看不出效果。
