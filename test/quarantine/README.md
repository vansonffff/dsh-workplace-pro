# quarantine — 待步骤 5b 重写的客户端测试

这三个文件针对 dsh-workspace-profile 的独立 `client.js`（`__ModuleLoader__` 工厂文本 + vm 加载）：

- `client-bundle.test.js` — 注册契约 / DICTS / 模板 / 对话框静态树
- `mention-source.test.js` — `@` mention 源
- `panel-copy.test.js` — 面板文案（中文优先、键集一致）

合并后 profile 客户端改住 `src/client/profile/`，settings.section 注册被移除，
这三个文件按新形态重写（步骤 5b），在此之前不随套件运行。
