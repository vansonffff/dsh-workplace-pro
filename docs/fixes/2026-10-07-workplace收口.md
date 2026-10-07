# workplace-pro 收口

范围：现有 fix/workplace-files-boundaries 分支，延续 PR #1；不修改弃用插件、宿主源码或用户 profile。

## 结果与依据

1. 默认 TMPDIR 下先复现 Vitest 的 9 条路径失败，再将三个套件的临时根按 realpath 规范化。规范拼写测试使用 `/.`，不假设文件系统大小写不敏感。取消 README/AGENTS 的失败豁免。
2. `src/profile/remote/invocations.js` 是唯一 Remote 契约。Host 直接派生；`scripts/generate-remote.mjs` 生成 `typert.remote-client.js`，浏览器直接打包该产物，不再手写内联清单。契约回归还比较 parameter/result typeSymbol，统一为源中定义的符号。
3. profile 客户端拆为 tokens、select、styles、templates、copy、helpers、mentions、section、skills、subagents、injection、runtime。入口仅保留公共 re-export。与本轮前 HEAD 对照，68 个非 Remote 顶层声明原文逐字一致；没有循环模块依赖，拆分不改组件逻辑。
4. `mountMultiProjectHost()` 移入 `src/multi-project-host.ts`；入口保留 Config、feature diff 与两个模块的装配。
5. CI 固定 Node 24.14.0、pnpm 11.21.0，在 Ubuntu/macOS 运行 frozen 安装、Remote 生成检查、typecheck、Vitest、profile、build、committed 产物检查。`check:generated` 比较 HEAD，包含修改、删除和未跟踪新文件，不只检查已有文件。对 staged 改动也会报错。
6. HTTP 先走宿主认证，再校验 loopback 对端、精确 Host、Origin Host/端口和跨站 Fetch Metadata；无认证服务不挂路由。系统打开从 HTTP 专用分支移入统一 dirsApi，必须携带可信 cwd 并经过 fenceFor，使用真实目标路径；拒绝越界目录、伪造 cwd 和符号链接逃逸。客户端工作区菜单默认 cwd=path，项目树显式传 session cwd。Windows 拒绝 cmd/start 可展开的特殊字符，其他未支持的平台不给出 Windows 命令。
7. README 区分 Host 保存后的同步挂卸、当前窗口重读和其他窗口约 2 秒轮询；关闭不取消已执行请求。删除指向独立仓库外的相对路径，标明设计规范为外部工作区依赖。

## 验证

- 初始默认 Vitest：9 failed / 294 passed / 3 skipped；修正路径后：303 passed / 3 skipped / 0 failure。
- 完成后默认 Vitest：25 files passed，331 passed / 3 skipped / 0 failure；既有平台跳过保留。
- profile：330/330；typecheck、build、git diff --check 通过。
- 新安全用例修复前：11 failed / 28 passed；修复后通过，再扩展对端/Origin/Windows 特殊字符测试。
- Remote 生成器负向对照：篡改产物会退出 1，恢复后通过。
- 桌面 0.2.0-rc.2 的真实 Connection + 新 lib/index.js 隔离 HTTP 探针：匿名401、认证200、外部Origin403、篡改Cookie401、伪造Host403、cross-site403、根外打开403、符号链接打开403、伪造cwd403、缺cwd400、根内不存在目标404。使用新建内存认证夹具，不读取用户凭据，不执行真实系统打开。

本次提供源码、构建和真实 Connection 隔离 HTTP 验证；未重启用户活桌面，也未声称完成 GUI/Windows 真机验收。回滚可撤销本轮收口提交并恢复其 committed lib，不改存储数据。

## 提交与 CI 运行边界

本地提交后重新 build，`check:generated` 通过，确认 committed lib/ 与重建结果无漂移。修改、删除与新增 lib 文件的三个负向对照均退出 1，恢复后通过。

推送被 GitHub 拒绝：现有 OAuth 授权没有写 workflow 所需的 `workflow` scope；已有 SSH 通道也返回 Permission denied (publickey)。因此本轮提交完整保留在本地修复分支，PR #1 尚未收到本轮更新，GitHub CI 尚未运行。需补充当前 GitHub workflow 授权后推送同一分支；不移除 CI 来规避权限要求。

## 版本确定

本轮收口确定为 0.1.1 补丁版本。重新按 frozen lockfile 安装依赖后，typecheck、Vitest 331 passed / 3 skipped / 0 failure、profile 330/330 与 build 均通过，版本更新没有造成 lib 漂移。只推送既有修复分支并更新 PR，不创建 tag/Release。
