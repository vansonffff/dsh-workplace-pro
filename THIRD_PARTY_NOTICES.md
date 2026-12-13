# 第三方代码声明

本包不包含 GPL、AGPL 或非商用许可的第三方代码。下列来源分别为沿用的上游代码、改编的上游代码，以及构建产物中内联的 npm 包；本仓自身代码的许可见 [LICENSE](LICENSE)。

## dsh-codex-project

多目录共享与基础文件读写沿用了 dsh-codex-project 的部分代码。本仓 [LICENSE](LICENSE) 保留上游版权声明原文（`Copyright (c) 2026 dsh-codex-project contributors`），并在其下并列本仓自有版权行；MIT 许可正文未作改动，两方共用同一份文本。

## LegalWork

项目日历的月视图计算（`src/client/project-workbench.tsx` 的 `calendarDays` 与 `moveMonth`）改编自 LegalWork v0.3.22（`59e43b7`）的 `apps/app/src/react-app/domains/calendar/calendar-format.ts`，仅涉及日期网格计算，未沿用其界面与数据模型。

- 上游源码：<https://github.com/eigenweltlabs/legalwork/blob/59e43b70f1ee2fd04a4e9260a56f72fe438e7542/apps/app/src/react-app/domains/calendar/calendar-format.ts>
- 上游许可：MIT License，Copyright (c) 2026 Eigenwelt Labs

```text
MIT License

Copyright (c) 2026 Eigenwelt Labs

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 构建产物中内联的组件

`lib/index.js`（host 半边）内联了下列 npm 包的代码。它们是构建期的 `devDependencies`，不随运行时安装引入。`lib/client.js` 与 `lib/runner.js` 未内联第三方 npm 包。

| 组件 | 构建时解析版本 | 原版权声明 |
| --- | --- | --- |
| `@deepseek-ai/cosmokit` | `1.8.5` | Copyright (c) 2021-present Shigma |
| `@deepseek-ai/schemastery` | `3.18.4` | Copyright (c) 2021-present Shigma |
| `@deepseek-ai/dsh-home-paths` | `0.1.0-rc.8` | Copyright (c) 2026 DeepSeek |
| `@deepseek-ai/dsh-scope` | `0.2.0-rc.1` | Copyright (c) 2026 DeepSeek |
| `@deepseek-ai/dsh-typert-protocol` | `0.2.0-rc.1` | Copyright (c) 2026 DeepSeek |

以上组件均以 MIT 许可分发，许可正文如下。

```text
MIT License

Copyright (c) 2021-present Shigma
Copyright (c) 2026 DeepSeek

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 设计参考（未使用代码）

项目工作台的项目组织与多会话并行交互参考了 [Orca](https://github.com/stablyai/orca) 的产品思路。本包未复制其代码，仓库内也没有 Orca 源代码或派生文件，因此不产生额外的版权声明义务；此处仅记录设计来源。
