window.__ModuleLoader__.load({
	id: "dsh-workplace-pro",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives_client = require("@deepseek-ai/dsh-client-ui-primitives/client");
		let react_jsx_runtime = require("react/jsx-runtime");
		let react_dom = require("react-dom");
		let react_dom_client = require("react-dom/client");
		//#region src/client/project-cases.ts
		/** 仅在工作台挂载成功后发布。组件和远程实现由 CaseBench 自己持有。 */
		function caseViews() {
			let current;
			const listeners = /* @__PURE__ */ new Set();
			const notify = () => {
				for (const listener of listeners) listener();
			};
			return {
				version: 1,
				attach(view) {
					if (current) throw new Error("案件视图已挂载");
					current = view;
					notify();
					return () => {
						if (current === view) {
							current = void 0;
							notify();
						}
					};
				},
				subscribe(listener) {
					listeners.add(listener);
					return () => {
						listeners.delete(listener);
					};
				},
				snapshot: () => current
			};
		}
		const empty = caseViews();
		function useCaseView(store = empty) {
			return (0, react.useSyncExternalStore)(store.subscribe, store.snapshot, store.snapshot);
		}
		//#endregion
		//#region src/client/paths.ts
		/**
		* Client-side path helpers for the codex-project UI. The browser bundle can
		* never import `node:path`, so the few string operations the tree, the file
		* panel, and the '@' source need live here (display names + Windows-safe
		* equality).
		* @module dsh-workplace-pro/client/paths
		*/
		/** The trailing path segment of an absolute or relative path (no node:path). */
		function basename(path) {
			const parts = path.split(/[\\/]+/).filter((part) => part !== "");
			return parts[parts.length - 1] ?? path;
		}
		/** Strip trailing separators for comparison. */
		function trimmed(path) {
			return path.replace(/[\\/]+$/, "");
		}
		/**
		* Whether two absolute paths address the same directory, per the host
		* platform's case convention (Windows paths compare case-insensitively).
		*/
		function samePath(a, b) {
			const x = trimmed(a);
			const y = trimmed(b);
			return typeof navigator !== "undefined" && (/windows/i.test(navigator.userAgent) || /win/i.test(navigator.platform)) ? x.toLowerCase() === y.toLowerCase() : x === y;
		}
		/** Whether an absolute path is a descendant of the given directory. */
		function isPathInside(root, path) {
			const windows = /^[a-z]:[\\/]|^\\\\/i.test(root);
			const normalize = (value) => (windows ? value.replace(/\\/g, "/") : value).replace(/\/+$/, "");
			const parent = normalize(root);
			const child = normalize(path);
			return child[parent.length] === "/" && samePath(parent, child.slice(0, parent.length));
		}
		/**
		* A slash-joined, `..`-normalized path from `from` to `target` (no node:path).
		* Cross-drive (no common prefix, e.g. `C:\…` vs `D:\…`) or unrelated paths
		* return `target` unchanged — the caller falls back to the absolute form.
		*/
		function relativePath(from, target) {
			const a = trimmed(from).split(/[\\/]+/).filter((part) => part !== "");
			const b = trimmed(target).split(/[\\/]+/).filter((part) => part !== "");
			const lower = (part) => part.toLowerCase();
			let i = 0;
			while (i < a.length && i < b.length && lower(a[i]) === lower(b[i])) i += 1;
			if (i === 0) return target;
			const up = a.length - i;
			return [...Array(up).fill(".."), ...b.slice(i)].join("/");
		}
		/** Matches a Windows drive prefix or a rooted (UNC/slash) path. */
		const ABS_RE = /^([a-zA-Z]:[\\/]|[\\/])/;
		/**
		* Resolve a path-box input against the session cwd into a normalized absolute
		* path (no node:path in the browser bundle). Absolute inputs pass through
		* (drive letter preserved); relative inputs join under the cwd and `..`/`.`
		* are folded. The result need not exist — the host read rejects it.
		*/
		function resolvePath(cwd, input) {
			const text = input.trim().replace(/[\\/]+/g, "/");
			if (text === "") return trimmed(cwd).replace(/[\\/]+/g, "/");
			const joined = ABS_RE.test(text) ? text : `${trimmed(cwd).replace(/[\\/]+/g, "/")}/${text}`;
			const drive = joined.match(/^[a-zA-Z]:/)?.[0] ?? "";
			const parts = [];
			for (const part of joined.slice(drive.length).split("/")) {
				if (part === "" || part === ".") continue;
				if (part === "..") {
					parts.pop();
					continue;
				}
				parts.push(part);
			}
			return `${drive}/${parts.join("/")}`.replace(/\/$/, "");
		}
		//#endregion
		//#region src/client/profile/tokens.js
		const NS = "settings.workspaceProfile";
		const token = (name, fallback) => "var(" + name + ", " + fallback + ")";
		const LABEL_PRIMARY = token("--dsw-alias-label-primary", "#0f1115");
		const LABEL_SECONDARY = token("--dsw-alias-label-secondary", "#61666b");
		const LABEL_TERTIARY = token("--dsw-alias-label-tertiary", "#81858c");
		token("--dsw-alias-border-l3", "#0000001f");
		const BORDER_L2 = token("--dsw-alias-border-l2", "#00000014");
		const BORDER_L4 = token("--dsw-alias-border-l4", "#00000029");
		const HOVER_BG = token("--dsw-alias-interactive-bg-hover", "#0000000a");
		const BG_LAYER_1 = token("--dsw-alias-bg-layer-1", "#ffffff");
		const BG_LAYER_2 = token("--dsw-alias-bg-layer-2", "#f5f6f7");
		const BG_LAYER_3 = token("--dsw-alias-bg-layer-3", "#ffffff");
		const SUCCESS = LABEL_SECONDARY;
		const ERROR = token("--dsw-alias-state-error-primary", "#ec1313");
		const WARN = LABEL_SECONDARY;
		const BRAND = token("--dsw-alias-brand-primary", "#4d6bfe");
		const FONT_SECONDARY = "var(--dsh-content-font-size-secondary, 13px)";
		//#endregion
		//#region src/client/profile/select.js
		function Select({ children, triggerLabel, wrapOptions, value, onChange, disabled, style, className, listClassName, ...props }) {
			const options = react.Children.toArray(children).filter(Boolean);
			const [open, setOpen] = (0, react.useState)(false);
			const trigger = (0, react.useRef)(null);
			const menu = (0, react.useRef)(null);
			const [rect, setRect] = (0, react.useState)(null);
			const selected = options.find((option) => String(option.props.value) === String(value));
			const close = () => {
				setOpen(false);
				trigger.current?.focus({ preventScroll: true });
			};
			const toggle = () => {
				setRect(trigger.current.getBoundingClientRect());
				setOpen(!open);
			};
			(0, react.useEffect)(() => {
				if (disabled) setOpen(false);
			}, [disabled]);
			(0, react.useLayoutEffect)(() => {
				if (!open) return;
				const outside = (event) => {
					if (!trigger.current?.contains(event.target) && !menu.current?.contains(event.target)) setOpen(false);
				};
				document.addEventListener("pointerdown", outside);
				const reposition = (event) => {
					if (event.target !== menu.current) setOpen(false);
				};
				window.addEventListener("resize", reposition);
				window.addEventListener("scroll", reposition, true);
				const active = menu.current?.querySelector("[aria-selected=\"true\"]") || menu.current?.querySelector("[role=\"option\"]");
				active?.focus({ preventScroll: true });
				if (wrapOptions && active && menu.current) menu.current.scrollTop = Math.max(0, active.offsetTop - 8);
				if (menu.current) {
					const menuRect = menu.current.getBoundingClientRect();
					if (wrapOptions) {
						const bottom = window.innerHeight - 8;
						const top = rect.bottom + 4 + menuRect.height <= bottom ? rect.bottom + 4 : Math.max(8, rect.top - menuRect.height - 4);
						menu.current.style.top = top + "px";
						menu.current.style.maxHeight = Math.max(48, Math.min(240, bottom - top)) + "px";
					}
					if (menuRect.right > window.innerWidth - 8) menu.current.style.left = `${Math.max(8, window.innerWidth - menuRect.width - 8)}px`;
				}
				return () => {
					document.removeEventListener("pointerdown", outside);
					window.removeEventListener("resize", reposition);
					window.removeEventListener("scroll", reposition, true);
				};
			}, [open]);
			return (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [(0, react_jsx_runtime.jsxs)("button", {
				...props,
				type: "button",
				disabled,
				ref: trigger,
				className,
				"aria-haspopup": "listbox",
				"aria-expanded": open,
				style: {
					fontSize: FONT_SECONDARY,
					lineHeight: "20px",
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 8,
					borderRadius: 12,
					height: 36,
					paddingLeft: 12,
					paddingRight: 10,
					textAlign: "left",
					cursor: disabled ? "default" : "pointer",
					...style
				},
				onClick: toggle,
				onKeyDown: (event) => {
					if (event.key !== "Enter" && event.key !== " ") return;
					event.preventDefault();
					if (!event.repeat) toggle();
				},
				children: [(0, react_jsx_runtime.jsx)("span", {
					style: {
						flex: 1,
						minWidth: 0,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap"
					},
					children: triggerLabel ?? selected?.props.children ?? value
				}), (0, react_jsx_runtime.jsx)("span", {
					"aria-hidden": true,
					style: {
						width: 16,
						height: 16,
						flex: "none",
						display: "inline-flex",
						alignItems: "center",
						justifyContent: "center",
						opacity: .72
					},
					children: (0, react_jsx_runtime.jsx)("svg", {
						width: 14,
						height: 14,
						viewBox: "0 0 16 16",
						fill: "none",
						stroke: "currentColor",
						strokeWidth: 1.6,
						children: (0, react_jsx_runtime.jsx)("path", {
							d: "M4 6l4 4 4-4",
							strokeLinecap: "round",
							strokeLinejoin: "round"
						})
					})
				})]
			}), open && rect ? (0, react_dom.createPortal)((0, react_jsx_runtime.jsx)("div", {
				ref: menu,
				className: listClassName,
				role: "listbox",
				"aria-label": props["aria-label"] || "选择选项",
				style: {
					fontSize: style?.fontSize ?? "var(--dsh-content-font-size-secondary, 13px)",
					lineHeight: "20px",
					fontFamily: "inherit",
					position: "fixed",
					left: rect.left,
					top: Math.min(rect.bottom + 4, window.innerHeight - Math.min(240, options.length * 36 + 8) - 8),
					minWidth: rect.width,
					width: "max-content",
					maxWidth: Math.max(rect.width, Math.min(360, (window.innerWidth || 1024) - 16)),
					maxHeight: 240,
					overflowY: "auto",
					padding: 4,
					boxSizing: "border-box",
					borderRadius: 12,
					border: "0.5px solid " + BORDER_L2,
					background: BG_LAYER_2,
					color: LABEL_PRIMARY,
					boxShadow: "0 4px 16px #00000020",
					zIndex: 2147483646
				},
				onKeyDown: (event) => {
					if (event.key === "Escape") {
						event.stopPropagation();
						event.preventDefault();
						close();
					}
					if (event.key === "Tab") setOpen(false);
					if ([
						"ArrowDown",
						"ArrowUp",
						"Home",
						"End"
					].includes(event.key)) {
						event.preventDefault();
						const rows = [...menu.current.querySelectorAll("[role=\"option\"]:not(:disabled)")];
						const at = rows.indexOf(document.activeElement);
						rows[event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : (at + (event.key === "ArrowUp" ? -1 : 1) + rows.length) % rows.length]?.focus();
					}
				},
				children: options.map((option) => (0, react.createElement)("button", {
					key: option.key,
					type: "button",
					role: "option",
					className: "wsp7k_selectOption",
					disabled: option.props.disabled,
					title: option.props.title,
					"aria-selected": String(option.props.value) === String(value),
					style: {
						display: "block",
						width: "100%",
						minHeight: 32,
						border: 0,
						borderRadius: 12,
						padding: "4px 10px",
						textAlign: "left",
						font: "inherit",
						color: "inherit",
						whiteSpace: wrapOptions ? "normal" : "nowrap",
						overflowWrap: "anywhere",
						overflow: "hidden",
						textOverflow: "ellipsis",
						background: String(option.props.value) === String(value) ? "var(--dsw-alias-interactive-bg-active, #0000000f)" : "transparent"
					},
					onClick: () => {
						onChange?.({ target: { value: String(option.props.value) } });
						close();
					},
					children: option.props.children
				}))
			}), document.body) : null] });
		}
		//#endregion
		//#region typert.remote-client.js
		const WORKSPACE_PROFILE_PACKAGE = "dsh-workplace-pro";
		const WORKSPACE_PROFILE_NAMESPACE = "workspaceProfile";
		const REMOTE_INVOCATIONS = [
			{
				"method": "snapshot",
				"implementation": "remoteSnapshot",
				"parameters": [],
				"cancellable": true
			},
			{
				"method": "features",
				"implementation": "remoteFeatures",
				"parameters": [],
				"cancellable": true
			},
			{
				"method": "setFeature",
				"implementation": "remoteSetFeature",
				"parameters": [{ "name": "args" }]
			},
			{
				"method": "skills",
				"implementation": "remoteSkills",
				"parameters": [{ "name": "args" }],
				"cancellable": true
			},
			{
				"method": "previewInjection",
				"implementation": "remotePreviewInjection",
				"parameters": [{ "name": "args" }],
				"cancellable": true
			},
			{
				"method": "models",
				"implementation": "remoteModels",
				"parameters": [],
				"cancellable": true
			},
			{
				"method": "validateRoute",
				"implementation": "remoteValidateRoute",
				"parameters": [{ "name": "args" }],
				"cancellable": true
			},
			{
				"method": "subagentsForSession",
				"implementation": "remoteSubagentsForSession",
				"parameters": [{ "name": "args" }],
				"cancellable": true
			},
			{
				"method": "savePolicy",
				"implementation": "remoteSavePolicy",
				"parameters": [{ "name": "args" }]
			},
			{
				"method": "savePromptPreset",
				"implementation": "remoteSavePromptPreset",
				"parameters": [{ "name": "args" }]
			},
			{
				"method": "putSubagent",
				"implementation": "remotePutSubagent",
				"parameters": [{ "name": "args" }]
			},
			{
				"method": "duplicateSubagent",
				"implementation": "remoteDuplicateSubagent",
				"parameters": [{ "name": "args" }]
			},
			{
				"method": "removeSubagent",
				"implementation": "remoteRemoveSubagent",
				"parameters": [{ "name": "args" }]
			},
			{
				"method": "setSkillState",
				"implementation": "remoteSetSkillState",
				"parameters": [{ "name": "args" }]
			},
			{
				"method": "pruneOrphan",
				"implementation": "remotePruneOrphan",
				"parameters": [{ "name": "args" }]
			}
		];
		function buildRemoteDescriptors({ parameterSchema, valueSchema }) {
			const namespace = WORKSPACE_PROFILE_NAMESPACE;
			return REMOTE_INVOCATIONS.map((invocation) => ({
				id: `${WORKSPACE_PROFILE_PACKAGE}#${namespace}/${invocation.method}`,
				service: namespace,
				namespace,
				method: invocation.method,
				implementation: invocation.implementation,
				invocation: { kind: "direct" },
				parameters: invocation.parameters.map((parameter) => ({
					name: parameter.name,
					wire: parameter.name,
					source: "json",
					acceptsUndefined: false,
					codec: {
						mode: "strict",
						typeSymbol: `${WORKSPACE_PROFILE_PACKAGE}#${namespace}/${invocation.method}:${parameter.name}`,
						create: () => parameterSchema("freeObject")
					}
				})),
				...invocation.cancellable ? { cancellation: { parameter: "signal" } } : {},
				result: {
					mode: "strict",
					typeSymbol: `${WORKSPACE_PROFILE_PACKAGE}#${namespace}/${invocation.method}:result`,
					create: () => valueSchema("freeObject")
				}
			}));
		}
		function buildClientDescriptors(schema) {
			return buildRemoteDescriptors({
				parameterSchema: schema,
				valueSchema: schema
			});
		}
		const TYPERT_REMOTE = {
			package: WORKSPACE_PROFILE_PACKAGE,
			descriptors: buildClientDescriptors(() => ({
				mode: "strict",
				parse: (value) => value
			}))
		};
		//#endregion
		//#region src/client/profile/copy.js
		const DICTS = {
			zh: {
				nav: "工作区",
				title: "工作区",
				workspaces: "工作区",
				chooseWorkspace: "选择工作区",
				workspaceLabel: "工作区 ·",
				tabWorkspace: "工作区配置",
				tabSkills: "工作区技能",
				tabSubagents: "子代理配置",
				noWorkspaces: "还没有任何工作区。先在侧栏新建一个工作区，再回到这里配置。",
				configured: "已配置",
				unconfigured: "未配置",
				configuredNoProfile: "这个工作区已经保存过配置，但还没有选择 Profile 与默认视角。",
				skipped: "已跳过",
				blockType: "工作区类型（保存后生效）",
				profile: "类型（Profile）",
				perspective: "默认视角",
				editPromptPresets: "编辑预设提示词",
				promptPresetScope: "保存后，当前 DSH 配置中使用该类型或立场的工作区都会采用新正文。",
				promptPresetProfile: "预设所属类型",
				promptPresetPart: "提示词预设",
				promptPresetProfileBody: "工作区类型正文",
				promptPresetBody: "提示词正文",
				promptPresetLoading: "内置提示词正在加载。",
				promptPresetRestart: "重启 DSH 后即可编辑预设提示词。",
				promptPresetRestore: "恢复内置预设",
				savePromptPreset: "保存提示词",
				promptPresetSaved: "提示词已保存，从下一次组装起生效。",
				promptPresetDiscardConfirm: "放弃这条预设尚未保存的改动？",
				promptPresetConflict: "其他窗口已更新配置。草稿已保留，请重新加载后核对并保存。",
				promptPresetLatest: "重新加载的已保存正文",
				promptPresetEmpty: "（正文为空）",
				blockNorms: "配置文件与生效状态",
				blockNormsHint: "类型和立场提供一般工作原则。具体做法遵循工作区适用的 AGENTS.md，项目事实、决定与进展以原始材料和经核实的项目记忆为准。",
				pendingEdits: "上方有未保存的修改，尚未生效——保存后才会注入会话。",
				injectionOn: "已注入",
				injectionOff: "未注入",
				injectionOffNoProfile: "这个工作区还没有选择 Profile，因此 Profile 与立场都不会写入系统提示词。",
				injectionOffSkipped: "这个工作区被标记为「已跳过」，不会写入任何工作区内容。",
				injectionNone: "这个工作区不会向系统提示词写入任何内容。",
				injectionNeedsRestart: "宿主还没有重启：预览方法是 0.1.2 新增的，客户端已经热更新，但宿主进程仍是旧的。重启 DSH 后重新打开本页即可。",
				viewInjection: "查看注入的提示词",
				view: "查看",
				injectionTitle: "注入的提示词",
				injectionStoredTitle: "一、当前已保存（会话中正在使用）",
				injectionDraftTitle: "二、保存后将是",
				injectionDirty: "上方表单有未保存的改动。下面显示的是「已保存」的内容 —— 保存后才会变成新选择的样子。",
				injectionDraftInvalid: "草稿无效，无法预览：",
				injectionNotLoaded: "Profile 正文尚未加载完成，这次显示可能不完整；稍后重试即可。",
				injectionUnavailable: "无法显示注入内容：",
				injectionLoadFailed: "读取注入内容失败",
				injectionOverrideNote: "这里是「工作区默认」立场。会话内用 `/perspective` 做的临时覆盖不会出现在这里。",
				injectionEmptySection: "（本段为空 —— 不会写入系统提示词）",
				injectionChars: "字符",
				injectionCopy: "复制全文",
				injectionCopied: "已复制",
				injectionClose: "关闭",
				injectionSectionContext: "工作区 Profile",
				injectionSectionPerspective: "工作立场",
				injectionSectionAgents: "专家 Subagent 目录",
				globalAgents: "全局 AGENTS.md",
				projectAgents: "项目 AGENTS.md",
				found: "已发现",
				notFound: "未发现",
				skillsSearch: "搜索工作区技能",
				refreshSkills: "刷新",
				workspaceSkillLocation: "将技能目录放入工作区的 .dsh/skills 或 .agents/skills，每项包含 SKILL.md。DSH 在会话中发现并按需加载。",
				skillsEmpty: "DSH 尚未发现这个工作区目录中的技能。",
				stateEnabled: "已启用",
				stateDisabled: "已停用",
				skillsNoMatch: "没有匹配的工作区技能。",
				skillsUnavailable: "当前宿主无法读取技能目录。",
				skillsIncomplete: "DSH 未完成技能发现，可以刷新重试。",
				perspectiveHint: "工作立场可在会话中用 /perspective 临时切换，只影响当前会话，不会修改这里的默认值。",
				perspectiveNone: "该工作区类型没有可选的工作立场。",
				blockSubagents: "子代理配置",
				noSubagents: "还没有配置子 Agent。",
				addSubagent: "添加子 Agent",
				edit: "编辑",
				disable: "禁用",
				enable: "启用",
				duplicate: "复制",
				remove: "删除",
				save: "保存",
				saving: "保存中…",
				discard: "放弃更改",
				unsaved: "有未保存的更改",
				reload: "重新加载",
				copyDraft: "复制当前编辑内容",
				copied: "已复制到剪贴板",
				addTitle: "新建子 Agent",
				editTitle: "编辑子 Agent",
				fName: "名称",
				fKey: "标识（Key）",
				fTemplate: "模板",
				templateNone: "不用模板 —",
				templateHint: "模板填写角色资料。创建前请选择提供方和模型。",
				fRoute: "模型路由（Route）",
				fProvider: "提供方",
				fModel: "模型",
				fEffort: "推理强度",
				fDescription: "职责描述",
				fInstructions: "补充工作指引",
				fEnabled: "启用",
				effortDefault: "（模型默认）",
				nameHint: "显示用名，可随时修改。重名时 @ 调用请用 Key 区分。",
				keyHint: "创建后不可修改。只能用小写字母、数字和连字符。",
				keyLocked: "创建后不可修改。要换 key，请复制为新定义再删除旧的。",
				descHint: "一句话职责。它会进入模型可见的专家目录，请写清\"做什么\"。",
				instructionsHint: "可选的补充要求，不保存案件事实。",
				fAgentPreset: "DSH 子代理预设",
				agentPresetHint: "填写已有预设 ID，以应用其工具和权限配置。留空时沿用父会话预设。",
				cancel: "取消",
				create: "创建",
				routeChecking: "正在校验模型路由…",
				routeOk: "模型路由可用",
				routeBad: "模型路由不可用",
				deleteConfirm: "删除这个子 Agent 定义？删除后无法恢复。",
				orphanTitle: "孤立的配置（工作区已不存在）",
				orphanHint: "这些配置对应的 Workspace 已从注册表移除。插件不会自动删除它们，避免目录改名导致配置丢失。确认不再需要时再删除。",
				prune: "删除配置",
				loading: "正在读取配置…",
				loadFailed: "读取配置失败",
				retry: "重试",
				conflict: "配置已被其他窗口修改，本次保存未写入。",
				noWorkspaceSelected: "请选择左侧的工作区。",
				capabilityMissing: "当前部署缺少所需服务：",
				mentionGroup: "工作区子代理",
				mentionNeedsTask: "继续写任务内容，回车即执行：",
				mentionNoWorkspace: "这个会话不在任何已注册的工作区里，因此没有可用的工作区子代理。",
				mentionUnknown: "没有已启用的子代理叫「{name}」。可用的 key：{keys}",
				mentionAmbiguous: "有多个已启用的子代理显示名都是「{name}」，插件不猜是哪一个是哪一个，因此没有执行。请改用 key 指定：{keys}"
			},
			en: {
				nav: "Workspaces",
				title: "Workspaces",
				workspaces: "Workspaces",
				chooseWorkspace: "Choose a workspace",
				workspaceLabel: "Workspace ·",
				tabWorkspace: "Workspace",
				tabSkills: "Workspace skills",
				tabSubagents: "Subagents",
				noWorkspaces: "No workspaces yet. Create one in the sidebar, then come back to configure it.",
				configured: "Configured",
				unconfigured: "Not configured",
				configuredNoProfile: "This workspace has saved configuration but no Profile or default perspective has been chosen yet.",
				skipped: "Skipped",
				blockType: "Workspace type (saved on submit)",
				profile: "Profile",
				perspective: "Default perspective",
				editPromptPresets: "Edit prompt presets",
				promptPresetScope: "Saving updates the prompt in every workspace in this DSH profile that uses this type or stance.",
				promptPresetProfile: "Preset profile",
				promptPresetPart: "Prompt preset",
				promptPresetProfileBody: "Workspace type body",
				promptPresetBody: "Prompt body",
				promptPresetLoading: "The bundled prompts are loading.",
				promptPresetRestart: "Restart DSH to edit prompt presets.",
				promptPresetRestore: "Restore bundled preset",
				savePromptPreset: "Save prompt",
				promptPresetSaved: "Prompt saved and ready for the next prompt assembly.",
				promptPresetDiscardConfirm: "Discard the unsaved edits for this preset?",
				promptPresetConflict: "Another window updated the settings. Your draft is kept. Reload to review the saved text before saving.",
				promptPresetLatest: "Latest saved body",
				promptPresetEmpty: "(Empty body)",
				blockNorms: "Config files and effective state",
				blockNormsHint: "Workspace type and stance provide general principles. Follow the applicable AGENTS.md for project rules, and verify facts, decisions and progress against original materials and project memory.",
				pendingEdits: "The fields above have unsaved edits and are NOT in effect yet — they apply to sessions only after you save.",
				injectionOn: "Injected",
				injectionOff: "Not injected",
				injectionOffNoProfile: "No Profile has been chosen for this workspace, so neither the Profile nor a stance is written into the system prompt.",
				injectionOffSkipped: "This workspace is marked \"skipped\", so no workspace content is written.",
				injectionNone: "This workspace writes nothing into the system prompt.",
				injectionNeedsRestart: "The Host has not been restarted: the preview method is new in 0.1.2, the client bundle hot-reloaded but the Host process is still the old one. Restart DSH and reopen this page.",
				viewInjection: "View the injected prompt",
				view: "View",
				injectionTitle: "Injected prompt",
				injectionStoredTitle: "1. Currently saved (in use by sessions)",
				injectionDraftTitle: "2. After saving",
				injectionDirty: "The form above has unsaved edits. What follows is the SAVED content — it becomes your new choice only after you save.",
				injectionDraftInvalid: "The draft is not valid, so it cannot be previewed: ",
				injectionNotLoaded: "The Profile bodies have not finished loading, so this view may be incomplete. Retry in a moment.",
				injectionUnavailable: "Cannot show the injection: ",
				injectionLoadFailed: "Could not read the injected content",
				injectionOverrideNote: "This is the WORKSPACE DEFAULT stance. A per-session `/perspective` override does not appear here.",
				injectionEmptySection: "(this section is empty — nothing is written)",
				injectionChars: "chars",
				injectionCopy: "Copy all",
				injectionCopied: "Copied",
				injectionClose: "Close",
				injectionSectionContext: "Workspace Profile",
				injectionSectionPerspective: "Working stance",
				injectionSectionAgents: "Expert subagent directory",
				globalAgents: "Global AGENTS",
				projectAgents: "Project AGENTS.md",
				found: "Found",
				notFound: "Not found",
				skillsSearch: "Search workspace skills",
				refreshSkills: "Refresh",
				workspaceSkillLocation: "Place each skill with its SKILL.md in .dsh/skills or .agents/skills in the workspace. DSH discovers skills in a conversation and loads them on demand.",
				skillsEmpty: "DSH found no skills in this workspace directory.",
				stateEnabled: "Enabled",
				stateDisabled: "Disabled",
				skillsNoMatch: "No matching workspace skills.",
				skillsUnavailable: "The host cannot read the skill catalog.",
				skillsIncomplete: "Skill discovery is incomplete. Refresh to try again.",
				perspectiveHint: "Switch the working stance for one session with /perspective. It affects only that session and never edits the default here.",
				perspectiveNone: "This workspace type defines no working stances.",
				blockSubagents: "Subagent settings",
				noSubagents: "No subagents configured yet.",
				addSubagent: "Add subagent",
				edit: "Edit",
				disable: "Disable",
				enable: "Enable",
				duplicate: "Duplicate",
				remove: "Delete",
				save: "Save",
				saving: "Saving…",
				discard: "Discard",
				unsaved: "Unsaved changes",
				reload: "Reload",
				copyDraft: "Copy my edits",
				copied: "Copied to clipboard",
				addTitle: "New subagent",
				editTitle: "Edit subagent",
				fName: "Name",
				fKey: "Key",
				fTemplate: "Template",
				templateNone: "No template —",
				templateHint: "The template fills in the role. Choose a provider and model before creating the subagent.",
				fRoute: "Route",
				fProvider: "Provider",
				fModel: "Model",
				fEffort: "Reasoning effort",
				fDescription: "Responsibility",
				fInstructions: "Extra guidance",
				fEnabled: "Enabled",
				effortDefault: "(model default)",
				nameHint: "Display name, editable anytime. On duplicates, address it by Key.",
				keyHint: "Cannot be changed after creation. Lowercase letters, digits and hyphens only.",
				keyLocked: "Cannot be changed after creation. To rename, duplicate under the new key and delete the original.",
				descHint: "One line. It goes into the model-visible expert directory, so state what it does.",
				instructionsHint: "Optional extra requirements. Do not store case facts here.",
				fAgentPreset: "DSH child preset",
				agentPresetHint: "Use an existing preset ID to apply its tools and permissions. Leave blank to inherit the parent preset.",
				cancel: "Cancel",
				create: "Create",
				routeChecking: "Checking the model route…",
				routeOk: "Model route is available",
				routeBad: "Model route is unavailable",
				deleteConfirm: "Delete this subagent definition? This cannot be undone.",
				orphanTitle: "Orphaned configuration (workspace no longer exists)",
				orphanHint: "The workspace these records belong to has left the registry. The plugin never deletes them automatically — a renamed directory must not cost you your configuration. Remove one only when you are sure.",
				prune: "Delete record",
				loading: "Loading configuration…",
				loadFailed: "Could not load the configuration",
				retry: "Retry",
				conflict: "The configuration changed in another window; this save was not written.",
				noWorkspaceSelected: "Select a workspace on the left.",
				capabilityMissing: "This deployment is missing: ",
				mentionGroup: "Workspace subagents",
				mentionNeedsTask: "Keep typing the task; Enter runs:",
				mentionNoWorkspace: "This session is not inside a registered workspace, so it has no workspace subagents.",
				mentionUnknown: "No enabled subagent is called \"{name}\". Available keys: {keys}",
				mentionAmbiguous: "Several enabled subagents share the display name \"{name}\", and this plugin never guesses which is which, so nothing was run. Name one by key instead: {keys}"
			}
		};
		//#endregion
		//#region src/client/profile/styles.js
		const CSS_OWNER = "dsh-workplace-pro/section.css";
		const C = {
			section: "wsp7k_section",
			sectionDialog: "wsp7k_sectionDialog",
			head: "wsp7k_head",
			heading: "wsp7k_heading",
			card: "wsp7k_card",
			cardHead: "wsp7k_cardHead",
			cardTitle: "wsp7k_cardTitle",
			cardNote: "wsp7k_cardNote",
			promptPresets: "wsp7k_promptPresets",
			promptPresetFields: "wsp7k_promptPresetFields",
			promptPresetActions: "wsp7k_promptPresetActions",
			cardBody: "wsp7k_cardBody",
			badge: "wsp7k_badge",
			hint: "wsp7k_hint",
			notice: "wsp7k_notice",
			noticeWarn: "wsp7k_noticeWarn",
			noticeError: "wsp7k_noticeError",
			noticeOk: "wsp7k_noticeOk",
			noticeNeutral: "wsp7k_noticeNeutral",
			footer: "wsp7k_footer",
			discard: "wsp7k_discard",
			save: "wsp7k_save",
			control: "wsp7k_control",
			empty: "wsp7k_empty",
			pickHead: "wsp7k_pickHead",
			pickText: "wsp7k_pickText",
			pickRow: "wsp7k_pickRow",
			pickLabel: "wsp7k_pickLabel",
			pickTitle: "wsp7k_pickTitle",
			pickPath: "wsp7k_pickPath",
			pickList: "wsp7k_pickList",
			pickItem: "wsp7k_pickItem",
			chevron: "wsp7k_chevron",
			tabs: "wsp7k_tabs",
			tab: "wsp7k_tab",
			tabDot: "wsp7k_tabDot",
			panelBox: "wsp7k_panelBox",
			cardGrow: "wsp7k_cardGrow",
			cardBodyGrow: "wsp7k_cardBodyGrow",
			gridCell: "wsp7k_gridCell",
			skillList: "wsp7k_skillList",
			searchRow: "wsp7k_searchRow",
			switchBtn: "wsp7k_switch",
			subCard: "wsp7k_subCard",
			subTop: "wsp7k_subTop",
			subName: "wsp7k_subName",
			subKey: "wsp7k_subKey",
			subRoute: "wsp7k_subRoute",
			subBottom: "wsp7k_subBottom",
			subDesc: "wsp7k_subDesc",
			subActions: "wsp7k_subActions",
			fieldStack: "wsp7k_fieldStack",
			fieldStackLabel: "wsp7k_fieldStackLabel",
			fieldStackHint: "wsp7k_fieldStackHint",
			fieldRow: "wsp7k_fieldRow",
			routeRow: "wsp7k_routeRow",
			modalBackdrop: "wsp7k_modalBackdrop",
			modalPanel: "wsp7k_modalPanel",
			modalTitle: "wsp7k_modalTitle"
		};
		const SECTION_CSS = [
			`.${C.section}{display:flex;flex-direction:column;gap:16px;max-width:760px;min-height:min(78vh,700px);color:${LABEL_PRIMARY}}`,
			`.${C.sectionDialog}{min-height:0;container-type:inline-size}`,
			`.${C.head}{display:flex;align-items:flex-start;gap:8px;flex-wrap:wrap}`,
			`.${C.heading}{margin:0;font-size:18px;font-weight:600}`,
			`.${C.pickHead}{appearance:none;font:inherit;color:inherit;text-align:left;cursor:pointer;background:0 0;border:0;border-radius:12px;padding:4px 8px;margin:-4px -8px;flex:1 1 auto;min-width:0;display:flex;align-items:flex-start;gap:8px}`,
			`.${C.pickHead}:hover{background:${HOVER_BG}}`,
			`.${C.pickHead}:focus-visible{outline:2px solid ${BRAND};outline-offset:2px}`,
			`.${C.pickText}{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}`,
			`.${C.pickRow}{display:flex;align-items:center;gap:8px;min-width:0}`,
			`.${C.pickLabel}{color:${LABEL_TERTIARY};font-size:13px;line-height:1.5;flex:none}`,
			`.${C.pickTitle}{color:${LABEL_PRIMARY};font-size:14px;font-weight:500;line-height:22px;overflow-wrap:anywhere}`,
			`.${C.pickPath}{color:${LABEL_TERTIARY};font-size:12px;line-height:1.5;overflow-wrap:anywhere}`,
			`.${C.chevron}{color:${LABEL_TERTIARY};font-size:17px;line-height:1;flex:none;transition:transform .16s}`,
			`.${C.chevron}[data-open=true]{transform:rotate(180deg)}`,
			`.${C.pickList}{border:.5px solid ${BORDER_L2};border-radius:12px;padding:6px;flex-basis:100%;display:flex;flex-direction:column;gap:2px;max-height:300px;overflow-y:auto}`,
			`.${C.pickItem}{appearance:none;width:100%;font:inherit;text-align:left;cursor:pointer;background:0 0;border:0;border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:2px;color:inherit}`,
			`.${C.pickItem}:hover{background:${HOVER_BG}}`,
			`.${C.pickItem}[data-active=true]{background:color-mix(in srgb, ${BRAND} 10%, transparent)}`,
			`.${C.pickItem}:focus-visible{outline:2px solid ${BRAND};outline-offset:-2px}`,
			`.${C.tabs}{border-bottom:.5px solid ${BORDER_L2};align-items:flex-end;gap:24px;display:flex;flex:none}`,
			`.${C.tab}{color:${LABEL_TERTIARY};font:inherit;cursor:pointer;background:0 0;border:0;position:relative;padding:7px 1px 9px;font-size:13px;line-height:20px;display:flex;align-items:center;gap:8px}`,
			`.${C.tab}:hover,.${C.tab}[data-active=true]{color:${LABEL_PRIMARY}}`,
			`.${C.tab}[data-active=true]::after,.${C.tab}:focus-visible::after{background:${BRAND};content:"";border-radius:2px 2px 0 0;height:2px;position:absolute;bottom:-1px;left:0;right:0}`,
			`.${C.tab}:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px;color:${LABEL_PRIMARY};border-radius:2px}`,
			`.${C.tabDot}{width:6px;height:6px;border-radius:50%;background:${WARN};flex:none}`,
			`.${C.panelBox}{flex:1;min-height:0;display:flex;flex-direction:column;gap:16px}`,
			`.${C.searchRow}{display:flex;align-items:center;gap:8px;flex:none}`,
			`.${C.skillList}{flex:1;min-height:180px;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));column-gap:8px;row-gap:8px;align-items:start;align-content:start}`,
			`.${C.gridCell}{min-width:0;display:flex;align-items:center;gap:8px;padding:8px;border:.5px solid ${BORDER_L4};border-radius:12px;background:${BG_LAYER_3}}`,
			`.${C.gridCell}:hover{border-color:var(--dsw-alias-label-dimmed, ${LABEL_TERTIARY})}`,
			`.${C.switchBtn}{appearance:none;flex:none;width:16px;height:16px;padding:0;margin:3px 0 0;border-radius:50%;border:1.5px solid ${LABEL_SECONDARY};background:0 0;cursor:pointer;transition:background .16s,border-color .16s}`,
			`.${C.switchBtn}[aria-checked=true]{border-color:${BRAND};background:${BRAND}}`,
			`.${C.switchBtn}:hover:not(:disabled){box-shadow:0 0 0 3px ${HOVER_BG}}`,
			`.${C.switchBtn}:focus-visible{outline:2px solid ${BRAND};outline-offset:2px}`,
			`.${C.switchBtn}:disabled{cursor:not-allowed;opacity:.4;border-color:${LABEL_TERTIARY};background:0 0}`,
			`.${C.switchBtn}:disabled[aria-checked=true]{background:${LABEL_TERTIARY}}`,
			`.wsp7k_toggleSwitch{position:relative;width:32px;height:20px;margin:0;border:0;border-radius:999px;background:${LABEL_TERTIARY}}`,
			`.wsp7k_toggleSwitch::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:${BG_LAYER_1};transition:transform .16s}`,
			`.wsp7k_toggleSwitch[aria-checked=true]::after{transform:translateX(12px)}`,
			`.${C.subCard}{border:.5px solid ${BORDER_L4};background:${BG_LAYER_3};border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}`,
			`.${C.subTop}{display:flex;align-items:center;gap:8px;min-width:0}`,
			`.${C.subName}{flex:0 1 auto;min-width:0;font-size:14px;font-weight:500;line-height:22px;color:${LABEL_PRIMARY};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
			`.${C.subKey}{flex:0 1 auto;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.5;color:${LABEL_TERTIARY};background:${BG_LAYER_2};border-radius:12px;padding:1px 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
			`.${C.subRoute}{margin-left:auto;flex:none;font-size:12px;line-height:1.5;color:${LABEL_TERTIARY};white-space:nowrap}`,
			`.${C.subBottom}{display:flex;align-items:center;gap:8px;min-width:0}`,
			`.${C.subDesc}{flex:1 1 auto;min-width:0;font-size:14px;line-height:20px;color:${LABEL_SECONDARY};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
			`.${C.subActions}{flex:none;display:flex;align-items:center;gap:8px}`,
			`.${C.subActions} button{appearance:none;font:inherit;font-size:12px;line-height:1.5;cursor:pointer;background:0 0;border:1px solid ${BORDER_L2};border-radius:12px;padding:3px 10px;color:${LABEL_SECONDARY}}`,
			`.${C.subActions} button:hover:not(:disabled){color:${LABEL_PRIMARY};border-color:var(--dsw-alias-label-dimmed, ${LABEL_TERTIARY})}`,
			`.${C.subActions} button:disabled{opacity:.4;cursor:default}`,
			`.${C.subActions} button:focus-visible{outline:2px solid ${BRAND};outline-offset:1px}`,
			`.${C.fieldStack}{display:flex;flex-direction:column;gap:8px;padding:8px 0}`,
			`.${C.modalPanel}>*+.${C.fieldStack},.${C.modalPanel}>*+.${C.fieldRow}{border-top:.5px solid ${BORDER_L2}}`,
			`.${C.fieldStackLabel}{min-width:0;flex:none;color:${LABEL_PRIMARY};font-size:13px;font-weight:500;line-height:1.5}`,
			`.${C.fieldStackHint}{color:${LABEL_TERTIARY};margin:0;font-size:12px;line-height:1.5;text-wrap:pretty}`,
			`.${C.fieldRow}{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:8px 0}`,
			`.${C.routeRow}{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}`,
			`.${C.fieldRow} > .${C.fieldStack},.${C.routeRow} > .${C.fieldStack}{padding:0}`,
			`.${C.fieldStack} select,.${C.fieldStack} input{min-width:0;max-width:none;width:100%}`,
			`.${C.fieldStack} .${C.switchBtn}{margin-top:0}`,
			`.${C.modalBackdrop}{position:fixed;inset:0;background:var(--dsw-alias-bg-mask-1,#00000066);display:flex;align-items:center;justify-content:center;z-index:2147483100;padding:24px}`,
			`.${C.modalPanel}{box-sizing:border-box;width:100%;max-width:640px;max-height:100%;overflow-y:auto;background:${BG_LAYER_2};border-radius:12px;box-shadow:var(--dsw-elevation-prominent,0 12px 40px #00000033);padding:16px 16px 0;display:flex;flex-direction:column}`,
			`.${C.modalPanel}>.${C.footer}{position:sticky;bottom:0;background:${BG_LAYER_2};padding:8px 0 16px}`,
			`.${C.modalTitle}{margin:0;padding:0 0 8px;font-size:14px;font-weight:500;line-height:22px;color:${LABEL_PRIMARY}}`,
			`.${C.card}{border:.5px solid ${BORDER_L4};background:${BG_LAYER_3};border-radius:12px;flex:none}`,
			`.${C.cardHead}{display:flex;align-items:center;gap:8px;padding:12px}`,
			`.${C.cardTitle}{margin:0;flex:1;min-width:0;font-size:14px;font-weight:500;line-height:22px;color:${LABEL_PRIMARY}}`,
			`.${C.cardNote}{color:${LABEL_TERTIARY};font-size:12px;line-height:1.5;margin:0}`,
			`.${C.cardBody}{border-top:.5px solid ${BORDER_L2};margin:0 12px;padding:12px 0;display:flex;flex-direction:column;gap:8px}`,
			`.${C.cardGrow}{flex:1;min-height:0;display:flex;flex-direction:column}`,
			`.${C.cardBodyGrow}{flex:1;min-height:0;overflow:hidden}`,
			`.${C.badge}{font-size:12px;line-height:1.5;color:${LABEL_TERTIARY};flex:none}`,
			`.${C.hint}{color:${LABEL_TERTIARY};margin:0;font-size:12px;line-height:1.5}`,
			`.${C.notice}{border-radius:12px;padding:8px 12px;font-size:13px;line-height:1.5}`,
			`.${C.noticeWarn}{background:${BG_LAYER_2};color:${LABEL_SECONDARY}}`,
			`.${C.noticeError}{background:color-mix(in srgb, ${ERROR} 12%, transparent);color:${ERROR}}`,
			`.${C.noticeOk}{background:${BG_LAYER_2};color:${LABEL_SECONDARY}}`,
			`.${C.noticeNeutral}{background:color-mix(in srgb, ${LABEL_SECONDARY} 12%, transparent);color:${LABEL_SECONDARY}}`,
			`.${C.empty}{color:${LABEL_TERTIARY};margin:0;font-size:13px;padding:12px 0}`,
			`.${C.footer}{display:flex;justify-content:flex-end;align-items:center;gap:8px;padding:12px 0 4px;border-top:.5px solid ${BORDER_L2};flex:none;margin-top:auto}`,
			`.${C.promptPresets},.${C.promptPresetFields}{display:flex;flex-direction:column;gap:16px}`,
			`.${C.promptPresets}>button{align-self:flex-start}`,
			`.${C.promptPresetActions}{display:flex;flex-wrap:wrap;align-items:center;gap:8px}`,
			`.${C.discard},.${C.save}{appearance:none;font:inherit;font-size:13px;line-height:1.5;cursor:pointer;border-radius:12px;padding:5px 14px;border:1px solid transparent}`,
			`.${C.discard}{border-color:${BORDER_L2};color:${LABEL_SECONDARY};background:0 0}`,
			`.${C.discard}:hover:not(:disabled){color:${LABEL_PRIMARY}}`,
			`.${C.save}{background:${BRAND};color:var(--dsw-alias-label-primary-inverted,#fff)}`,
			`.${C.discard}:disabled,.${C.save}:disabled{opacity:.5;cursor:not-allowed}`,
			`.${C.control}{font:inherit;font-size:13px;line-height:1.5;color:${LABEL_PRIMARY};background:${BG_LAYER_3};border:.5px solid ${BORDER_L4};border-radius:12px;padding:0 12px;height:36px;min-width:180px;max-width:320px}`,
			`select.${C.control}{height:36px;padding:0 8px}`,
			`.${C.sectionDialog} .${C.card}:has(.${C.subCard}),.${C.sectionDialog} .${C.card}:has(.${C.skillList}){border:0;background:transparent}`,
			`.${C.sectionDialog} .${C.card}:has(.${C.subCard})>.${C.cardBody},.${C.sectionDialog} .${C.card}:has(.${C.skillList})>.${C.cardBody}{border:0;margin:0;padding:0}`,
			`.wsp7k_selectOption:hover,.wsp7k_selectOption:focus-visible{background:${HOVER_BG}!important;outline:none}`,
			`.wsp7k_selectOption:focus{outline:none}`,
			`@container (max-width:500px){.wsp7k_field{flex-direction:column;align-items:stretch!important;gap:4px!important}.wsp7k_field>div{width:auto!important;flex:auto!important}.wsp7k_field button[aria-haspopup=listbox]{min-width:0!important;width:100%;max-width:100%!important}.${C.subTop}{display:grid;grid-template-columns:minmax(0,1fr) auto 32px}.${C.subRoute}{grid-row:2;grid-column:1/-1;margin-left:0;overflow:hidden;text-overflow:ellipsis}.${C.subTop}>.wsp7k_toggleSwitch{grid-row:1;grid-column:3}.${C.routeRow}{grid-template-columns:1fr}}`,
			`.${C.control}:focus-visible{border-color:${BRAND};outline:none}`
		].join("");
		if (typeof document !== "undefined") {
			const selector = "style[data-plugin-css=" + JSON.stringify(CSS_OWNER) + "]";
			const existing = document.querySelector(selector);
			if (!existing) {
				const tag = document.createElement("style");
				tag.dataset.plugin = "dsh-workplace-pro";
				tag.dataset.pluginCss = CSS_OWNER;
				tag.textContent = SECTION_CSS;
				document.head.appendChild(tag);
			} else if (existing.textContent !== SECTION_CSS) existing.textContent = SECTION_CSS;
		}
		const s = {
			field: {
				display: "flex",
				alignItems: "center",
				gap: 8,
				minHeight: 36
			},
			fieldLabel: {
				width: 132,
				flex: "0 0 132px",
				fontSize: FONT_SECONDARY,
				color: LABEL_SECONDARY
			},
			fieldValue: {
				flex: 1,
				minWidth: 0,
				fontSize: FONT_SECONDARY
			},
			select: {
				font: "inherit",
				fontSize: FONT_SECONDARY,
				color: LABEL_PRIMARY,
				background: BG_LAYER_3,
				border: "0.5px solid " + BORDER_L4,
				borderRadius: 12,
				padding: "0 8px",
				height: 36,
				minWidth: 180,
				maxWidth: 320
			},
			input: {
				font: "inherit",
				fontSize: FONT_SECONDARY,
				color: LABEL_PRIMARY,
				background: BG_LAYER_3,
				border: "0.5px solid " + BORDER_L4,
				borderRadius: 12,
				padding: "0 12px",
				height: 36,
				width: "100%",
				boxSizing: "border-box"
			},
			textarea: {
				font: "inherit",
				fontSize: FONT_SECONDARY,
				color: LABEL_PRIMARY,
				background: BG_LAYER_3,
				border: "0.5px solid " + BORDER_L4,
				borderRadius: 12,
				padding: "6px 12px",
				width: "100%",
				boxSizing: "border-box",
				minHeight: 56,
				resize: "vertical",
				lineHeight: "19px"
			},
			hint: {
				fontSize: 12,
				color: LABEL_TERTIARY,
				lineHeight: "16px"
			},
			search: {
				flex: "1 1 auto",
				minWidth: 0
			},
			button: {
				font: "inherit",
				fontSize: FONT_SECONDARY,
				color: LABEL_PRIMARY,
				background: "transparent",
				border: "0.5px solid " + BORDER_L2,
				borderRadius: 12,
				padding: "5px 14px",
				cursor: "pointer",
				lineHeight: "1.5",
				whiteSpace: "nowrap",
				flexShrink: 0
			},
			buttonPrimary: {
				font: "inherit",
				fontSize: FONT_SECONDARY,
				color: token("--dsw-alias-label-primary-inverted", "#ffffff"),
				background: BRAND,
				border: "0.5px solid transparent",
				borderRadius: 12,
				padding: "4px 12px",
				cursor: "pointer",
				lineHeight: "18px",
				whiteSpace: "nowrap",
				flexShrink: 0
			},
			buttonDisabled: {
				opacity: .5,
				cursor: "not-allowed"
			},
			row: {
				display: "flex",
				alignItems: "center",
				gap: 8,
				rowGap: 6,
				flexWrap: "wrap",
				padding: "5px 10px",
				borderRadius: 10,
				fontSize: FONT_SECONDARY,
				minHeight: 28
			},
			rowName: {
				flex: "1 1 auto",
				minWidth: 0
			},
			pill: (colour) => ({
				fontSize: 12,
				padding: "1px 8px",
				borderRadius: 999,
				fontWeight: 500,
				whiteSpace: "nowrap",
				color: colour,
				background: "color-mix(in srgb, " + colour + " 12%, transparent)"
			}),
			notice: (colour) => ({
				fontSize: FONT_SECONDARY,
				color: colour,
				background: "color-mix(in srgb, " + colour + " 10%, transparent)",
				borderRadius: 12,
				padding: "6px 10px",
				lineHeight: "19px",
				whiteSpace: "pre-wrap"
			}),
			empty: {
				fontSize: FONT_SECONDARY,
				color: LABEL_TERTIARY,
				padding: "6px 10px"
			},
			previewText: {
				fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
				fontSize: 12,
				lineHeight: "18px",
				whiteSpace: "pre-wrap",
				wordBreak: "break-word",
				color: LABEL_PRIMARY,
				background: BG_LAYER_1,
				border: "0.5px solid " + BORDER_L2,
				borderRadius: 12,
				padding: "8px 10px",
				margin: 0,
				maxHeight: 240,
				overflow: "auto"
			},
			previewHead: {
				display: "flex",
				alignItems: "baseline",
				gap: 8,
				flexWrap: "wrap"
			},
			previewGroup: {
				display: "flex",
				flexDirection: "column",
				gap: 8
			},
			previewSection: {
				display: "flex",
				flexDirection: "column",
				gap: 4
			}
		};
		//#endregion
		//#region src/client/profile/helpers.js
		/** Unwrap a Remote answer, accepting both the enveloped and bare shapes. */
		function unwrap(result) {
			if (result !== null && typeof result === "object" && "ok" in result) {
				if (result.ok === false) {
					const message = result.error && result.error.message ? result.error.message : String(result.error);
					const error = new Error(message);
					error.code = result.error && result.error.code;
					throw error;
				}
				return result.value;
			}
			return result;
		}
		/** Normalize any thrown value into `{code, message}`. */
		function failureOf(error) {
			if (error === null || typeof error !== "object") return {
				code: "unknown",
				message: String(error)
			};
			return {
				code: error.code || "unknown",
				message: error.message || String(error)
			};
		}
		/** Display label for a Profile / Perspective id from the host's vocabulary. */
		function labelOf(list, id) {
			const entry = (list || []).find((item) => item.id === id);
			return entry === void 0 ? id : entry.label;
		}
		function Text({ children, style }) {
			return (0, react_jsx_runtime.jsx)("span", {
				style,
				children
			});
		}
		function Button$9({ children, onClick, disabled, primary, title, style }) {
			const base = primary ? s.buttonPrimary : s.button;
			return (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				title,
				disabled: disabled === true,
				onClick,
				style: disabled === true ? Object.assign({}, base, s.buttonDisabled, style) : Object.assign({}, base, style),
				children
			});
		}
		function Pill({ children, colour, title }) {
			return (0, react_jsx_runtime.jsx)("span", {
				style: s.pill(colour),
				title,
				children
			});
		}
		function Field({ label, children }) {
			return (0, react_jsx_runtime.jsxs)("div", {
				className: "wsp7k_field",
				style: s.field,
				children: [(0, react_jsx_runtime.jsx)("div", {
					style: s.fieldLabel,
					children: label
				}), (0, react_jsx_runtime.jsx)("div", {
					style: s.fieldValue,
					children
				})]
			});
		}
		/**
		* One titled section, styled as the platform's own settings card.
		*
		* `note` is the small line beside the title — used for the "saved" vs
		* "edited but not saved" distinction, which belongs next to the heading
		* rather than buried at the bottom of the page.
		*/
		/**
		* One bordered section, styled as the platform's own settings card.
		*
		* `title` is omitted on the tabs whose own label already names the content —
		* repeating "可用技能" in both the tab and the card head is noise. `grow` makes
		* the card fill its panel and lets its body scroll, which is what the list on
		* the skills tab needs in order to use the height the tab frees up.
		*/
		function Card({ title, note, grow, children }) {
			return (0, react_jsx_runtime.jsxs)("section", {
				className: grow === true ? C.card + " " + C.cardGrow : C.card,
				children: [title === void 0 || title === null ? null : (0, react_jsx_runtime.jsxs)("div", {
					className: C.cardHead,
					children: [(0, react_jsx_runtime.jsx)("h3", {
						className: C.cardTitle,
						children: title
					}), note === void 0 || note === null ? null : (0, react_jsx_runtime.jsx)("span", {
						className: C.badge,
						children: note
					})]
				}), (0, react_jsx_runtime.jsx)("div", {
					className: grow === true ? C.cardBody + " " + C.cardBodyGrow : C.cardBody,
					children
				})]
			});
		}
		/** A notice line, coloured by kind. */
		function Notice({ kind, children }) {
			const variant = kind === "warn" ? C.noticeWarn : kind === "error" ? C.noticeError : C.noticeOk;
			return (0, react_jsx_runtime.jsx)("div", {
				className: C.notice + " " + variant,
				children
			});
		}
		/**
		* The Workspace picker — the panel's top-left, and its identity.
		*
		* ## Why it is here and not in a block of its own
		*
		* The top of the panel has to name the Workspace anyway, because the tabs
		* below split the page and none of them repeats it: while toggling Skills on
		* one tab you would otherwise have no idea *which* Workspace you are writing
		* to, and a Skill toggle is workspace-scoped, so a mistake is silent. Making
		* that same element the control that changes it removes a whole block and a
		* duplicated label.
		*
		* ## Why not a strip of tabs, and why not a `<select>`
		*
		* Tabs spend *horizontal* space on a list with no upper bound; ten Workspaces
		* either overflow out of sight or truncate to indistinguishable stubs. Tabs
		* are right for the three fixed sections below and wrong for this.
		*
		* A `<select>` would fit, and would lose the one fact that distinguishes two
		* Workspaces: the path. The closed state shows title *and* path, so "which
		* Workspace am I configuring" is answerable without opening anything.
		*
		* ## Semantics
		*
		* A disclosure (`aria-expanded` + `aria-controls`), not a `listbox`: each entry
		* is an ordinary button that selects and closes, so there is no selection
		* model for a listbox to own. Keyboard use is native — Tab reaches the trigger,
		* Enter/Space opens it, Tab then reaches the entries.
		*/
		function WorkspacePicker({ t, workspaces, selectedId, onSelect }) {
			const [open, setOpen] = (0, react.useState)(false);
			const listId = "workspace-profile-picker";
			const active = workspaces.find((workspace) => workspace.workspaceId === selectedId) || null;
			return (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [(0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: C.pickHead,
				"aria-expanded": open,
				"aria-controls": listId,
				onClick: () => setOpen(!open),
				children: [(0, react_jsx_runtime.jsxs)("span", {
					className: C.pickText,
					children: [(0, react_jsx_runtime.jsxs)("span", {
						className: C.pickRow,
						children: [
							(0, react_jsx_runtime.jsx)("span", {
								className: C.pickLabel,
								children: t("workspaceLabel")
							}),
							(0, react_jsx_runtime.jsx)("span", {
								className: C.pickTitle,
								children: active === null ? t("noWorkspaceSelected") : active.title
							}),
							(0, react_jsx_runtime.jsx)("span", {
								className: C.chevron,
								"data-open": open ? "true" : void 0,
								children: open ? "▴" : "▾"
							})
						]
					}), active === null ? null : (0, react_jsx_runtime.jsx)("span", {
						className: C.pickPath,
						children: active.path
					})]
				})]
			}), open ? (0, react_jsx_runtime.jsx)("div", {
				className: C.pickList,
				id: listId,
				children: workspaces.map((workspace) => (0, react_jsx_runtime.jsx)("button", {
					key: workspace.workspaceId,
					type: "button",
					className: C.pickItem,
					"data-active": workspace.workspaceId === selectedId ? "true" : void 0,
					onClick: () => {
						onSelect(workspace.workspaceId);
						setOpen(false);
					},
					children: [(0, react_jsx_runtime.jsx)("span", {
						className: C.pickTitle,
						children: workspace.title
					}), (0, react_jsx_runtime.jsx)("span", {
						className: C.pickPath,
						children: workspace.path
					})]
				}))
			}) : null] });
		}
		/**
		* The three section tabs.
		*
		* Transcribed from the platform's own settings tabs: `tablist` / `tab` /
		* `tabpanel` roles, `aria-selected`, `aria-controls`, a roving `tabIndex` so
		* the strip is a single tab stop, and Arrow/Home/End movement within it. The
		* count here is fixed at three, which is exactly why tabs are safe for the
		* sections and were not safe for the Workspaces.
		*/
		function SectionTabs({ tabs, activeId, onSelect }) {
			const refs = (0, react.useRef)([]);
			const move = (event, index) => {
				let next;
				if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
				else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
				else if (event.key === "Home") next = 0;
				else if (event.key === "End") next = tabs.length - 1;
				else return;
				event.preventDefault();
				onSelect(tabs[next].id);
				const target = refs.current[next];
				if (target) target.focus();
			};
			return (0, react_jsx_runtime.jsx)("div", {
				className: C.tabs,
				role: "tablist",
				children: tabs.map((tab, index) => {
					const active = tab.id === activeId;
					return (0, react_jsx_runtime.jsxs)("button", {
						ref: (element) => {
							refs.current[index] = element;
						},
						id: "workspace-profile-tab-" + tab.id,
						key: tab.id,
						type: "button",
						role: "tab",
						className: C.tab,
						"aria-selected": active,
						"aria-label": tab.dot ? tab.label + "（有未保存的更改）" : tab.label,
						"aria-controls": "workspace-profile-panel-" + tab.id,
						"data-active": active ? "true" : void 0,
						tabIndex: active ? 0 : -1,
						onClick: () => onSelect(tab.id),
						onKeyDown: (event) => move(event, index),
						children: [tab.label, tab.dot ? (0, react_jsx_runtime.jsx)("span", {
							className: C.tabDot,
							"aria-hidden": "true"
						}) : null]
					});
				})
			});
		}
		/** An error boundary: without one, any render throw here is simply a blank seat. */
		var SectionBoundary = class extends react.Component {
			constructor(props) {
				super(props);
				this.state = { error: null };
			}
			static getDerivedStateFromError(error) {
				return { error };
			}
			componentDidCatch(error) {
				console.error("[workspace-profile] section render failed", error);
			}
			render() {
				if (this.state.error !== null) {
					const detail = this.state.error && this.state.error.stack ? this.state.error.stack : String(this.state.error);
					return (0, react_jsx_runtime.jsxs)("div", {
						style: Object.assign({}, s.notice(ERROR), {
							margin: 16,
							fontFamily: "ui-monospace, monospace",
							fontSize: 12
						}),
						"data-workspace-profile-error": "render",
						children: ["Workspace Composition 渲染失败：\n", detail]
					});
				}
				return this.props.children;
			}
		};
		/**
		* The source's identity. Fixed by the plan, and load-bearing: it is what the
		* platform keys the group by, so it must not change between releases.
		*/
		const MENTION_SOURCE_NAME = "workspace-subagents";
		/** The command a mention ultimately runs. */
		const MENTION_AGENT_COMMAND = "agent";
		/**
		* One Session's mention cache.
		*
		* Per Session, because the answer is per Workspace and a Session's Workspace
		* is the thing that decides it: a different Session is a different question,
		* and one cache shared across sessions would answer it with another
		* Workspace's experts.
		*
		* @type {Map<string, any>}
		*/
		const MENTION_STATES = /* @__PURE__ */ new Map();
		/**
		* The cache entry for one Session, created on first use.
		*
		* @param {string} sessionId - the Session.
		* @returns {any} its entry.
		*/
		function mentionState(sessionId) {
			let state = MENTION_STATES.get(sessionId);
			if (state === void 0) {
				state = {
					sessionId,
					status: "cold",
					generation: 0,
					items: [],
					workspaceId: null,
					message: null,
					error: null,
					pending: void 0,
					listeners: /* @__PURE__ */ new Set()
				};
				MENTION_STATES.set(sessionId, state);
			}
			return state;
		}
		/**
		* Tell this Session's `subscribeLexicon` listeners that the roll moved.
		*
		* @param {any} state - the cache entry.
		* @returns {void}
		*/
		function notifyMention(state) {
			for (const listener of [...state.listeners]) try {
				listener();
			} catch (error) {
				console.error("[workspace-profile] a lexicon listener failed", error);
			}
		}
		/**
		* Drop cached mention catalogs.
		*
		* Called for every event that can change the answer while the page is open:
		* a local write from the Settings section, any write to this settings
		* namespace from anywhere (including another tab), and a connection reset —
		* the platform's own signal that "wire-derived caches must repull".
		*
		* A `generation` bump is what makes a late answer from a superseded read
		* harmless: the in-flight fetch checks it before writing, so a reply that
		* arrives after the configuration changed cannot repopulate the cache with
		* the older answer.
		*
		* @param {string} [sessionId] - one Session, or every Session when omitted.
		* @returns {void}
		*/
		function invalidateMentions(sessionId) {
			for (const [key, state] of MENTION_STATES) {
				if (sessionId !== void 0 && key !== sessionId) continue;
				state.generation += 1;
				state.status = "cold";
				state.items = [];
				state.pending = void 0;
				notifyMention(state);
			}
		}
		/**
		* Read (or rejoin) the mention catalog for one Session.
		*
		* Concurrent callers share one request: the menu re-asks on every keystroke,
		* and a `@` typed over a cold cache would otherwise issue one Remote call per
		* character. The caller's own `signal` is deliberately **not** used for the
		* fetch — it is superseded on every query change, and cancelling the shared
		* read whenever the user types would mean the cache never filled. The
		* caller's signal is still honoured where it matters: the answer is dropped
		* if that caller has gone away.
		*
		* @param {any} remote - the mounted `remote.workspaceProfile` namespace.
		* @param {string} sessionId - the Session.
		* @returns {Promise<any>} the settled cache entry.
		*/
		function loadMentions(remote, sessionId) {
			const state = mentionState(sessionId);
			if (state.status === "ready" || state.status === "failed") return Promise.resolve(state);
			if (state.pending !== void 0) return state.pending;
			const generation = state.generation;
			state.status = "loading";
			state.pending = (async () => {
				try {
					const value = unwrap(await remote.subagentsForSession({ sessionId }));
					if (state.generation !== generation) return state;
					state.workspaceId = value && typeof value.workspaceId === "string" ? value.workspaceId : null;
					state.items = value && value.available === false ? [] : value && value.subagents || [];
					state.message = value && typeof value.message === "string" ? value.message : null;
					state.error = null;
					state.status = "ready";
				} catch (error) {
					if (state.generation !== generation) return state;
					state.error = failureOf(error);
					state.status = "failed";
				} finally {
					if (state.generation === generation) {
						state.pending = void 0;
						notifyMention(state);
					}
				}
				return state;
			})();
			state.pending.catch(() => {});
			return state.pending;
		}
		/**
		* Resolve one typed reference against the cache.
		*
		* Key wins outright. A display name is matched only when it is **unique**
		* among enabled definitions: two experts can legitimately share a display
		* name, and guessing which one the user meant would run their work on a
		* coin toss. An ambiguous name is reported as such, and the caller refuses
		* rather than picking — the plan's 重名 rule.
		*
		* @param {any[]} items - the cached mention rows.
		* @param {string} reference - the text after `@`.
		* @returns {{ ok: true, item: any } | { ok: false, reason: 'unknown'|'ambiguous', keys: string[] }} the verdict.
		*/
		function matchMentionReference(items, reference) {
			const wanted = typeof reference === "string" ? reference.trim() : "";
			if (wanted === "") return {
				ok: false,
				reason: "unknown",
				keys: []
			};
			const byKey = items.find((item) => item.key === wanted);
			if (byKey !== void 0) return {
				ok: true,
				item: byKey
			};
			const byName = items.filter((item) => item.name === wanted);
			if (byName.length === 1) return {
				ok: true,
				item: byName[0]
			};
			if (byName.length > 1) return {
				ok: false,
				reason: "ambiguous",
				keys: byName.map((item) => item.key).sort()
			};
			return {
				ok: false,
				reason: "unknown",
				keys: []
			};
		}
		/**
		* The menu rows for a query, in the platform's candidate shape.
		*
		* `name` is the **key** and `label` the display name, which is what makes
		* both `@code-expert` and `@代码专家` find the same agent: the platform
		* searches `name` and `label` (and renders the label with the name as a
		* trailing alias when they differ).
		*
		* @param {any[]} items - the cached mention rows.
		* @param {string} query - the live query between `@` and the caret.
		* @param {string} section - the reader-facing group heading.
		* @returns {any[]} the candidates, best match first.
		*/
		function mentionRows(items, query, section) {
			const rows = items.map((item) => ({
				name: item.key,
				label: item.name,
				description: item.routeLabel + " · " + item.description,
				section,
				value: item.key
			}));
			const wanted = typeof query === "string" ? query.trim().toLowerCase() : "";
			if (wanted === "") return rows;
			return rows.filter((row) => mentionMatches(row.name, wanted) || mentionMatches(String(row.label || ""), wanted)).sort((a, b) => mentionRank(a.name, wanted) - mentionRank(b.name, wanted) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
		}
		/**
		* Whether a query is a case-insensitive, ordered subsequence of a name.
		*
		* Subsequence rather than substring so `@codexprt` still finds
		* `code-expert` — the same matcher the platform's own `/` menu uses for
		* command names, so the two menus feel the same.
		*
		* @param {string} haystack - the name to search.
		* @param {string} needle - the lower-cased query.
		* @returns {boolean} whether it matches.
		*/
		function mentionMatches(haystack, needle) {
			const text = haystack.toLowerCase();
			let index = 0;
			for (const character of needle) {
				index = text.indexOf(character, index);
				if (index === -1) return false;
				index += 1;
			}
			return true;
		}
		/**
		* Sort weight: prefix matches first, then by position of the first hit.
		*
		* @param {string} name - the candidate key.
		* @param {string} needle - the lower-cased query.
		* @returns {number} the weight.
		*/
		function mentionRank(name, needle) {
			const text = name.toLowerCase();
			return text.startsWith(needle) ? 0 : text.indexOf(needle[0] ?? "") + 1;
		}
		/**
		* Split a leading `@…` line into its reference and its task.
		*
		* Only the *first* whitespace-delimited run is the reference. The rest is the
		* user's prose and is preserved verbatim — collapsing its internal spacing
		* would be editing a task that is about to be handed to a model.
		*
		* @param {string} line - the trimmed draft.
		* @returns {{ reference: string, task: string }|null} the parts, or `null` when
		*   the line is not a leading `@` token.
		*/
		function parseMentionLine(line) {
			const text = typeof line === "string" ? line.trim() : "";
			if (!text.startsWith("@")) return null;
			const body = text.slice(1);
			const split = body.search(/\s/);
			if (split === -1) return {
				reference: body,
				task: ""
			};
			return {
				reference: body.slice(0, split),
				task: body.slice(split + 1)
			};
		}
		/**
		* Send one `/agent` line and translate its settlement for the composer.
		*
		* The wire answer is `{ commandId, result }`, where `result` is the Host's own
		* `CommandResult` (`dsh-api-remotes/lib/client.js`, the `commands/execute`
		* descriptor). **The settlement is passed through**, because `/agent` reports
		* every dispatch failure as `kind: 'error'` with the reason the user needs —
		* an absent Codex backend, a reference that matches nothing, a refused
		* dispatch. Reporting those as success is the one thing this translation must
		* never do: the plan's §29 "Backend Missing" asks for a clear error, and a
		* failed dispatch settles as an error so the composer keeps the draft (and the
		* claim) instead of consuming it.
		*
		* This deliberately departs from `dsh-client-ui-commands.execute` in one place:
		* that client returns plain success for a handler error when the draft carries
		* no attachments, relying on the Host's `command/done` log rendering as a chat
		* command card. The card is a second surface, not a substitute: the plan's §29
		* asks `@代码专家` to *return* a clear error, and a success settlement also
		* consumes the draft and the claim, so retrying after installing the backend
		* would mean retyping the whole task.
		*
		* Success carries no text on purpose: `SubmitOutcome.text` is optional, the
		* platform's own command client omits it, and a success settlement renders as
		* an `info` notice — echoing the child Agent's whole report into the composer
		* would duplicate the card.
		*
		* @param {any} commands - the mounted `remote.commands` namespace.
		* @param {string} sessionId - the Session scope of the call.
		* @param {string} line - the complete slash-command line.
		* @param {readonly any[]} attachments - serialized draft attachments.
		* @returns {Promise<{ kind: 'success'|'error', text?: string }>} the outcome.
		*/
		async function runAgentLine(commands, sessionId, line, attachments) {
			const result = await commands.execute(sessionId, line, attachments ?? []);
			if (result !== null && typeof result === "object" && result.ok === false) {
				const failure = result.error || {};
				throw new Error("command.execute failed: " + (failure.code || "unknown") + ": " + (failure.message || ""));
			}
			const value = result !== null && typeof result === "object" && "ok" in result ? result.value : result;
			if (value === void 0) return {
				kind: "error",
				text: "unknown or malformed command: " + line
			};
			const settled = value !== null && typeof value === "object" ? value.result : void 0;
			if (settled === null || typeof settled !== "object") return {
				kind: "error",
				text: "malformed command result: " + line
			};
			if (settled.kind === "success") return { kind: "success" };
			return {
				kind: "error",
				text: typeof settled.text === "string" && settled.text !== "" ? settled.text : "command failed: " + line
			};
		}
		/**
		* Build the claim a mention produces.
		*
		* The claim's `token` is the spelling the draft keeps (`@码农 `), while the
		* line that actually runs is the command's own (`/agent coding …`). Keeping
		* the two apart is what lets a user write in Chinese and still reach a
		* stable, typeable key.
		*
		* @param {object} input - the claim inputs.
		* @param {any} input.commands - the mounted `remote.commands` namespace.
		* @param {string} input.sessionId - the Session the call is scoped to.
		* @param {string} input.key - the Subagent's key.
		* @param {string} input.shown - the spelling kept in the draft.
		* @param {string} input.askForTask - copy used when Enter arrives with no task.
		* @returns {any} the `CommandClaim`.
		*/
		function mentionClaim({ commands, sessionId, key, shown, askForTask }) {
			return {
				name: MENTION_AGENT_COMMAND,
				token: "@" + shown + " ",
				hint: askForTask + " /agent " + key,
				submit: async (args, _actx, attachments) => {
					if ((typeof args === "string" ? args.trim() : "") === "") return {
						kind: "error",
						text: askForTask
					};
					return runAgentLine(commands, sessionId, "/agent " + key + " " + args, attachments);
				}
			};
		}
		/**
		* Create the `@` trigger source.
		*
		* @param {object} deps - the source's dependencies.
		* @param {any} deps.remote - the `remote.workspaceProfile` namespace.
		* @param {any} deps.commands - the `remote.commands` namespace.
		* @param {Function} deps.t - the locale lookup.
		* @returns {any} the `InputTriggerSource`.
		*/
		function createMentionSource({ remote, commands, t }) {
			return {
				trigger: "@",
				name: MENTION_SOURCE_NAME,
				showGroupTitle: false,
				async candidates(session, req) {
					if (req.position !== "leading") return [];
					const state = await loadMentions(remote, session.sessionId);
					if (req.signal !== void 0 && req.signal.aborted) return [];
					if (state.status !== "ready") return [];
					return mentionRows(state.items, req.query, t("mentionGroup"));
				},
				onPick(pick) {
					if (pick.position !== "leading") return void 0;
					const key = typeof pick.candidate.value === "string" && pick.candidate.value !== "" ? pick.candidate.value : pick.candidate.name;
					const shown = typeof pick.candidate.label === "string" && pick.candidate.label !== "" ? pick.candidate.label : key;
					return { claim: mentionClaim({
						commands,
						sessionId: pick.session.sessionId,
						key,
						shown,
						askForTask: t("mentionNeedsTask")
					}) };
				},
				matchSpace(session, token) {
					if (typeof token !== "string" || !token.startsWith("@")) return void 0;
					const state = MENTION_STATES.get(session.sessionId);
					if (state === void 0 || state.status !== "ready") return void 0;
					const found = matchMentionReference(state.items, token.slice(1));
					if (!found.ok) return void 0;
					return { claim: mentionClaim({
						commands,
						sessionId: session.sessionId,
						key: found.item.key,
						shown: found.item.name,
						askForTask: t("mentionNeedsTask")
					}) };
				},
				async matchEnter(session, line, signal) {
					const parsed = parseMentionLine(line);
					if (parsed === null) return void 0;
					const state = await loadMentions(remote, session.sessionId);
					if (state.status !== "ready") return void 0;
					const found = matchMentionReference(state.items, parsed.reference);
					if (found.ok !== true) {
						if (found.reason !== "ambiguous") return void 0;
						throw new Error(t("mentionAmbiguous", {
							name: parsed.reference,
							keys: found.keys.join(", ")
						}));
					}
					return { claim: mentionClaim({
						commands,
						sessionId: session.sessionId,
						key: found.item.key,
						shown: found.item.name,
						askForTask: t("mentionNeedsTask")
					}) };
				},
				warm(session) {
					loadMentions(remote, session.sessionId).catch(() => {});
				},
				lexicon(session) {
					const state = MENTION_STATES.get(session.sessionId);
					if (state === void 0 || state.status !== "ready") return void 0;
					return state.items.map((item) => item.key);
				},
				subscribeLexicon(session, listener) {
					const state = mentionState(session.sessionId);
					state.listeners.add(listener);
					return () => {
						state.listeners.delete(listener);
					};
				}
			};
		}
		//#endregion
		//#region src/client/profile/runtime.js
		/**
		* Mount the always-on client runtime: the Remote namespace contribution
		* and the locale dictionaries.
		*
		* Always-on because the manage dialog reads the feature flags and the
		* stored configuration through `remote.workspaceProfile` even while the
		* profile feature is off — the host keeps the service mounted for the
		* same reason. Mounting the namespace FIRST is load-bearing: a pending
		* `ctx.inject` reports nothing, the dependent mounts simply never happen.
		*
		* @param {any} ctx - the client cordis context.
		* @returns {void}
		*/
		function mountProfileRuntime(ctx) {
			ctx.effect(async () => {
				const dispose = await ctx.remote.$mount(TYPERT_REMOTE);
				return () => dispose();
			}, "workplace-pro: mount the workspaceProfile Remote namespace");
			ctx.effect(() => ctx.locale.register(NS, DICTS), "workplace-pro: workspace copy dictionaries");
		}
		/**
		* Mount the `@子代理` source (profile feature on).
		*
		* Nested inside `ctx.inject(['remote.workspaceProfile'], …)` on purpose:
		* read as `ctx.remote.workspaceProfile` from an independent inject, the
		* source can be constructed before the mount above has resolved, and
		* would then hold `undefined` for the lifetime of the page.
		*
		* @param {any} ctx - the client cordis context.
		* @returns {void}
		*/
		function mountProfileMentions(ctx) {
			invalidateMentions();
			const t = ctx.locale.bind(NS);
			const handle = ctx.inject(["remote.workspaceProfile"], (scoped) => {
				const profileRemote = scoped.remote.workspaceProfile;
				scoped.inject(["inputTriggers", "remote.commands"], (mentionCtx) => {
					const source = createMentionSource({
						remote: profileRemote,
						commands: mentionCtx.remote.commands,
						t
					});
					mentionCtx.effect(() => mentionCtx.inputTriggers.registerSource(source), "workplace-pro: @ subagent source");
					mentionCtx.remote.$on("settings/document-updated", (ns) => {
						if (ns === "workplace-pro") invalidateMentions();
					});
					mentionCtx.on("connection/reset", () => invalidateMentions());
				});
			});
			return () => handle.dispose();
		}
		//#endregion
		//#region src/client/profile/skills.js
		const SKILL_PAGE = 60;
		function SkillsBlock({ t, skills, onRefresh }) {
			const [query, setQuery] = (0, react.useState)("");
			const [limit, setLimit] = (0, react.useState)(SKILL_PAGE);
			(0, react.useEffect)(() => {
				setLimit(SKILL_PAGE);
			}, [query, skills]);
			if (skills === null) return (0, react_jsx_runtime.jsx)(Card, {
				grow: true,
				children: (0, react_jsx_runtime.jsx)("div", {
					style: s.empty,
					children: t("loading")
				})
			});
			const rows = (skills.rows ?? []).filter((row) => (row.source === "project-dsh" || row.source === "project-agents") && typeof row.path === "string");
			const needle = query.trim().toLowerCase();
			const filtered = needle === "" ? rows : rows.filter((row) => row.name.toLowerCase().includes(needle) || (row.description || "").toLowerCase().includes(needle));
			const visible = filtered.slice(0, limit);
			const more = filtered.length - visible.length;
			const header = (0, react_jsx_runtime.jsxs)("div", {
				className: C.searchRow,
				children: [(0, react_jsx_runtime.jsx)("input", {
					style: {
						...s.input,
						...s.search
					},
					placeholder: t("skillsSearch"),
					value: query,
					"aria-label": t("skillsSearch"),
					onChange: (event) => setQuery(event.target.value)
				}), (0, react_jsx_runtime.jsx)(Button$9, {
					onClick: onRefresh,
					children: t("refreshSkills")
				})]
			});
			return (0, react_jsx_runtime.jsxs)(Card, {
				grow: true,
				children: [
					(0, react_jsx_runtime.jsx)("div", {
						style: s.hint,
						children: t("workspaceSkillLocation")
					}),
					header,
					skills.available === false || skills.complete === false ? (0, react_jsx_runtime.jsx)("div", {
						style: s.notice(WARN),
						children: skills.message || t(skills.available === false ? "skillsUnavailable" : "skillsIncomplete")
					}) : null,
					filtered.length === 0 && skills.available !== false && skills.complete !== false ? (0, react_jsx_runtime.jsx)("div", {
						style: s.empty,
						children: t(needle === "" ? "skillsEmpty" : "skillsNoMatch")
					}) : null,
					filtered.length === 0 ? null : (0, react_jsx_runtime.jsx)("div", {
						className: C.skillList,
						onScroll: (event) => {
							const el = event.target;
							if (more > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 120) setLimit((current) => current + SKILL_PAGE);
						},
						children: visible.map((row) => (0, react_jsx_runtime.jsxs)("div", {
							key: row.name,
							className: C.gridCell,
							title: [
								row.name,
								row.description,
								row.path
							].filter(Boolean).join("\n"),
							children: [(0, react_jsx_runtime.jsx)("span", {
								style: {
									...s.rowName,
									overflow: "hidden",
									textOverflow: "ellipsis",
									whiteSpace: "nowrap"
								},
								children: row.name
							}), (0, react_jsx_runtime.jsx)("span", {
								style: s.hint,
								children: row.source === "project-dsh" ? ".dsh/skills" : ".agents/skills"
							})]
						}))
					})
				]
			});
		}
		function hasStoredPolicy(workspace) {
			const policy = workspace?.policy;
			return policy?.onboardingStatus === "configured" || Object.values(policy?.skillOverrides ?? {}).includes("recommended") || (policy?.subagents ?? []).length > 0;
		}
		//#endregion
		//#region src/client/profile/templates.js
		/** Role presets for the create dialog. Model routing is selected by the user. */
		const SUBAGENT_TEMPLATES = [
			{
				id: "code-architect",
				label: "规划师",
				key: "code-architect",
				name: "规划师",
				backend: "spawn",
				description: "走读项目现状和约束，澄清目标与非目标，比较方案，拆解任务、依赖与风险，给出实施顺序和可验证的验收标准。",
				instructions: "先从工作区规则、项目记忆和实际代码核对关键假设。交付可交办的计划，写明改动范围、验证方式和待决事项。实施另有授权时再动代码。"
			},
			{
				id: "coding",
				label: "主力码农",
				key: "coding",
				name: "主力码农",
				backend: "spawn",
				description: "负责主要工程实现。阅读代码、复现与定位问题、沿用现有实现修改代码和配置，并运行相关测试、构建或实机验证。",
				instructions: "按已经明确的目标和项目规则完成改动。报告改了什么、实际跑过哪些验证、结果如何，以及还需要什么验证或交接。"
			},
			{
				id: "code-expert",
				label: "复合校验",
				key: "code-expert",
				name: "复合校验",
				backend: "spawn",
				description: "独立验收工程交付，交叉核查需求覆盖、代码、测试及真实运行。根据改动复核边界、旧数据、失败恢复、兼容性和潜在回归。",
				instructions: "优先复跑关键路径，用正常与反例输入核对结果。按影响报告发现，附复现条件、定位和实际证据，区分通过、需修正及未覆盖项。"
			},
			{
				id: "assist",
				label: "律师助理",
				key: "assist",
				name: "律师助理",
				backend: "spawn",
				description: "负责诉讼材料的搜索、整理、去重、编目、OCR、摘录、时间线和表格整理，为律师交付可追溯的材料底稿。",
				instructions: "保留原件和来源定位，逐项标明文件、页码或其他可复查位置。用可用工具处理扫描件，核对识别质量并标记疑文、缺件和冲突，留待律师作实体判断。"
			},
			{
				id: "reviewer",
				label: "诉讼合伙人",
				key: "reviewer",
				name: "诉讼合伙人",
				backend: "spawn",
				description: "对诉讼方案、意见和文书作最终专业复核，检查请求与立场、事实证据、适用依据、程序风险及对方最有力的反驳。",
				instructions: "按项目目标和已核实材料独立判断。先指出影响结论或提交的缺口，写明核对来源和修改位置，给出可定稿、需修改或待补证的意见，供负责人决定。"
			}
		];
		/** Applying any preset clears the previous route so it can be chosen for this role. */
		function templateFormPatch(template) {
			return {
				backend: template.backend,
				key: template.key,
				name: template.name,
				description: template.description,
				instructions: template.instructions,
				provider: "",
				model: "",
				reasoningEffort: ""
			};
		}
		/**
		* The `subagent` payload one save from the editor produces.
		*
		* Extracted from `SubagentDialog` for the same reason {@link templateFormPatch}
		* is: the dialog exists only while it is open, and every static tree this
		* bundle's tests can build has it closed — so a rule written inline in its
		* `onSubmit` call is observable only in a real browser. This rule is the one
		* that must not be got wrong, because getting it wrong moves an existing
		* definition to a different transport on its first save.
		*
		* **`backend` is written by a create and by nothing else**, and the asymmetry
		* is the point:
		*
		* - a **create** states `spawn`. Since 0.6.1 removed the 执行方式 control this
		*   is the only backend a create can produce, and stating it explicitly is
		*   0.6.0's own save behaviour — a fresh record never depends on the
		*   compatibility reading of an absent field.
		* - an **edit** states no backend at all. The editor no longer presents the
		*   field, so it has no answer to give; `updateDefinition` keeps the stored
		*   value when the patch omits the key, which is what leaves a definition
		*   stored as `backend: 'codex'` on Codex instead of quietly moving it to
		*   `spawn` — the silent transport substitution this plugin exists to refuse.
		*
		* `provider` / `model` / `reasoningEffort` are absent for a Codex definition,
		* which has no DSH route: an empty `provider` would look like a route the user
		* failed to finish, and the Host's own validation reads an empty one as missing.
		*
		* @param {{ id?: string, key: string, name: string, description: string, provider: string, model: string, reasoningEffort: string, instructions: string, enabled: boolean }} form - the dialog's form state.
		* @param {boolean} creating - whether this save creates a definition (the dialog's `mode === 'create'`).
		* @param {boolean} onCodex - whether the definition being edited is stored on the Codex backend.
		* @returns {any} the `putSubagent` payload.
		*/
		function subagentFormPayload(form, creating, onCodex) {
			return {
				...form.id === void 0 ? {} : { id: form.id },
				...form.key === "" ? {} : { key: form.key },
				name: form.name,
				description: form.description,
				...creating ? { backend: "spawn" } : {},
				...onCodex ? {} : {
					provider: form.provider,
					model: form.model,
					reasoningEffort: form.reasoningEffort === "" ? void 0 : form.reasoningEffort,
					...form.agentPreset === void 0 ? {} : { agentPreset: form.agentPreset.trim() }
				},
				instructions: form.instructions,
				enabled: form.enabled
			};
		}
		//#endregion
		//#region src/client/profile/subagents.js
		/**
		* One Workspace Subagent, as a card.
		*
		* ## What changed and why
		*
		* This was a bare flex line — name, route, and four equal-weight buttons — with
		* the key invisible and the description reachable only through a tooltip. Three
		* things were wrong with that:
		*
		* - **The key was hidden.** `key` is what the model passes to
		*   `workspace_subagent`; it is the identity this whole feature turns on, and it
		*   appeared nowhere on the page. It is now a monospace chip.
		* - **The description was hidden.** It is the Subagent's "职责" line, injected
		*   into the child as its persona. It is now visible and truncates.
		* - **Four buttons flattened the hierarchy.** 禁用 sat at the same weight as
		*   删除, and it was a *state* among *actions*. The state is now the same switch
		*   the Skills tab uses — one control, one meaning, shared across both tabs.
		*
		* The write path is unchanged: the switch calls the same `onToggle` the 禁用
		* button did, which `putSubagent`s the definition with `enabled` inverted.
		*/
		function SubagentCard({ t, definition, busy, onEdit, onToggle, onDuplicate, onRemove }) {
			const enabled = definition.enabled !== false;
			const route = typeof definition.routeLabel === "string" ? definition.routeLabel : definition.backend === "codex" ? "Codex" : definition.provider + "/" + definition.model + (definition.reasoningEffort ? " · " + definition.reasoningEffort : "");
			return (0, react_jsx_runtime.jsxs)("div", {
				className: C.subCard,
				style: { opacity: enabled ? 1 : .65 },
				children: [(0, react_jsx_runtime.jsxs)("div", {
					className: C.subTop,
					children: [
						(0, react_jsx_runtime.jsx)("span", {
							className: C.subName,
							style: { textDecoration: enabled ? "none" : "line-through" },
							children: definition.name
						}),
						(0, react_jsx_runtime.jsx)("span", {
							className: C.subKey,
							title: t("fKey"),
							children: definition.key
						}),
						(0, react_jsx_runtime.jsx)("span", {
							className: C.subRoute,
							title: route,
							children: route
						}),
						(0, react_jsx_runtime.jsx)("button", {
							type: "button",
							role: "switch",
							className: C.switchBtn + " wsp7k_toggleSwitch",
							"aria-checked": enabled,
							"aria-label": definition.name + " — " + (enabled ? t("stateEnabled") : t("stateDisabled")),
							disabled: busy,
							title: t("fEnabled"),
							onClick: () => onToggle()
						})
					]
				}), (0, react_jsx_runtime.jsxs)("div", {
					className: C.subBottom,
					children: [(0, react_jsx_runtime.jsx)("span", {
						className: C.subDesc,
						title: definition.description || "",
						children: definition.description || "—"
					}), (0, react_jsx_runtime.jsxs)("div", {
						className: C.subActions,
						children: [
							(0, react_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: busy,
								onClick: onEdit,
								children: t("edit")
							}),
							(0, react_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: busy,
								onClick: onDuplicate,
								children: t("duplicate")
							}),
							(0, react_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: busy,
								onClick: onRemove,
								children: t("remove")
							})
						]
					})]
				})]
			});
		}
		function SubagentDialog({ t, models, mode, initial, validateRoute, onCancel, onSubmit }) {
			const [form, setForm] = (0, react.useState)(() => ({
				id: initial ? initial.id : void 0,
				key: initial ? initial.key : "",
				name: initial ? initial.name : "",
				description: initial ? initial.description : "",
				backend: initial && initial.backend === "codex" ? "codex" : "spawn",
				provider: initial ? initial.provider || "" : "",
				model: initial ? initial.model || "" : "",
				reasoningEffort: initial ? initial.reasoningEffort || "" : "",
				agentPreset: initial ? initial.agentPreset || "" : "",
				instructions: initial ? initial.instructions || "" : "",
				enabled: initial ? initial.enabled : true
			}));
			const [route, setRoute] = (0, react.useState)(null);
			const [busy, setBusy] = (0, react.useState)(false);
			/**
			* Which template is selected. Held only so the control can show what was
			* picked: choosing a template writes the fields and nothing more, so the
			* form stays the single source of truth for what will be saved.
			*/
			const [templateId, setTemplateId] = (0, react.useState)("");
			const providers = models && models.providers || [];
			const provider = providers.find((entry) => entry.provider === form.provider) || null;
			const modelEntry = provider ? (provider.models || []).find((entry) => entry.id === form.model) || null : null;
			const efforts = modelEntry ? modelEntry.efforts || [] : [];
			const isCodex = form.backend === "codex";
			const update = (0, react.useCallback)((patch) => setForm((current) => Object.assign({}, current, patch)), []);
			const applyTemplate = (0, react.useCallback)((id) => {
				setTemplateId(id);
				const template = SUBAGENT_TEMPLATES.find((entry) => entry.id === id);
				if (template !== void 0) update(templateFormPatch(template));
			}, [update]);
			(0, react.useEffect)(() => {
				if (isCodex) {
					setRoute(null);
					return;
				}
				if (form.provider === "" || form.model === "") {
					setRoute(null);
					return;
				}
				let alive = true;
				setRoute({ state: "checking" });
				(async () => {
					try {
						const value = unwrap(await validateRoute(form.provider, form.model, form.reasoningEffort));
						if (alive) setRoute(Object.assign({ state: value && value.available ? "ok" : "bad" }, value || {}));
					} catch (error) {
						if (alive) setRoute({
							state: "bad",
							reason: failureOf(error).message
						});
					}
				})();
				return () => {
					alive = false;
				};
			}, [
				isCodex,
				form.provider,
				form.model,
				form.reasoningEffort,
				validateRoute
			]);
			const created = mode === "create";
			const submit = (0, react.useCallback)(async () => {
				setBusy(true);
				try {
					await onSubmit(subagentFormPayload(form, created, isCodex));
				} finally {
					setBusy(false);
				}
			}, [
				form,
				created,
				isCodex,
				onSubmit
			]);
			return (0, react_jsx_runtime.jsx)("div", {
				className: C.modalBackdrop,
				onClick: (event) => {
					if (event.target === event.currentTarget) onCancel();
				},
				children: (0, react_jsx_runtime.jsxs)("div", {
					className: C.modalPanel,
					"data-workspace-profile": "dialog",
					children: [
						(0, react_jsx_runtime.jsx)("h3", {
							className: C.modalTitle,
							children: created ? t("addTitle") : t("editTitle")
						}),
						created ? (0, react_jsx_runtime.jsxs)("div", {
							className: C.fieldStack,
							children: [
								(0, react_jsx_runtime.jsx)("label", {
									className: C.fieldStackLabel,
									children: t("fTemplate")
								}),
								(0, react_jsx_runtime.jsx)(Select, {
									className: C.control,
									style: s.select,
									"aria-label": t("fTemplate"),
									value: templateId,
									onChange: (event) => applyTemplate(event.target.value),
									children: [(0, react_jsx_runtime.jsx)("option", {
										key: "",
										value: "",
										children: t("templateNone")
									})].concat(SUBAGENT_TEMPLATES.map((template) => (0, react_jsx_runtime.jsx)("option", {
										key: template.id,
										value: template.id,
										children: template.label
									})))
								}),
								(0, react_jsx_runtime.jsx)("div", {
									className: C.fieldStackHint,
									children: t("templateHint")
								})
							]
						}) : null,
						(0, react_jsx_runtime.jsxs)("div", {
							className: C.fieldRow,
							children: [(0, react_jsx_runtime.jsxs)("div", {
								className: C.fieldStack,
								children: [
									(0, react_jsx_runtime.jsx)("label", {
										className: C.fieldStackLabel,
										children: t("fName")
									}),
									(0, react_jsx_runtime.jsx)("input", {
										className: C.control,
										style: s.input,
										value: form.name,
										onChange: (event) => update({ name: event.target.value })
									}),
									(0, react_jsx_runtime.jsx)("div", {
										className: C.fieldStackHint,
										children: t("nameHint")
									})
								]
							}), (0, react_jsx_runtime.jsxs)("div", {
								className: C.fieldStack,
								children: [
									(0, react_jsx_runtime.jsx)("label", {
										className: C.fieldStackLabel,
										children: t("fKey")
									}),
									(0, react_jsx_runtime.jsx)("input", {
										className: C.control,
										style: Object.assign({}, s.input, created ? {} : { opacity: .6 }),
										value: form.key,
										disabled: !created,
										placeholder: "case-researcher",
										onChange: (event) => update({ key: event.target.value })
									}),
									(0, react_jsx_runtime.jsx)("div", {
										className: C.fieldStackHint,
										children: created ? t("keyHint") : t("keyLocked")
									})
								]
							})]
						}),
						isCodex ? null : (0, react_jsx_runtime.jsxs)("div", {
							className: C.fieldStack,
							children: [
								(0, react_jsx_runtime.jsx)("label", {
									className: C.fieldStackLabel,
									children: t("fRoute")
								}),
								(0, react_jsx_runtime.jsxs)("div", {
									className: C.routeRow,
									children: [
										(0, react_jsx_runtime.jsx)(Select, {
											className: C.control,
											style: s.select,
											"aria-label": t("fProvider"),
											value: form.provider,
											onChange: (event) => update({
												provider: event.target.value,
												model: "",
												reasoningEffort: ""
											}),
											children: [(0, react_jsx_runtime.jsx)("option", {
												key: "",
												value: "",
												children: t("fProvider") + " —"
											})].concat(providers.map((entry) => (0, react_jsx_runtime.jsx)("option", {
												key: entry.provider,
												value: entry.provider,
												children: entry.providerName || entry.provider
											})))
										}),
										(0, react_jsx_runtime.jsx)(Select, {
											className: C.control,
											style: s.select,
											"aria-label": t("fModel"),
											value: form.model,
											disabled: provider === null,
											onChange: (event) => update({
												model: event.target.value,
												reasoningEffort: ""
											}),
											children: [(0, react_jsx_runtime.jsx)("option", {
												key: "",
												value: "",
												children: t("fModel") + " —"
											})].concat((provider ? provider.models || [] : []).map((entry) => (0, react_jsx_runtime.jsx)("option", {
												key: entry.id,
												value: entry.id,
												children: entry.name
											})))
										}),
										(0, react_jsx_runtime.jsx)(Select, {
											className: C.control,
											style: s.select,
											"aria-label": t("fEffort"),
											value: form.reasoningEffort,
											disabled: efforts.length === 0,
											onChange: (event) => update({ reasoningEffort: event.target.value }),
											children: [(0, react_jsx_runtime.jsx)("option", {
												key: "",
												value: "",
												children: efforts.length === 0 ? t("fEffort") + " —" : t("effortDefault")
											})].concat(efforts.map((entry) => (0, react_jsx_runtime.jsx)("option", {
												key: entry.id,
												value: entry.id,
												children: entry.name
											})))
										})
									]
								}),
								route !== null ? (0, react_jsx_runtime.jsx)("div", {
									className: C.notice + " " + (route.state === "ok" ? C.noticeOk : route.state === "checking" ? C.noticeNeutral : C.noticeError),
									children: route.state === "checking" ? t("routeChecking") : route.state === "ok" ? t("routeOk") : t("routeBad") + "：" + (route.reason || "")
								}) : null
							]
						}),
						(0, react_jsx_runtime.jsxs)("div", {
							className: C.fieldStack,
							children: [
								(0, react_jsx_runtime.jsx)("label", {
									className: C.fieldStackLabel,
									children: t("fDescription")
								}),
								(0, react_jsx_runtime.jsx)("textarea", {
									style: s.textarea,
									value: form.description,
									onChange: (event) => update({ description: event.target.value })
								}),
								(0, react_jsx_runtime.jsx)("div", {
									className: C.fieldStackHint,
									children: t("descHint")
								})
							]
						}),
						!isCodex && (0, react_jsx_runtime.jsxs)("div", {
							className: C.fieldStack,
							children: [
								(0, react_jsx_runtime.jsx)("label", {
									className: C.fieldStackLabel,
									htmlFor: "workspace-subagent-preset",
									children: t("fAgentPreset")
								}),
								(0, react_jsx_runtime.jsx)("input", {
									id: "workspace-subagent-preset",
									style: s.input,
									value: form.agentPreset,
									maxLength: 200,
									onChange: (event) => update({ agentPreset: event.target.value })
								}),
								(0, react_jsx_runtime.jsx)("span", {
									className: C.fieldStackHint,
									children: t("agentPresetHint")
								})
							]
						}),
						(0, react_jsx_runtime.jsxs)("div", {
							className: C.fieldStack,
							children: [
								(0, react_jsx_runtime.jsx)("label", {
									className: C.fieldStackLabel,
									children: t("fInstructions")
								}),
								(0, react_jsx_runtime.jsx)("textarea", {
									style: s.textarea,
									value: form.instructions,
									onChange: (event) => update({ instructions: event.target.value })
								}),
								(0, react_jsx_runtime.jsx)("div", {
									className: C.fieldStackHint,
									children: t("instructionsHint")
								})
							]
						}),
						(0, react_jsx_runtime.jsxs)("div", {
							className: C.fieldStack,
							children: [(0, react_jsx_runtime.jsx)("label", {
								className: C.fieldStackLabel,
								children: t("fEnabled")
							}), (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								role: "switch",
								className: C.switchBtn,
								"aria-checked": form.enabled,
								"aria-label": t("fEnabled"),
								onClick: () => update({ enabled: !form.enabled })
							})]
						}),
						(0, react_jsx_runtime.jsxs)("div", {
							className: C.footer,
							children: [(0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: C.discard,
								onClick: onCancel,
								children: t("cancel")
							}), (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: C.save,
								disabled: busy || form.name.trim() === "" || form.description.trim() === "" || !isCodex && (form.provider === "" || form.model === ""),
								onClick: () => {
									submit();
								},
								children: created ? t("create") : t("save")
							})]
						})
					]
				})
			});
		}
		//#endregion
		//#region src/client/profile/injection.js
		/**
		* The dialog behind the 查看 button: the literal prompt text.
		*
		* ## Why this is worth a dialog
		*
		* The Profile and Perspective sections are registered against `systemPrompt`
		* and, once registered, they are invisible: they appear in a session
		* transcript and nowhere else. "Is this actually in effect, or is it just a
		* UI?" is therefore a reasonable question with no on-screen answer, and the
		* honest fix is to show the text rather than to ask for trust.
		*
		* The text comes from the Host, composed by the same three functions the
		* prompt sections call — this component renders, it never re-derives. That
		* matters: a preview assembled here from the page's own fields would be a
		* second implementation of the thing it claims to show.
		*
		* ## Three things it must never imply
		*
		* - That the form above is in effect. It is a draft; the sections shown are
		*   the stored ones, and `injectionDirty` says so when they differ.
		* - That the Workspace default is what a live session uses: a session may
		*   hold a `/perspective` override this Workspace-scoped read cannot see.
		* - That an empty body means "nothing configured": the Profile texts load
		*   asynchronously, so an empty composition may be a not-yet-loaded one.
		*
		* @param {object} props - the props.
		* @param {Function} props.t - the locale lookup.
		* @param {{ state: string, value?: any, error?: Error }} props.result - the loaded preview.
		* @param {boolean} props.dirty - whether the form holds unsaved edits.
		* @param {boolean} props.copied - whether the copy just succeeded.
		* @param {Function} props.onCopy - copy the whole composition.
		* @param {Function} props.onClose - dismiss the dialog.
		* @returns {any} the dialog element.
		*/
		function InjectionDialog({ t, result, dirty, copied, onCopy, onClose }) {
			const label = (id) => id === "workspace-profile:context" ? t("injectionSectionContext") : id === "workspace-profile:perspective" ? t("injectionSectionPerspective") : t("injectionSectionAgents");
			/**
			* The verdict, composed from the Host's own answer.
			*
			* Derived from `saved.parts` rather than decided again here: the Host is
			* the only place that knows which of the three sections came out non-empty,
			* and a second opinion in the browser is how the page came to disagree with
			* the runtime in the first place. Reported per part, because the expert
			* directory is not gated on a Profile: a Workspace that injects no Profile
			* can still be advertising its Subagents, and calling that "not injected"
			* would be false.
			*
			* @param {any} group - one composition from the Host.
			* @param {string} onboardingStatus - the Workspace's stored status.
			* @returns {{ active: boolean, text: string }|null} the verdict.
			*/
			const verdictOf = (group, onboardingStatus) => {
				if (group === null || group === void 0) return null;
				if (group.active !== true) return {
					active: false,
					text: onboardingStatus === "skipped" ? t("injectionOffSkipped") : onboardingStatus === "configured" ? t("injectionNone") : t("injectionOffNoProfile")
				};
				const named = [];
				if (group.parts.profile) named.push(t("profile"));
				if (group.parts.perspective) named.push(t("perspective"));
				if (group.parts.agents) named.push(t("injectionSectionAgents"));
				return {
					active: true,
					text: named.join(" + ")
				};
			};
			/**
			* What went wrong, in the terms the reader can act on.
			*
			* A 404 naming this exact method means the client bundle is newer than the
			* Host: the browser half hot-reloads, the Host half does not. Reporting the
			* raw transport failure would read as "the plugin is broken" when the
			* actual fix is to restart DSH.
			*
			* @returns {string} the message to show.
			*/
			const failureText = () => {
				const message = result.error ? result.error.message : "";
				if (/previewInjection/.test(message) && /(404|transport failure)/i.test(message)) return t("injectionNeedsRestart");
				return t("injectionLoadFailed") + "：" + message;
			};
			const verdict = result.state === "ready" && result.value && result.value.available !== false ? verdictOf(result.value.saved, result.value.onboardingStatus) : null;
			/**
			* One composition — the stored one, or the one a save would produce.
			*
			* Empty sections are shown rather than dropped. Hiding them would make
			* "this part is not injected" indistinguishable from "this part does not
			* exist", which is the confusion this dialog exists to remove.
			*/
			const render = (group, heading) => (0, react_jsx_runtime.jsxs)("div", {
				style: s.previewGroup,
				children: [
					(0, react_jsx_runtime.jsx)("div", {
						style: s.previewHead,
						children: [(0, react_jsx_runtime.jsx)("strong", {
							style: { fontSize: FONT_SECONDARY },
							children: heading
						}), (0, react_jsx_runtime.jsx)("span", {
							style: s.hint,
							children: group.totalChars + " " + t("injectionChars")
						})]
					}),
					group.active ? null : (0, react_jsx_runtime.jsx)("div", {
						style: s.notice(WARN),
						children: t("injectionNone")
					}),
					...group.sections.map((section) => (0, react_jsx_runtime.jsxs)("div", {
						key: section.id,
						style: s.previewSection,
						children: [(0, react_jsx_runtime.jsxs)("div", {
							style: s.previewHead,
							children: [
								(0, react_jsx_runtime.jsx)("span", {
									style: {
										fontSize: FONT_SECONDARY,
										color: LABEL_SECONDARY
									},
									children: label(section.id)
								}),
								(0, react_jsx_runtime.jsx)("span", {
									className: C.subKey,
									children: section.id
								}),
								(0, react_jsx_runtime.jsx)("span", {
									style: s.hint,
									children: section.chars + " " + t("injectionChars")
								})
							]
						}), (0, react_jsx_runtime.jsx)("pre", {
							style: s.previewText,
							children: section.text === "" ? t("injectionEmptySection") : section.text
						})]
					}))
				]
			});
			return (0, react_jsx_runtime.jsx)("div", {
				className: C.modalBackdrop,
				onClick: (event) => {
					if (event.target === event.currentTarget) onClose();
				},
				children: (0, react_jsx_runtime.jsxs)("div", {
					className: C.modalPanel,
					"data-workspace-profile": "injection-dialog",
					children: [
						(0, react_jsx_runtime.jsx)("h3", {
							className: C.modalTitle,
							children: t("injectionTitle")
						}),
						result.state === "loading" ? (0, react_jsx_runtime.jsx)("div", {
							style: s.empty,
							children: t("loading")
						}) : result.state === "error" ? (0, react_jsx_runtime.jsxs)("div", {
							style: s.previewGroup,
							children: [(0, react_jsx_runtime.jsx)("div", {
								style: s.notice(ERROR),
								children: failureText()
							})]
						}) : result.value && result.value.available === false ? (0, react_jsx_runtime.jsx)("div", {
							style: s.notice(ERROR),
							children: t("injectionUnavailable") + (result.value.message || "")
						}) : (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
							verdict !== null && verdict !== void 0 ? (0, react_jsx_runtime.jsxs)("div", {
								style: s.previewHead,
								children: [(0, react_jsx_runtime.jsx)(Pill, {
									colour: verdict.active ? SUCCESS : WARN,
									children: verdict.active ? t("injectionOn") : t("injectionOff")
								}), (0, react_jsx_runtime.jsx)("span", {
									style: { fontSize: FONT_SECONDARY },
									children: verdict.text
								})]
							}) : null,
							dirty ? (0, react_jsx_runtime.jsx)("div", {
								style: s.notice(WARN),
								children: t("injectionDirty")
							}) : null,
							result.value.textsLoaded === false ? (0, react_jsx_runtime.jsx)("div", {
								style: s.notice(WARN),
								children: t("injectionNotLoaded")
							}) : null,
							render(result.value.saved, t("injectionStoredTitle")),
							result.value.draft === null || result.value.draft === void 0 ? null : result.value.draft.valid === false ? (0, react_jsx_runtime.jsxs)("div", {
								style: s.previewGroup,
								children: [(0, react_jsx_runtime.jsx)("div", {
									style: s.previewHead,
									children: (0, react_jsx_runtime.jsx)("strong", {
										style: { fontSize: FONT_SECONDARY },
										children: t("injectionDraftTitle")
									})
								}), (0, react_jsx_runtime.jsx)("div", {
									style: s.notice(WARN),
									children: t("injectionDraftInvalid") + result.value.draft.invalidReason
								})]
							}) : render(result.value.draft, t("injectionDraftTitle")),
							(0, react_jsx_runtime.jsx)("div", {
								style: s.hint,
								children: t("injectionOverrideNote")
							})
						] }),
						(0, react_jsx_runtime.jsxs)("div", {
							className: C.footer,
							children: [(0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: C.discard,
								onClick: onClose,
								children: t("injectionClose")
							}), (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: C.discard,
								disabled: result.state !== "ready" || !result.value || result.value.available === false,
								onClick: onCopy,
								children: copied ? t("injectionCopied") : t("injectionCopy")
							})]
						})
					]
				})
			});
		}
		//#endregion
		//#region src/client/profile/prompt-presets.js
		function PromptPresetEditor({ t, profiles, catalog, editor, preset, notice, busy, writable, dirty, onToggle, onSelect, onEdit, onSave, onReload }) {
			const expanded = editor !== null;
			const panelId = "workspace-profile-prompt-presets";
			const option = (entry) => (0, react_jsx_runtime.jsx)("option", {
				key: entry.id,
				value: entry.id,
				children: entry.label
			});
			const conflict = notice?.kind === "conflict";
			return (0, react_jsx_runtime.jsxs)("div", {
				className: C.promptPresets,
				children: [(0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: C.discard,
					"aria-expanded": expanded,
					"aria-controls": panelId,
					disabled: busy,
					onClick: onToggle,
					children: t("editPromptPresets")
				}), expanded ? (0, react_jsx_runtime.jsxs)("div", {
					id: panelId,
					className: C.promptPresetFields,
					children: [(0, react_jsx_runtime.jsx)("p", {
						className: C.fieldStackHint,
						children: t("promptPresetScope")
					}), catalog == null ? (0, react_jsx_runtime.jsx)(Notice, {
						kind: "warn",
						children: t("promptPresetRestart")
					}) : !catalog.ready || preset == null ? (0, react_jsx_runtime.jsxs)("div", {
						className: C.promptPresetActions,
						children: [(0, react_jsx_runtime.jsx)("span", {
							style: s.hint,
							children: t("promptPresetLoading")
						}), (0, react_jsx_runtime.jsx)(Button$9, {
							disabled: busy,
							onClick: onReload,
							children: t("retry")
						})]
					}) : (0, react_jsx_runtime.jsxs)("div", {
						className: C.promptPresetFields,
						children: [
							(0, react_jsx_runtime.jsx)(Field, {
								label: t("profile"),
								children: (0, react_jsx_runtime.jsx)(Select, {
									"aria-label": t("promptPresetProfile"),
									style: s.select,
									value: editor.profile,
									disabled: busy,
									onChange: (event) => onSelect(event.target.value, "none"),
									children: profiles.map(option)
								})
							}),
							(0, react_jsx_runtime.jsx)(Field, {
								label: t("promptPresetPart"),
								children: (0, react_jsx_runtime.jsx)(Select, {
									"aria-label": t("promptPresetPart"),
									style: s.select,
									value: editor.perspective,
									disabled: busy,
									onChange: (event) => onSelect(editor.profile, event.target.value),
									children: [option({
										id: "none",
										label: t("promptPresetProfileBody")
									}), ...(profiles.find((entry) => entry.id === editor.profile)?.perspectives ?? []).filter((entry) => entry.id !== "none").map(option)]
								})
							}),
							(0, react_jsx_runtime.jsx)("textarea", {
								"aria-label": t("promptPresetBody"),
								style: s.textarea,
								rows: 7,
								disabled: busy || !writable,
								value: editor.text === null ? preset.builtIn : editor.text ?? preset.override ?? preset.builtIn,
								onChange: (event) => onEdit(event.target.value)
							}),
							notice?.kind === "reloaded" ? (0, react_jsx_runtime.jsxs)("details", {
								open: true,
								children: [(0, react_jsx_runtime.jsx)("summary", { children: t("promptPresetLatest") }), (0, react_jsx_runtime.jsx)("pre", {
									style: s.previewText,
									children: (preset.override ?? preset.builtIn) || t("promptPresetEmpty")
								})]
							}) : null,
							notice && notice.kind !== "reloaded" ? (0, react_jsx_runtime.jsx)(Notice, {
								kind: conflict ? "warn" : notice.kind,
								children: (0, react_jsx_runtime.jsx)("div", {
									role: conflict || notice.kind === "error" ? "alert" : "status",
									children: notice.text
								})
							}) : null,
							(0, react_jsx_runtime.jsxs)("div", {
								className: C.promptPresetActions,
								children: [
									(0, react_jsx_runtime.jsx)(Button$9, {
										disabled: busy || !writable || editor.text === null || !dirty && preset.override === null,
										onClick: () => onEdit(null),
										children: t("promptPresetRestore")
									}),
									(0, react_jsx_runtime.jsx)(Button$9, {
										disabled: busy || !dirty,
										onClick: () => onEdit(void 0),
										children: t("discard")
									}),
									conflict ? (0, react_jsx_runtime.jsx)(Button$9, {
										disabled: busy,
										onClick: onReload,
										children: t("reload")
									}) : (0, react_jsx_runtime.jsx)(Button$9, {
										primary: true,
										disabled: busy || !writable || !dirty,
										onClick: onSave,
										children: t("savePromptPreset")
									})
								]
							})
						]
					})]
				}) : null]
			});
		}
		//#endregion
		//#region src/client/profile/section.js
		/**
		* The Workspace Composition panels.
		*
		* Two modes:
		*
		* - **Free mode** (no `fixedWorkspaceId`): the header carries the
		*   WorkspacePicker and the internal tab strip shows — the standalone
		*   form.
		* - **Dialog mode** (`fixedWorkspaceId` + `controlledTab`): the manage
		*   dialog owns the workspace identity and the tab strip, so the picker,
		*   the selection-repair effect and the internal strip all stand down.
		*   The panel renders exactly the tab the dialog asks for.
		*/
		function WorkspaceCompositionSection(props) {
			const { remote, locale, validateRoute, fixedWorkspaceId, controlledTab, active = true } = props;
			const [status, setStatus] = (0, react.useState)("loading");
			const [snapshot, setSnapshot] = (0, react.useState)(null);
			const [loadError, setLoadError] = (0, react.useState)(null);
			const [selectedId, setSelectedId] = (0, react.useState)(fixedWorkspaceId ?? null);
			const [draft, setDraft] = (0, react.useState)(null);
			const [notice, setNotice] = (0, react.useState)(null);
			const [busy, setBusy] = (0, react.useState)(false);
			const [skills, setSkills] = (0, react.useState)(null);
			const [skillRefresh, setSkillRefresh] = (0, react.useState)(0);
			const [freeTab, setFreeTab] = (0, react.useState)("workspace");
			const tab = controlledTab ?? freeTab;
			const setTab = setFreeTab;
			const [models, setModels] = (0, react.useState)(null);
			const [dialog, setDialog] = (0, react.useState)(null);
			const [copied, setCopied] = (0, react.useState)(false);
			/**
			* The injection preview when open: `null` while closed, then
			* `{ state: 'loading' }` → `{ state: 'ready', value }` or
			* `{ state: 'error', error }`. One value rather than three flags, so "not
			* open yet" and "open but empty" cannot be read as the same thing.
			*/
			const [injection, setInjection] = (0, react.useState)(null);
			const [injectionCopied, setInjectionCopied] = (0, react.useState)(false);
			const [, setLocaleRev] = (0, react.useState)(0);
			const [presetEditor, setPresetEditor] = (0, react.useState)(null);
			const [presetNotice, setPresetNotice] = (0, react.useState)(null);
			const t = (0, react.useMemo)(() => locale.bind(NS), [locale]);
			(0, react.useEffect)(() => locale.subscribe(() => setLocaleRev((value) => value + 1)), [locale]);
			const load = (0, react.useCallback)(async () => {
				try {
					const next = unwrap(await remote.snapshot());
					setSnapshot(next);
					setLoadError(null);
					setStatus("ready");
					return true;
				} catch (error) {
					setLoadError(failureOf(error));
					setStatus("error");
					return false;
				}
			}, [remote]);
			(0, react.useEffect)(() => {
				load();
			}, [load]);
			(0, react.useEffect)(() => {
				let alive = true;
				(async () => {
					try {
						const value = unwrap(await remote.models());
						if (alive) setModels(value);
					} catch (error) {
						if (alive) setModels({
							available: false,
							providers: [],
							message: failureOf(error).message
						});
					}
				})();
				return () => {
					alive = false;
				};
			}, [remote]);
			const workspaces = snapshot && snapshot.workspaces || [];
			const orphans = snapshot && snapshot.orphans || [];
			const selected = workspaces.find((workspace) => workspace.workspaceId === selectedId) || null;
			(0, react.useEffect)(() => {
				if (fixedWorkspaceId != null) return;
				if (workspaces.length === 0) {
					if (selectedId !== null) setSelectedId(null);
					return;
				}
				if (selectedId === null || !workspaces.some((workspace) => workspace.workspaceId === selectedId)) setSelectedId(workspaces[0].workspaceId);
			}, [
				snapshot,
				selectedId,
				workspaces,
				fixedWorkspaceId
			]);
			const policy = selected ? selected.policy : null;
			const revision = snapshot ? snapshot.revision : null;
			const savedProfile = policy?.profile;
			const savedPerspective = policy?.defaultPerspective;
			const presetCatalog = snapshot?.promptPresets;
			const editedPreset = presetEditor === null ? null : presetEditor.perspective === "none" ? presetCatalog?.profiles[presetEditor.profile] : presetCatalog?.perspectives[presetEditor.profile]?.[presetEditor.perspective];
			const presetDirty = presetEditor?.text !== void 0 && presetEditor.text !== editedPreset?.override;
			/**
			* The stances the selected (or drafted) workspace type offers.
			*
			* Derived here rather than inline because the vocabulary is per-Profile:
			* switching the type in the form must change the options immediately,
			* before any save, and `draft` is the value that moves.
			*/
			const activeProfileId = (draft ? draft.profile : null) || (policy ? policy.profile : null);
			const perspectiveOptions = (snapshot && snapshot.vocabulary.profiles.find((entry) => entry.id === activeProfileId) || { perspectives: [] }).perspectives;
			/**
			* The stance the select should display.
			*
			* Guarded against a stored id the current type does not offer — a
			* hand-edited settings file can hold one, and an unmatched `value` makes a
			* select silently render its first option, which would show 不设定 while
			* the document says something else. `none` is always in the vocabulary, so
			* it is the safe display fallback.
			*/
			const storedPerspective = draft ? draft.defaultPerspective : policy && policy.defaultPerspective;
			const perspectiveValue = perspectiveOptions.some((entry) => entry.id === storedPerspective) ? storedPerspective : "none";
			(0, react.useEffect)(() => {
				setDraft(savedProfile === void 0 ? null : {
					profile: savedProfile,
					defaultPerspective: savedPerspective
				});
			}, [
				selectedId,
				savedProfile,
				savedPerspective
			]);
			(0, react.useEffect)(() => {
				if (!active || selectedId === null || tab !== "skills" && tab !== "rules") return;
				let alive = true;
				(async () => {
					try {
						const value = unwrap(await remote.skills({ workspaceId: selectedId }));
						if (alive) setSkills({
							workspaceId: selectedId,
							...value
						});
					} catch (error) {
						if (alive) setSkills({
							workspaceId: selectedId,
							available: false,
							rows: [],
							complete: false,
							message: failureOf(error).message
						});
					}
				})();
				return () => {
					alive = false;
				};
			}, [
				remote,
				selectedId,
				tab,
				active,
				skillRefresh
			]);
			const dirty = selected !== null && draft !== null && policy !== null && (draft.profile !== policy.profile || draft.defaultPerspective !== policy.defaultPerspective);
			(0, react.useEffect)(() => {
				if (notice?.kind !== "success") return void 0;
				const timer = setTimeout(() => {
					setNotice((current) => current?.kind === "success" ? null : current);
				}, 2500);
				return () => {
					clearTimeout(timer);
				};
			}, [notice]);
			/** Apply a write result: success reloads, refusal is reported in place. */
			const applyResult = (0, react.useCallback)((result) => {
				if (result && result.saved === true && result.snapshot) {
					setSnapshot(result.snapshot);
					setNotice({
						kind: "success",
						text: t("save") + " ✓"
					});
					invalidateMentions();
					return true;
				}
				const code = result ? result.code : "unknown";
				setNotice({
					kind: code === "revision-conflict" ? "conflict" : "error",
					text: result && result.message || t("loadFailed"),
					code,
					snapshot: result ? result.snapshot : void 0
				});
				return false;
			}, [t]);
			const runWrite = (0, react.useCallback)(async (invoke) => {
				setBusy(true);
				setNotice(null);
				try {
					const result = unwrap(await invoke());
					return applyResult(result);
				} catch (error) {
					setNotice({
						kind: "error",
						text: failureOf(error).message
					});
					return false;
				} finally {
					setBusy(false);
				}
			}, [applyResult]);
			const save = (0, react.useCallback)(() => {
				if (selected === null || draft === null) return;
				runWrite(() => remote.savePolicy({
					workspaceId: selected.workspaceId,
					expectedRevision: revision,
					patch: {
						profile: draft.profile,
						defaultPerspective: draft.defaultPerspective,
						onboardingStatus: "configured"
					}
				}));
			}, [
				runWrite,
				remote,
				selected,
				draft,
				revision
			]);
			const switchPreset = (target) => {
				if (presetDirty && typeof window !== "undefined" && !window.confirm(t("promptPresetDiscardConfirm"))) return;
				setPresetEditor(target);
				setPresetNotice(null);
			};
			const editPreset = (text) => {
				setPresetEditor((current) => ({
					...current,
					text
				}));
				if (presetNotice?.kind === "success" || presetNotice?.kind === "error") setPresetNotice(null);
			};
			const reloadPreset = async () => {
				setBusy(true);
				try {
					if (await load() && presetNotice?.kind === "conflict") setPresetNotice({ kind: "reloaded" });
				} finally {
					setBusy(false);
				}
			};
			const savePreset = async () => {
				if (!presetDirty || busy || presetNotice?.kind === "conflict") return;
				const { profile, perspective, text } = presetEditor;
				setBusy(true);
				try {
					const result = unwrap(await remote.savePromptPreset({
						profile,
						perspective,
						text,
						expectedRevision: revision
					}));
					if (result?.saved === true && result.snapshot) {
						setSnapshot(result.snapshot);
						setPresetEditor({
							profile,
							perspective
						});
						setPresetNotice({
							kind: "success",
							text: t("promptPresetSaved")
						});
					} else if (result?.code === "revision-conflict") setPresetNotice({
						kind: "conflict",
						text: t("promptPresetConflict")
					});
					else setPresetNotice({
						kind: "error",
						text: result?.message ?? t("loadFailed")
					});
				} catch (error) {
					setPresetNotice({
						kind: "error",
						text: failureOf(error).message
					});
				} finally {
					setBusy(false);
				}
			};
			const putSubagent = (0, react.useCallback)((subagent) => {
				if (selected === null) return Promise.resolve(false);
				return runWrite(() => remote.putSubagent({
					workspaceId: selected.workspaceId,
					expectedRevision: revision,
					subagent
				}));
			}, [
				runWrite,
				remote,
				selected,
				revision
			]);
			const removeSubagent = (0, react.useCallback)((subagentId) => {
				if (selected === null) return;
				runWrite(() => remote.removeSubagent({
					workspaceId: selected.workspaceId,
					expectedRevision: revision,
					subagentId
				}));
			}, [
				runWrite,
				remote,
				selected,
				revision
			]);
			const duplicateSubagent = (0, react.useCallback)((subagentId) => {
				if (selected === null) return;
				runWrite(() => remote.duplicateSubagent({
					workspaceId: selected.workspaceId,
					expectedRevision: revision,
					subagentId
				}));
			}, [
				runWrite,
				remote,
				selected,
				revision
			]);
			const pruneOrphan = (0, react.useCallback)((workspaceId) => {
				runWrite(() => remote.pruneOrphan({
					workspaceId,
					expectedRevision: revision
				}));
			}, [
				runWrite,
				remote,
				revision
			]);
			const copyDraft = (0, react.useCallback)(() => {
				const text = JSON.stringify({
					workspaceId: selectedId,
					draft
				}, null, 2);
				try {
					if (typeof navigator !== "undefined" && navigator.clipboard) navigator.clipboard.writeText(text);
				} catch (error) {}
				setCopied(true);
			}, [selectedId, draft]);
			/**
			* Fetch the literal prompt text for the selected Workspace.
			*
			* The draft pair rides along, so the dialog can answer "what would this
			* become after saving" without a second round trip. Nothing here writes:
			* the whole operation is a read.
			*
			* Only `draft` is optional, and an omitted argument is omitted — a Remote
			* call is built positionally, so passing `undefined` for a business
			* parameter that was not requested is not the same as not passing it. See
			* the note above `load`.
			*/
			const openInjection = (0, react.useCallback)(() => {
				if (selected === null) return;
				setInjectionCopied(false);
				setInjection({ state: "loading" });
				(async () => {
					try {
						const args = dirty && draft !== null ? {
							workspaceId: selected.workspaceId,
							profile: draft.profile,
							perspective: draft.defaultPerspective
						} : { workspaceId: selected.workspaceId };
						const value = unwrap(await remote.previewInjection(args));
						setInjection({
							state: "ready",
							value
						});
					} catch (error) {
						setInjection({
							state: "error",
							error: failureOf(error)
						});
					}
				})();
			}, [
				remote,
				selected,
				draft,
				dirty
			]);
			/**
			* Copy the composed text, in the order the model receives it.
			*
			* Empty sections are dropped here rather than in the dialog: the dialog
			* shows them so their absence is legible, but pasting "(this section is
			* empty)" into a prompt is noise. The draft group is included only when it
			* is a legal one, because an invalid draft was never composed.
			*/
			const copyInjection = (0, react.useCallback)(() => {
				if (injection === null || injection.state !== "ready" || !injection.value) return;
				if (injection.value.available === false) return;
				const text = [injection.value.saved, injection.value.draft].filter((group) => group && group.valid !== false).flatMap((group) => group.sections || []).map((section) => section.text).filter((part) => part !== "").join("\n\n");
				try {
					if (typeof navigator !== "undefined" && navigator.clipboard) navigator.clipboard.writeText(text);
				} catch (error) {}
				setInjectionCopied(true);
			}, [injection]);
			if (status === "loading") return (0, react_jsx_runtime.jsx)("div", {
				style: Object.assign({}, s.empty, { padding: 16 }),
				children: t("loading")
			});
			if (status === "error") return (0, react_jsx_runtime.jsxs)("div", {
				style: {
					padding: 16,
					display: "flex",
					flexDirection: "column",
					gap: 10
				},
				children: [(0, react_jsx_runtime.jsx)("div", {
					style: s.notice(ERROR),
					children: t("loadFailed") + "：" + (loadError ? loadError.message : "")
				}), (0, react_jsx_runtime.jsx)(Button$9, {
					onClick: () => {
						setStatus("loading");
						load();
					},
					children: t("retry")
				})]
			});
			const capabilityGaps = snapshot && snapshot.capabilities ? Object.entries(snapshot.capabilities).filter(([, present]) => present === false).map(([name]) => name) : [];
			const subagents = policy ? policy.subagents || [] : [];
			const notices = [
				capabilityGaps.length > 0 ? (0, react_jsx_runtime.jsx)(Notice, {
					key: "caps",
					kind: "warn",
					children: t("capabilityMissing") + capabilityGaps.join(", ")
				}) : null,
				snapshot !== null && snapshot.readError ? (0, react_jsx_runtime.jsx)(Notice, {
					key: "read-error",
					kind: "error",
					children: snapshot.readError.message
				}) : null,
				notice !== null ? (0, react_jsx_runtime.jsxs)(Notice, {
					key: "notice",
					kind: notice.kind === "success" ? "ok" : notice.kind === "conflict" ? "warn" : "error",
					children: [notice.text, notice.kind === "conflict" ? (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							gap: 8,
							marginTop: 8
						},
						children: [(0, react_jsx_runtime.jsx)(Button$9, {
							onClick: () => {
								setNotice(null);
								load();
							},
							children: t("reload")
						}), (0, react_jsx_runtime.jsx)(Button$9, {
							onClick: copyDraft,
							children: copied ? t("copied") : t("copyDraft")
						})]
					}) : null]
				}) : null
			];
			const panel = (id) => props.active !== void 0 ? { className: C.panelBox } : {
				className: C.panelBox,
				id: "workspace-profile-panel-" + id,
				role: "tabpanel",
				"aria-labelledby": "workspace-profile-tab-" + id
			};
			const tabStrip = (0, react_jsx_runtime.jsx)(SectionTabs, {
				tabs: [
					{
						id: "workspace",
						label: t("tabWorkspace"),
						dot: dirty
					},
					{
						id: "skills",
						label: t("tabSkills")
					},
					{
						id: "subagents",
						label: t("tabSubagents")
					}
				],
				activeId: tab,
				onSelect: setTab
			});
			return (0, react_jsx_runtime.jsxs)("div", {
				className: fixedWorkspaceId != null ? C.section + " " + C.sectionDialog : C.section,
				"data-workspace-profile": "section",
				children: [
					fixedWorkspaceId != null ? null : (0, react_jsx_runtime.jsxs)("div", {
						className: C.head,
						children: [workspaces.length === 0 ? (0, react_jsx_runtime.jsx)("h2", {
							className: C.heading,
							children: t("title")
						}) : (0, react_jsx_runtime.jsx)(WorkspacePicker, {
							t,
							workspaces,
							selectedId,
							onSelect: (workspaceId) => {
								if (workspaceId === selectedId) return;
								if (dirty && typeof window !== "undefined" && !window.confirm(t("unsaved"))) return;
								setSelectedId(workspaceId);
							}
						}), selected !== null ? (0, react_jsx_runtime.jsx)(Pill, {
							colour: hasStoredPolicy(selected) ? SUCCESS : WARN,
							title: policy.onboardingStatus === "configured" ? "" : t("configuredNoProfile"),
							children: hasStoredPolicy(selected) ? t("configured") : t("unconfigured")
						}) : null]
					}),
					workspaces.length === 0 || controlledTab != null ? workspaces.length === 0 ? (0, react_jsx_runtime.jsx)("div", {
						className: C.empty,
						children: t("noWorkspaces")
					}) : null : tabStrip,
					...notices,
					selected === null ? (0, react_jsx_runtime.jsx)("div", {
						...panel("workspace"),
						children: (0, react_jsx_runtime.jsx)("div", {
							className: C.empty,
							children: t("noWorkspaceSelected")
						})
					}) : tab === "workspace" || tab === "rules" ? (0, react_jsx_runtime.jsxs)("div", {
						...panel("workspace"),
						children: [
							(0, react_jsx_runtime.jsxs)(Card, {
								title: t("blockType"),
								children: [
									(0, react_jsx_runtime.jsx)(Field, {
										label: t("profile"),
										children: (0, react_jsx_runtime.jsxs)("div", {
											style: s.previewHead,
											children: [(0, react_jsx_runtime.jsx)(Select, {
												style: s.select,
												"aria-label": t("profile"),
												value: draft ? draft.profile : policy.profile,
												onChange: (event) => {
													const next = event.target.value;
													const allowed = (snapshot.vocabulary.profiles.find((entry) => entry.id === next) || { perspectives: [] }).perspectives;
													setDraft({
														profile: next,
														defaultPerspective: allowed.some((entry) => entry.id === draft.defaultPerspective) ? draft.defaultPerspective : "none"
													});
												},
												children: snapshot.vocabulary.profiles.map((entry) => (0, react_jsx_runtime.jsx)("option", {
													key: entry.id,
													value: entry.id,
													children: entry.label
												}))
											}), (0, react_jsx_runtime.jsx)(Button$9, {
												key: "view",
												onClick: openInjection,
												disabled: busy,
												title: t("viewInjection"),
												children: t("view")
											})]
										})
									}),
									(0, react_jsx_runtime.jsx)(Field, {
										label: t("perspective"),
										children: (0, react_jsx_runtime.jsxs)("div", {
											style: s.previewHead,
											children: [perspectiveOptions.length <= 1 ? (0, react_jsx_runtime.jsx)(Text, {
												style: s.fieldValue,
												children: t("perspectiveNone")
											}) : (0, react_jsx_runtime.jsx)(Select, {
												style: s.select,
												"aria-label": t("perspective"),
												value: perspectiveValue,
												onChange: (event) => setDraft(Object.assign({}, draft, { defaultPerspective: event.target.value })),
												children: perspectiveOptions.map((entry) => (0, react_jsx_runtime.jsx)("option", {
													key: entry.id,
													value: entry.id,
													children: entry.label
												}))
											}), (0, react_jsx_runtime.jsx)(Button$9, {
												key: "view",
												onClick: openInjection,
												disabled: busy,
												title: t("viewInjection"),
												children: t("view")
											})]
										})
									}),
									(0, react_jsx_runtime.jsx)("div", {
										style: s.hint,
										children: t("perspectiveHint")
									}),
									(0, react_jsx_runtime.jsx)(PromptPresetEditor, {
										t,
										profiles: snapshot.vocabulary.profiles,
										catalog: presetCatalog,
										editor: presetEditor,
										preset: editedPreset,
										notice: presetNotice,
										busy,
										writable: !snapshot.readError && revision !== null,
										dirty: presetDirty,
										onToggle: () => {
											switchPreset(presetEditor === null ? {
												profile: savedProfile,
												perspective: "none"
											} : null);
											if (presetEditor === null && presetCatalog?.ready === false) reloadPreset();
										},
										onSelect: (profile, perspective) => switchPreset({
											profile,
											perspective
										}),
										onEdit: editPreset,
										onSave: savePreset,
										onReload: reloadPreset
									})
								]
							}),
							(0, react_jsx_runtime.jsxs)(Card, {
								title: t("blockNorms"),
								children: [
									dirty ? (0, react_jsx_runtime.jsx)("div", {
										style: s.notice(WARN),
										children: t("pendingEdits")
									}) : null,
									(0, react_jsx_runtime.jsx)(Field, {
										label: t("globalAgents"),
										children: (0, react_jsx_runtime.jsx)(Pill, {
											colour: selected.instructions && selected.instructions.global.present ? SUCCESS : LABEL_TERTIARY,
											children: selected.instructions && selected.instructions.global.present ? t("found") : t("notFound")
										})
									}),
									(0, react_jsx_runtime.jsx)(Field, {
										label: t("projectAgents"),
										children: (0, react_jsx_runtime.jsx)(Pill, {
											colour: selected.instructions && selected.instructions.project.present ? SUCCESS : LABEL_TERTIARY,
											children: selected.instructions && selected.instructions.project.present ? t("found") : t("notFound")
										})
									}),
									(0, react_jsx_runtime.jsx)(Field, {
										label: t("profile"),
										children: (0, react_jsx_runtime.jsx)(Text, {
											style: s.fieldValue,
											children: labelOf(snapshot.vocabulary.profiles, policy.profile)
										})
									}),
									(0, react_jsx_runtime.jsx)(Field, {
										label: t("perspective"),
										children: (0, react_jsx_runtime.jsx)(Text, {
											style: s.fieldValue,
											children: labelOf(snapshot.vocabulary.perspectives, policy.defaultPerspective)
										})
									}),
									(0, react_jsx_runtime.jsx)("div", {
										style: s.hint,
										children: t("blockNormsHint")
									})
								]
							}),
							orphans.length > 0 ? (0, react_jsx_runtime.jsxs)(Card, {
								title: t("orphanTitle"),
								children: [(0, react_jsx_runtime.jsx)("div", {
									style: s.hint,
									children: t("orphanHint")
								}), orphans.map((orphan) => (0, react_jsx_runtime.jsxs)("div", {
									key: orphan.workspaceId,
									style: s.row,
									children: [(0, react_jsx_runtime.jsx)("span", {
										style: s.rowName,
										children: orphan.workspaceId
									}), (0, react_jsx_runtime.jsx)(Button$9, {
										disabled: busy,
										onClick: () => pruneOrphan(orphan.workspaceId),
										children: t("prune")
									})]
								}))]
							}) : null,
							(0, react_jsx_runtime.jsxs)("div", {
								className: C.footer,
								children: [
									dirty ? (0, react_jsx_runtime.jsx)("span", {
										className: C.hint,
										style: { marginRight: "auto" },
										children: t("unsaved")
									}) : null,
									(0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: C.discard,
										disabled: !dirty || busy,
										onClick: () => setDraft({
											profile: policy.profile,
											defaultPerspective: policy.defaultPerspective
										}),
										children: t("discard")
									}),
									(0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: C.save,
										disabled: !dirty || busy,
										onClick: save,
										children: busy ? t("saving") : t("save")
									})
								]
							}),
							tab === "rules" ? (0, react_jsx_runtime.jsx)("section", {
								className: "dsh-wp-dialog-skill-section",
								"aria-label": t("tabSkills"),
								children: (0, react_jsx_runtime.jsxs)("div", {
									className: C.panelBox,
									children: [(0, react_jsx_runtime.jsx)("h4", { children: t("tabSkills") }), (0, react_jsx_runtime.jsx)(SkillsBlock, {
										t,
										skills: skills?.workspaceId === selectedId ? skills : null,
										onRefresh: () => setSkillRefresh((value) => value + 1)
									})]
								})
							}) : null
						]
					}) : tab === "skills" ? (0, react_jsx_runtime.jsx)("div", {
						...panel("skills"),
						children: (0, react_jsx_runtime.jsx)(SkillsBlock, {
							t,
							skills: skills?.workspaceId === selectedId ? skills : null,
							onRefresh: () => setSkillRefresh((value) => value + 1)
						})
					}) : (0, react_jsx_runtime.jsx)("div", {
						...panel("subagents"),
						children: controlledTab === "subagents" ? (0, react_jsx_runtime.jsxs)("section", {
							className: "dsh-wp-settings-group",
							"aria-label": "专用子代理模板",
							children: [(0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-wp-settings-group-head",
								children: [(0, react_jsx_runtime.jsx)("h4", { children: "专用子代理模板" }), (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dsh-wp-dialog-add-compact dsh-wp-subagent-add-btn",
									disabled: busy,
									onClick: () => setDialog({
										mode: "create",
										subagent: null
									}),
									children: "+ " + t("addSubagent")
								})]
							}), (0, react_jsx_runtime.jsxs)(Card, { children: [subagents.length === 0 ? (0, react_jsx_runtime.jsx)("div", {
								className: C.subDesc,
								children: t("noSubagents")
							}) : subagents.map((definition) => (0, react_jsx_runtime.jsx)(SubagentCard, {
								key: definition.id,
								t,
								definition,
								busy,
								onEdit: () => setDialog({
									mode: "edit",
									subagent: definition
								}),
								onToggle: () => putSubagent(Object.assign({}, definition, {
									id: definition.id,
									enabled: !definition.enabled
								})),
								onDuplicate: () => duplicateSubagent(definition.id),
								onRemove: () => {
									if (typeof window !== "undefined" && !window.confirm(t("deleteConfirm"))) return;
									removeSubagent(definition.id);
								}
							}))] })]
						}) : (0, react_jsx_runtime.jsxs)(Card, { children: [subagents.length === 0 ? (0, react_jsx_runtime.jsx)("div", {
							className: C.subDesc,
							children: t("noSubagents")
						}) : subagents.map((definition) => (0, react_jsx_runtime.jsx)(SubagentCard, {
							key: definition.id,
							t,
							definition,
							busy,
							onEdit: () => setDialog({
								mode: "edit",
								subagent: definition
							}),
							onToggle: () => putSubagent(Object.assign({}, definition, {
								id: definition.id,
								enabled: !definition.enabled
							})),
							onDuplicate: () => duplicateSubagent(definition.id),
							onRemove: () => {
								if (typeof window !== "undefined" && !window.confirm(t("deleteConfirm"))) return;
								removeSubagent(definition.id);
							}
						})), (0, react_jsx_runtime.jsx)("div", {
							className: C.subActions,
							children: (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: busy,
								onClick: () => setDialog({
									mode: "create",
									subagent: null
								}),
								children: "+ " + t("addSubagent")
							})
						})] })
					}),
					dialog !== null ? (0, react_jsx_runtime.jsx)(SubagentDialog, {
						t,
						models,
						mode: dialog.mode,
						initial: dialog.subagent,
						validateRoute,
						onCancel: () => setDialog(null),
						onSubmit: async (value) => {
							if (await putSubagent(value)) setDialog(null);
						}
					}) : null,
					injection !== null ? (0, react_jsx_runtime.jsx)(InjectionDialog, {
						t,
						result: injection,
						dirty,
						copied: injectionCopied,
						onCopy: copyInjection,
						onClose: () => setInjection(null)
					}) : null
				]
			});
		}
		//#endregion
		//#region src/client/folder-session-split.tsx
		const PANEL = "dsh-workplace-pro/folder-split";
		const CHAT = "workplace.folder.conversation";
		function ChatOnly({ renderSlot }) {
			return renderSlot("conversation.session", { view: "chat" });
		}
		/** The same native factory and scope pattern used by DSH's embedded subagent conversation. */
		function EmbeddedChat({ sessionId, useSession, useConversation, renderFactorySlot }) {
			const session = useSession((value) => value);
			const blank = !useConversation((conversation) => conversation.activeTargets.size > 0) && (session.blank || session.awaitingFirstTurn) && !session.running && !session.promptAttempted;
			const hero = blank && session.openState === "open";
			return renderFactorySlot("conversation.content", {
				variant: "embedded",
				phase: blank && session.openState === "loading" ? "settling" : hero ? "hero" : "active",
				hero
			}, {
				slots: { views: ChatOnly },
				fallback: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					role: "alert",
					children: [
						"当前宿主未提供原生聊天面板（",
						sessionId,
						"）"
					]
				})
			});
		}
		function Pane({ id, sessions, SessionProvider, renderSlot }) {
			const [reference, setReference] = (0, react.useState)();
			const [error, setError] = (0, react.useState)();
			(0, react.useEffect)(() => {
				let retained;
				try {
					retained = sessions.retain(id, {
						source: "workplaceFolderSplit",
						facets: { conversation: true }
					});
				} catch (reason) {
					setError(reason instanceof Error ? reason.message : String(reason));
					return;
				}
				setReference(retained);
				let active = true;
				retained.ready.catch((reason) => {
					if (active) setError(reason instanceof Error ? reason.message : String(reason));
				});
				return () => {
					active = false;
					retained.release();
				};
			}, [id, sessions]);
			if (error !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				role: "alert",
				children: error
			});
			if (reference === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				role: "status",
				children: "正在打开会话…"
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionProvider, {
				session: reference,
				children: renderSlot(CHAT, {})
			});
		}
		/**
		* Resolve one stored/default pair against the sessions that still exist.
		*
		* Rules: the left pane always holds a session; the right pane may be `null`
		* (empty new-chat state). An explicit `options.secondaryId` overrides anything
		* remembered; otherwise a legacy `[string, string]` (or the new
		* `[string, string | null]`) cache entry is honoured when BOTH ids still
		* resolve — a stale right column degrades to `null` instead of a dead pane.
		*/
		function resolvePair(first, records, options, saved) {
			const exists = (id) => typeof id === "string" && records.some((item) => item.id === id);
			if (options !== void 0 && options.secondaryId !== void 0) {
				const secondary = options.secondaryId;
				if (secondary === null) return [first, null];
				return exists(secondary) && secondary !== first ? [first, secondary] : [first, null];
			}
			if (Array.isArray(saved) && saved.length === 2) {
				const left = exists(saved[0]) ? saved[0] : first;
				return [left, exists(saved[1]) && saved[1] !== left ? saved[1] : null];
			}
			return [first, records.find((item) => item.id !== first)?.id ?? null];
		}
		function mountFolderSplit(slots, layout, sessions, actions = {}) {
			let selected;
			const listeners = /* @__PURE__ */ new Set();
			const snapshot = () => selected;
			const subscribe = (listener) => {
				listeners.add(listener);
				return () => {
					listeners.delete(listener);
				};
			};
			const update = (selection) => {
				selected = selection;
				try {
					localStorage.setItem(selection.storageKey, JSON.stringify(selection.pair));
				} catch {}
				for (const listener of listeners) listener();
			};
			const back = () => layout.selectPanel(null);
			/** One column: 会话下拉 + 新对话 + 全屏（+ 可选的对侧交接），下方是会话本体或空态。 */
			function SplitPane(props) {
				const { index, selection } = props;
				const [busy, setBusy] = (0, react.useState)(false);
				const [error, setError] = (0, react.useState)();
				const id = selection.pair[index];
				const other = selection.pair[1 - index];
				const label = index === 0 ? "左侧" : "右侧";
				const label2 = index === 0 ? "左栏" : "右栏";
				/** The store is the source of truth: an awaited action must not clobber a newer pair. */
				const latest = () => selected ?? selection;
				const mount = (created, side) => {
					const current = latest();
					const pair = side === 0 ? [created.id, current.pair[1]] : [current.pair[0], created.id];
					const list = current.sessions.some((item) => item.id === created.id) ? current.sessions : [...current.sessions, {
						id: created.id,
						title: created.title
					}];
					update({
						...current,
						sessions: list,
						pair
					});
				};
				const run = async (task, side) => {
					setBusy(true);
					setError(void 0);
					try {
						const created = await task();
						if (created !== void 0) mount(created, side);
					} catch (reason) {
						setError(reason instanceof Error ? reason.message : String(reason));
					} finally {
						setBusy(false);
					}
				};
				const createInto = (side) => run(async () => actions.createSession === void 0 ? void 0 : actions.createSession(selection.workspaceId, selection.path), side);
				const handoffInto = (source, side) => run(async () => actions.handoffToPane === void 0 ? void 0 : actions.handoffToPane(source, selection.workspaceId, selection.path), side);
				const handoff = actions.handoffToPane;
				const left = selection.pair[0];
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					className: "dsh-wp-split-pane",
					"aria-label": `${label}会话`,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-split-toolbar",
							role: "group",
							"aria-label": `${label2}会话工具条`,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
									className: "dsh-wp-split-select",
									listClassName: "dsh-wp-split-options",
									"aria-label": index === 0 ? "选择左侧会话" : "选择右侧会话",
									title: selection.sessions.find((item) => item.id === id)?.title,
									value: id ?? "",
									disabled: busy,
									onChange: (event) => {
										const next = event.target.value;
										if (next === "" || next === id || next === other || !selection.sessions.some((item) => item.id === next)) return;
										const current = latest();
										const pair = index === 0 ? [next, current.pair[1]] : [current.pair[0], next];
										update({
											...current,
											pair
										});
									},
									children: [id === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "",
										children: "未选择会话"
									}), selection.sessions.filter((item) => item.id !== other).map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: item.id,
										title: item.title,
										children: item.title
									}, item.id))]
								}),
								actions.createSession !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dsh-wp-split-action",
									disabled: busy,
									title: `在${label2}新建对话`,
									onClick: () => void createInto(index),
									children: "+ 新对话"
								}),
								handoff !== void 0 && id !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dsh-wp-split-action",
									disabled: busy,
									title: "把本栏会话交接成对侧的新对话",
									onClick: () => void handoffInto(id, index === 0 ? 1 : 0),
									children: "交接到对侧"
								}),
								actions.openSingle !== void 0 && id !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dsh-wp-split-icon-btn",
									title: "全屏",
									"aria-label": `${label}会话全屏`,
									disabled: busy,
									onClick: () => {
										actions.openSingle(id);
										back();
									},
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFullscreenOutlineRegular, { size: 16 })
								})
							]
						}),
						error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							role: "alert",
							className: "dsh-wp-split-error",
							children: error
						}),
						id === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-split-empty",
							"aria-label": "右栏空白新建态",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "dsh-wp-split-empty-title",
									children: "右栏还没有会话"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "dsh-wp-split-empty-note",
									children: "在此新建一个对话即可左右对照，也可以从左侧会话交接新建。"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-split-empty-actions",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
										type: "button",
										size: "sm",
										variant: "primary",
										disabled: busy || actions.createSession === void 0,
										onClick: () => void createInto(1),
										children: "在此新建对话"
									}), handoff !== void 0 && left !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
										type: "button",
										size: "sm",
										variant: "outline",
										disabled: busy,
										onClick: () => void handoffInto(left, 1),
										children: "从左侧会话交接新建"
									})]
								})
							]
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-split-chat",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Pane, {
								id,
								sessions,
								SessionProvider: props.SessionProvider,
								renderSlot: props.renderSlot
							}, id)
						})
					]
				});
			}
			function MainPanel(props) {
				const selection = (0, react.useSyncExternalStore)(subscribe, snapshot);
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					className: "dsh-wp-split",
					"aria-label": "文件夹会话分屏",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
						className: "dsh-wp-split-header",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							size: "sm",
							variant: "ghost",
							className: "dsh-wp-split-back",
							title: "返回单会话",
							"aria-label": "返回单会话",
							onClick: back,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconChevronLeftOutlineRegular, { size: 16 })
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
							title: selection?.path,
							children: selection === void 0 ? "文件夹会话" : basename(selection.path)
						})]
					}), selection === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: "从项目文件夹选择要分屏的会话。" }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-split-body",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SplitPane, {
							index: 0,
							selection,
							SessionProvider: props.SessionProvider,
							renderSlot: props.renderSlot
						}, "left"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SplitPane, {
							index: 1,
							selection,
							SessionProvider: props.SessionProvider,
							renderSlot: props.renderSlot
						}, "right")]
					})]
				});
			}
			const disposeMain = slots.inject("main", () => slots.register({
				name: "main",
				key: PANEL,
				children: { [CHAT]: {
					kind: "single",
					scope: "session"
				} }
			}, MainPanel));
			const disposeChat = slots.inject(CHAT, () => slots.register({ name: CHAT }, EmbeddedChat));
			return {
				show(workspaceId, path, records, currentId, options) {
					const first = records.find((item) => item.id === currentId)?.id ?? records[0]?.id;
					if (first === void 0) return;
					const storageKey = "dsh-workplace-pro:folder-split:" + JSON.stringify([workspaceId, path]);
					let saved = selected?.storageKey === storageKey ? selected.pair : void 0;
					if (saved === void 0) try {
						saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
					} catch {}
					const pair = resolvePair(first, records, options, saved);
					update({
						workspaceId,
						storageKey,
						path,
						sessions: records,
						pair
					});
					layout.selectPanel(PANEL);
				},
				dispose() {
					if (layout.panelInfo.getSnapshot().activePanelId === PANEL) back();
					disposeChat();
					disposeMain();
					listeners.clear();
				}
			};
		}
		//#endregion
		//#region src/project-board-types.ts
		const projectTaskSyncKey = (task) => JSON.stringify([
			"task",
			task.teamRoot ?? null,
			task.id
		]);
		//#endregion
		//#region src/client/guarded.tsx
		/**
		* The slot-body error boundary.
		*
		* The slot runtime swallows a body's render exception and leaves the seat
		* empty, so an unguarded body fails as a blank area with nothing in the
		* console pointing at the cause. `guarded()` wraps a body's element in a real
		* class boundary (React only routes render-phase errors to class boundaries —
		* a try/catch around element creation sees nothing) and draws the failure in
		* place, which turns "the panel is empty" into a readable message.
		*
		* The class-component form is required: hooks cannot catch render errors.
		* @module dsh-workplace-pro/client/guarded
		*/
		/** Draws `children`, or the failure text when a descendant throws while rendering. */
		var Boundary = class extends react.Component {
			state = { error: void 0 };
			/** Adopt the thrown value so the failed render can be replaced. */
			static getDerivedStateFromError(error) {
				return { error };
			}
			/** Record the component stack: the seat has no other channel to the console. */
			componentDidCatch(error, info) {
				console.error(`[dsh-workplace-pro] ${this.props.label} body crashed:`, error, info.componentStack);
			}
			render() {
				if (this.state.error === void 0) return this.props.children;
				const message = this.state.error instanceof Error ? this.state.error.message : String(this.state.error);
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-tab-note",
					"data-dsh-workplace-crash": this.props.label,
					children: [
						this.props.label,
						"渲染失败：",
						message
					]
				});
			}
		};
		/**
		* Wrap a slot body's element in the boundary.
		* @param label - the body's display name, used in the failure text and the log line.
		* @param children - the body's element.
		* @returns the guarded element.
		*/
		function guarded(label, children) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Boundary, {
				label,
				children
			});
		}
		//#endregion
		//#region src/client/project-folder-icon.tsx
		/** Finder's default folder palette, sampled in sRGB. */
		function ProjectFolderIcon({ size = 16, className, expanded = false }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 16 16",
				className,
				"aria-hidden": "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M1 3.8c0-.7.6-1.3 1.3-1.3h2.8c.4 0 .7.1 1 .4l1.1 1.2h6.2c.9 0 1.6.7 1.6 1.6v6.6c0 .7-.6 1.2-1.3 1.2H2.3c-.7 0-1.3-.5-1.3-1.2Z",
					fill: "#94ddff"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: expanded ? "M2.8 7.1c.2-.6.6-.9 1.2-.9h10.7c.5 0 .9.5.7 1l-1.8 5.4c-.2.5-.6.9-1.2.9H2.2c-.7 0-1.1-.6-.9-1.2Z" : "M1 6.4c0-.7.6-1.3 1.3-1.3h11.4c.7 0 1.3.6 1.3 1.3v5.9c0 .7-.6 1.2-1.3 1.2H2.3c-.7 0-1.3-.5-1.3-1.2Z",
					fill: "#72d0fb"
				})]
			});
		}
		//#endregion
		//#region src/client/overview-icon.tsx
		/** 16px 单色实心窄栏窗口 + 右下三点节点 W 图标，左栏「工作区总览」与工作区右键菜单共用。 */
		function OverviewIcon({ size = 16 } = {}) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 16 16",
				fill: "none",
				"aria-hidden": "true",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
						x: "1.5",
						y: "1.75",
						width: "13",
						height: "12.5",
						rx: "2.5",
						stroke: "currentColor",
						strokeWidth: "1.35"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
						d: "M1.5 4.25A2.5 2.5 0 0 1 4 1.75h8a2.5 2.5 0 0 1 2.5 2.5H4v10a2.5 2.5 0 0 1-2.5-2.5Z",
						fill: "currentColor"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
						d: "M6.15 7.2 7.6 11.55 9.25 8.1 10.9 11.55 12.35 7.2",
						stroke: "currentColor",
						strokeWidth: "1.15",
						strokeLinecap: "round",
						strokeLinejoin: "round"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "6.15",
						cy: "7.2",
						r: "0.72",
						fill: "currentColor"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "9.25",
						cy: "8.0",
						r: "0.72",
						fill: "currentColor"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "12.35",
						cy: "7.2",
						r: "0.72",
						fill: "currentColor"
					})
				]
			});
		}
		/** 16px 单色线框双列分屏图标，工作区右键菜单「双列会话」使用。 */
		function SplitViewIcon({ size = 16 } = {}) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 16 16",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.4",
				"aria-hidden": "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
					x: "2",
					y: "2.25",
					width: "12",
					height: "11.5",
					rx: "2.5"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 2.5v11" })]
			});
		}
		//#endregion
		//#region src/client/workspace-view.tsx
		/** The entry id inside the host's `conversation.view` list. */
		const WORKSPACE_VIEW_ID = "dsh-workplace-pro.workspace";
		/** User-facing tab name. */
		const WORKSPACE_VIEW_LABEL = "工作区";
		/**
		* Register the 「工作区」 tab on the Session's left-hand View row.
		* @param slots - the client slot service.
		* @param render - renders the workspace overview body while this tab is active.
		* @returns the disposer.
		*/
		function mountWorkspaceView(slots, render) {
			return slots.inject("conversation.view", () => slots.register({
				name: "conversation.view",
				id: WORKSPACE_VIEW_ID,
				order: 31,
				label: () => WORKSPACE_VIEW_LABEL
			}, render));
		}
		//#endregion
		//#region src/api-paths.ts
		/**
		* The plugin's two HTTP prefixes. `DIRS_API_BASE` carries the multiProject
		* half (feature-gated: withdrawing the half withdraws these exact routes) and
		* moved to `/workplace-pro/api/project` with the rename; `PLUGIN_API_BASE`
		* carries the resident environment routes, which stay mounted regardless of
		* the feature flags so the settings page can diagnose a broken half.
		*/
		const DIRS_API_BASE = "/workplace-pro/api/project";
		const PLUGIN_API_BASE = "/workplace-pro/api";
		//#endregion
		//#region src/client/lead-session-mark.tsx
		const LEADS_CHANGED_EVENT = "dsh-workplace-pro:leads-changed";
		function notifyProjectLeadsChanged() {
			if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") window.dispatchEvent(new Event(LEADS_CHANGED_EVENT));
		}
		function sameLeads(a, b) {
			const keysA = Object.keys(a);
			const keysB = Object.keys(b);
			if (keysA.length !== keysB.length) return false;
			return keysA.every((key) => a[key] === b[key]);
		}
		/**
		* Mounts a 14px Scheme-A lead-session mark in `sidebar.session.row.leading` (order 4):
		* - `/work` mode: neutral outline 4-point star
		* - `/lead` mode: brand-blue solid 4-point star
		*/
		function mountLeadSessionMark(slots, api) {
			let snapshot = {};
			const listeners = /* @__PURE__ */ new Set();
			let inflight;
			let disposed = false;
			const emit = () => {
				for (const listener of listeners) listener();
			};
			const refresh = () => {
				if (disposed || inflight || typeof api.leads !== "function") return;
				if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
				inflight = api.leads().then((next) => {
					if (disposed || !next || typeof next !== "object") return;
					if (!sameLeads(snapshot, next)) {
						snapshot = next;
						emit();
					}
				}).catch(() => {}).finally(() => {
					inflight = void 0;
				});
			};
			const onChange = () => {
				refresh();
			};
			const onVisible = () => {
				if (document.visibilityState === "visible") refresh();
			};
			if (typeof window !== "undefined") {
				window.addEventListener(LEADS_CHANGED_EVENT, onChange);
				window.addEventListener("focus", onChange);
			}
			if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
			const timer = typeof setInterval === "function" ? setInterval(refresh, 4e3) : void 0;
			refresh();
			const subscribe = (listener) => {
				listeners.add(listener);
				return () => {
					listeners.delete(listener);
				};
			};
			const getSnapshot = () => snapshot;
			function LeadSessionMark({ sessionId }) {
				const leads = (0, react.useSyncExternalStore)(subscribe, getSnapshot, getSnapshot);
				const mode = sessionId && Object.hasOwn(leads, sessionId) ? leads[sessionId] : void 0;
				if (!mode) return null;
				const isLeadMode = mode === "lead";
				const label = isLeadMode ? "项目主会话（任务拆解模式 /lead）" : "项目主会话（一般工作模式 /work）";
				return (0, react.createElement)("svg", {
					width: 14,
					height: 14,
					viewBox: "0 0 24 24",
					role: "img",
					"aria-label": label,
					"data-dsh-lead-mark": mode,
					style: {
						display: "block",
						flex: "0 0 14px",
						color: isLeadMode ? "var(--dsw-alias-state-business-primary, #4D6BFE)" : "currentColor",
						opacity: isLeadMode ? 1 : .72
					}
				}, (0, react.createElement)("title", null, label), (0, react.createElement)("path", {
					d: "M12 2.5 14.7 9.3 21.5 12 14.7 14.7 12 21.5 9.3 14.7 2.5 12 9.3 9.3Z",
					fill: isLeadMode ? "currentColor" : "none",
					stroke: "currentColor",
					strokeWidth: isLeadMode ? 1.2 : 1.8,
					strokeLinejoin: "round"
				}));
			}
			const slotName = "sidebar.session.row.leading";
			const anySlots = slots;
			const register = () => slots.register({
				name: slotName,
				id: "dsh-workplace-pro-lead-mark",
				order: 4
			}, LeadSessionMark);
			const unregister = typeof anySlots.inject === "function" ? anySlots.inject(slotName, register) : register();
			return () => {
				disposed = true;
				if (timer !== void 0) clearInterval(timer);
				if (typeof window !== "undefined") {
					window.removeEventListener(LEADS_CHANGED_EVENT, onChange);
					window.removeEventListener("focus", onChange);
				}
				if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
				unregister?.();
			};
		}
		//#endregion
		//#region src/client/api.ts
		/**
		* Client-side spaces API: the fetch face over the host's
		* `/workplace-pro/api/project` routes (`DIRS_API_BASE`; same-origin GUI,
		* loopback-fenced host side).
		* Every call throws {@link SpacesApiError} with the server's error message
		* on a non-2xx response.
		* @module dsh-workplace-pro/client/api
		*/
		/** A failed dirs call: HTTP status plus the host's error message. */
		var SpacesApiError = class extends Error {
			status;
			constructor(status, message) {
				super(message);
				this.status = status;
				this.name = "SpacesApiError";
			}
		};
		async function request(base, method, path, body, missingRouteMessage) {
			let response;
			try {
				response = await fetch(`${base}${path}`, {
					method,
					credentials: "same-origin",
					headers: body === void 0 ? void 0 : { "content-type": "application/json" },
					body: body === void 0 ? void 0 : JSON.stringify(body)
				});
			} catch (error) {
				throw new SpacesApiError(0, `网络请求失败：${error instanceof Error ? error.message : String(error)}`);
			}
			if (!response.ok) {
				let message = (response.status === 404 ? missingRouteMessage : void 0) ?? `HTTP ${response.status}`;
				try {
					const parsed = await response.json();
					if (typeof parsed.error === "string") message = parsed.error;
				} catch {}
				throw new SpacesApiError(response.status, message);
			}
			return await response.json();
		}
		function fetchEnvironment(refresh = false) {
			return request(PLUGIN_API_BASE, "GET", refresh ? "/environment?refresh=1" : "/environment");
		}
		function testEnvironmentIntegration(target) {
			return request(PLUGIN_API_BASE, "POST", "/environment/test", { target });
		}
		function createProjectBoardApi(base = DIRS_API_BASE) {
			const path = "/project-board";
			return {
				preview(scope, path, cwd) {
					return request(base, "POST", "/open-directory", {
						...scope,
						path,
						cwd,
						action: "preview"
					});
				},
				detail(workspaceId, projectId, directory) {
					const query = new URLSearchParams({
						workspaceId,
						projectId
					});
					if (directory !== void 0) query.set("directory", directory);
					return request(base, "GET", `${path}?${query}`);
				},
				calendarTargets(dida) {
					const query = new URLSearchParams(dida ? {
						...dida,
						didaTargets: "1"
					} : { calendarTargets: "1" });
					return request(base, "GET", `${path}?${query}`);
				},
				leads() {
					return request(base, "GET", `${path}?leads=1`).then((res) => res.leads ?? {});
				},
				read(workspaceId, folder, models) {
					const query = new URLSearchParams({
						workspaceId,
						folder,
						models: models ? "1" : "0"
					});
					return request(base, "GET", `${path}?${query}`);
				},
				async change(workspaceId, projectPath, action) {
					const result = await request(base, "POST", path, {
						workspaceId,
						path: projectPath,
						...action
					});
					if (action.action === "lead" || action.action === "configure-orchestration") notifyProjectLeadsChanged();
					return result;
				}
			};
		}
		/** Create the dirs API client against one base path. */
		function createSpacesApi(base = DIRS_API_BASE, scope) {
			const enc = encodeURIComponent;
			const scoped = scope ? `&${new URLSearchParams({ ...scope })}` : "";
			const folderRouteMissing = "文件夹会话服务尚未加载。请完全退出并重新打开 DSH 后再试。";
			return {
				folderSessions: (workspaceId, path) => request(base, "GET", `/folder-sessions?workspaceId=${enc(workspaceId)}&path=${enc(path)}`, void 0, folderRouteMissing),
				changeFolderSession: (workspaceId, path, change) => request(base, "POST", "/folder-sessions", {
					workspaceId,
					path,
					...change
				}, folderRouteMissing),
				getDirs: async (workspaceId) => {
					return (await request(base, "GET", `/dirs?workspaceId=${enc(workspaceId)}`)).dirs;
				},
				openPath: async (path, cwd = path, action) => {
					await request(base, "POST", "/open-directory", {
						...scope,
						path,
						cwd,
						action
					});
				},
				pickList: async (path) => {
					return await request(base, "GET", `/pick-list?path=${enc(path)}`);
				},
				project: async (cwd) => {
					return (await request(base, "GET", `/project?cwd=${enc(cwd)}${scoped}`)).project;
				},
				listDir: async (cwd, path) => {
					return await request(base, "GET", `/list?cwd=${enc(cwd)}&path=${enc(path)}${scoped}`);
				},
				searchProject: async (cwd, query, hideHidden) => {
					return (await request(base, "GET", `/search?cwd=${enc(cwd)}&query=${enc(query)}${scoped}${hideHidden ? "&hideHidden=1" : ""}`)).results;
				},
				upload: async (cwd, dir, files) => {
					return (await request(base, "POST", "/upload", {
						...scope,
						cwd,
						dir,
						files
					})).count;
				},
				downloadUrl: (cwd, path) => `${base}/file?cwd=${enc(cwd)}&path=${enc(path)}&download=1${scoped}`
			};
		}
		//#endregion
		//#region src/client/project-directory-settings.tsx
		const modes = [{
			id: "single",
			label: "根目录即项目"
		}, {
			id: "multiple",
			label: "子文件夹是项目"
		}];
		function ProjectModeButtons({ value, busy, select }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-segmented",
				role: "group",
				"aria-label": "工作区项目模式",
				children: modes.map((mode) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dsh-wp-segmented-item",
					"aria-pressed": value === mode.id,
					disabled: busy,
					onClick: () => {
						if (value !== mode.id) select(mode.id);
					},
					children: mode.label
				}, mode.id))
			});
		}
		function ProjectDirectorySettings({ api, workspace, onModeChanged }) {
			const [settings, setSettings] = (0, react.useState)();
			const [expanded, setExpanded] = (0, react.useState)(false);
			const [archive, setArchive] = (0, react.useState)();
			const [status, setStatus] = (0, react.useState)();
			const [busy, setBusy] = (0, react.useState)(false);
			const { workspaceId, path } = workspace;
			(0, react.useEffect)(() => {
				let active = true;
				api.read(workspaceId, "", false).then((value) => {
					if (active) setSettings(value.settings);
				}, (reason) => {
					if (active) setStatus(reason instanceof Error ? reason.message : String(reason));
				});
				return () => {
					active = false;
				};
			}, [api, workspaceId]);
			const configure = async (mode) => {
				setBusy(true);
				setStatus(void 0);
				try {
					await api.change(workspaceId, path, {
						action: "configure",
						mode
					});
					onModeChanged?.();
					setSettings((await api.read(workspaceId, "", false)).settings);
					setArchive(void 0);
					setStatus("项目模式已保存");
				} catch (reason) {
					setStatus(reason instanceof Error ? reason.message : String(reason));
				} finally {
					setBusy(false);
				}
			};
			const openArchive = async (projectId) => {
				setArchive({ projectId });
				const update = (result) => setArchive((current) => current?.projectId === projectId ? {
					projectId,
					...result
				} : current);
				try {
					update({ detail: await api.detail(workspaceId, projectId) });
				} catch (reason) {
					update({ error: reason instanceof Error ? reason.message : String(reason) });
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-settings-group-body",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-settings-row",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-settings-row-copy",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-wp-settings-row-label",
								children: "工作区项目模式"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-wp-settings-row-desc",
								children: "切换模式会保留原项目的任务、日程和会话记录。"
							})]
						}), settings && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectModeButtons, {
							value: settings.mode,
							busy,
							select: (mode) => void configure(mode)
						})]
					}),
					settings && settings.archived.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-settings-archive",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "button",
							size: "sm",
							variant: "outline",
							"aria-expanded": expanded,
							onClick: () => setExpanded((value) => !value),
							children: "旧项目记录"
						}), expanded && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-dialog-rows",
							children: settings.archived.map((record) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsh-wp-dialog-row",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-root-info",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
										type: "button",
										variant: "ghost",
										"aria-expanded": archive?.projectId === record.projectId,
										onClick: () => archive?.projectId === record.projectId ? setArchive(void 0) : void openArchive(record.projectId),
										children: record.folder === "." ? "根目录" : record.folder
									}), archive?.projectId === record.projectId && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dsh-wp-dialog-hint",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", { children: [
												record.members.length,
												" 个关联会话",
												record.missing ? " · 目录不可用" : ""
											] }),
											record.tasks.filter((task) => !task.implicit).map((task) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", { children: [task.title, task.dueDate ? ` · ${task.dueDate}` : ""] }, JSON.stringify([task.teamRoot, task.id]))),
											archive.detail?.events.map((event) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", { children: [
												event.date,
												" · ",
												event.title
											] }, event.id)),
											archive.detail?.activity.map((entry) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", { children: [
												entry.at.slice(0, 10),
												" · ",
												entry.title
											] }, entry.id)),
											archive.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
												role: "alert",
												children: archive.error
											})
										]
									})]
								})
							}, record.projectId))
						})]
					}),
					status && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						role: "status",
						className: "dsh-wp-dialog-hint",
						children: status
					})
				]
			});
		}
		//#endregion
		//#region src/client/handoff-modal.tsx
		/**
		* 共享的「交接会话」弹窗：新会话标题 + 目标模型 + 补充说明 + 保存纪要 / 立即发送。
		*
		* 从 `project-board.tsx` 抽出，供「高级接续选项…」与会话面板共用；提交只走调用方给的
		* `handoff`（宿主生成纪要、建会话、可选切模型）。
		*/
		/** 模型选项的取值编码：`provider + NUL + model`，避免两个字段互相包含时撞车。 */
		const routeKey = (provider, model) => `${provider}\u0000${model}`;
		function errorMessage$1(error) {
			return error instanceof Error ? error.message : String(error);
		}
		/**
		* 交接弹窗：新会话标题 + 目标模型 + 补充说明 + 「保存纪要」「立即发送」两个开关。
		*
		* 模型清单在打开时按需再读一次带 models 的快照——项目总览的常驻轮询不带模型。
		*/
		function HandoffModal({ api, workspaceId, folder, path, source, handoff, close, done }) {
			const [title, setTitle] = (0, react.useState)(() => `交接 · ${source.title}`.slice(0, 120));
			const [models, setModels] = (0, react.useState)();
			const [route, setRoute] = (0, react.useState)("");
			const [note, setNote] = (0, react.useState)("");
			const [saveFile, setSaveFile] = (0, react.useState)(true);
			const [autoSend, setAutoSend] = (0, react.useState)(false);
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)();
			const titleField = (0, react.useRef)(null);
			(0, react.useEffect)(() => {
				let active = true;
				api.read(workspaceId, folder, true).then((snapshot) => {
					if (active) setModels(snapshot.models);
				}, () => {
					if (active) setModels([]);
				});
				return () => {
					active = false;
				};
			}, [
				api,
				workspaceId,
				folder
			]);
			(0, react.useEffect)(() => {
				titleField.current?.focus();
			}, []);
			const chosen = models?.find((item) => routeKey(item.provider, item.model) === route);
			const submit = async () => {
				if (busy) return;
				setBusy(true);
				setError(void 0);
				try {
					await handoff(workspaceId, path, {
						sourceSessionId: source.id,
						...title.trim() === "" ? {} : { title: title.trim() },
						...chosen === void 0 ? {} : { route: {
							provider: chosen.provider,
							model: chosen.model,
							...chosen.defaultEffort ? { reasoningEffort: chosen.defaultEffort } : {}
						} },
						...note.trim() === "" ? {} : { note: note.trim() },
						saveFile,
						autoSend
					});
					done();
				} catch (reason) {
					setError(errorMessage$1(reason));
				} finally {
					setBusy(false);
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: "dsh-wp-handoff-modal",
				"aria-label": "交接会话",
				"aria-busy": busy || void 0,
				onSubmit: (event) => {
					event.preventDefault();
					submit();
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-handoff-head",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
							className: "dsh-wp-handoff-title",
							children: "交接会话"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
							className: "dsh-wp-handoff-note",
							children: [
								"把「",
								source.title,
								"」的核心内容整理成交接纪要，交给同项目的新会话继续。"
							]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-handoff-field",
						children: ["新会话标题", /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							ref: titleField,
							type: "text",
							"aria-label": "新会话标题",
							value: title,
							maxLength: 120,
							disabled: busy,
							placeholder: "交接 · 原会话标题",
							onChange: (event) => setTitle(event.target.value)
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-handoff-field",
						children: ["目标模型", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
							className: "dsh-wp-board-select",
							listClassName: "dsh-wp-board-options",
							"aria-label": "目标模型",
							value: route,
							disabled: busy || models === void 0,
							onChange: (event) => setRoute(event.target.value),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: "",
								children: "沿用当前会话模型"
							}), (models ?? []).map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("option", {
								value: routeKey(item.provider, item.model),
								title: item.label,
								children: [
									item.providerLabel ?? item.provider,
									" · ",
									item.label
								]
							}, routeKey(item.provider, item.model)))]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-handoff-field",
						children: ["补充说明", /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							"aria-label": "补充说明",
							rows: 3,
							value: note,
							disabled: busy,
							placeholder: "可选：交接重点、下一步要求",
							onChange: (event) => setNote(event.target.value)
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-handoff-options",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: "dsh-wp-handoff-check",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: saveFile,
								disabled: busy,
								onChange: (event) => setSaveFile(event.target.checked)
							}), "同时保存交接纪要到 Agents/过程稿/"]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: "dsh-wp-handoff-check",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: autoSend,
								disabled: busy,
								onChange: (event) => setAutoSend(event.target.checked)
							}), "创建后立即发送（否则预填草稿）"]
						})]
					}),
					error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "dsh-wp-handoff-error",
						children: error
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-board-actions dsh-wp-handoff-actions",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "button",
							variant: "ghost",
							disabled: busy,
							onClick: close,
							children: "取消"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "submit",
							variant: "primary",
							disabled: busy,
							children: busy ? "正在创建…" : "创建新会话"
						})]
					})
				]
			});
		}
		//#endregion
		//#region src/local-time.ts
		/**
		* 同步日程与任务时的本地时间与时区。
		*
		* 同步曾把 `Asia/Shanghai` 与 `+08:00` 写死，非东八区用户同步出去的时间会整体偏移。
		* 这里统一取系统时区，并按目标日期算出那一刻的真实偏移（含夏令时）。
		*/
		/** 当前系统时区；拿不到时退回 UTC。 */
		function resolveSystemTimeZone() {
			try {
				return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
			} catch {
				return "UTC";
			}
		}
		/** 某一时刻在指定时区的 UTC 偏移（分钟）。 */
		function offsetMinutesAt(instant, timeZone = resolveSystemTimeZone()) {
			const parts = new Intl.DateTimeFormat("en-US", {
				timeZone,
				hourCycle: "h23",
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "2-digit",
				minute: "2-digit",
				second: "2-digit"
			}).formatToParts(instant);
			const read = (type) => Number(parts.find((part) => part.type === type)?.value ?? "0");
			const asUtc = Date.UTC(read("year"), read("month") - 1, read("day"), read("hour"), read("minute"), read("second"));
			return Math.round((asUtc - instant.getTime()) / 6e4);
		}
		/** 分钟偏移格式化为 `+08:00` / `-05:00` / `+00:00`。 */
		function formatOffset(minutes) {
			const abs = Math.abs(minutes);
			return `${minutes < 0 ? "-" : "+"}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
		}
		/** 本地墙上时间（日期 + 可选时刻）在该日期的真实 UTC 偏移（分钟）。 */
		function localOffsetMinutes(date, time = "00:00", timeZone = resolveSystemTimeZone()) {
			const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
			const clock = /^(\d{2}):(\d{2})/.exec(time);
			const wall = match && clock ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(clock[1]), Number(clock[2])) : Date.parse(`${date}T${time}:00Z`);
			const guess = Number.isFinite(wall) ? wall : Date.now();
			const first = offsetMinutesAt(new Date(guess), timeZone);
			return offsetMinutesAt(/* @__PURE__ */ new Date(guess - first * 6e4), timeZone);
		}
		/**
		* 交给日历/滴答接口的本地时间与偏移。
		* @param date `YYYY-MM-DD`
		* @param time `HH:mm`，缺省为零点
		*/
		function localDateTime(date, time = "00:00", timeZone = resolveSystemTimeZone()) {
			return {
				iso: `${date}T${time}:00${formatOffset(localOffsetMinutes(date, time, timeZone))}`,
				timeZone
			};
		}
		//#endregion
		//#region src/project-ics.ts
		function escapeIcsText(value) {
			return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
		}
		function formatUtcStamp(date) {
			const pad = (n) => String(n).padStart(2, "0");
			return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
		}
		function compactDate(date) {
			return date.replace(/-/g, "");
		}
		function nextDate(date) {
			const [y, m, d] = date.split("-").map(Number);
			const next = new Date(Date.UTC(y, m - 1, d + 1));
			const pad = (n) => String(n).padStart(2, "0");
			return `${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`;
		}
		/**
		* 将项目日程列表导出为标准 RFC 5545 `.ics` 文本（零外部依赖，全平台可用）。
		* 双击生成的文件即可导入 Apple 日历、Outlook、Google Calendar 等任意日历客户端。
		*/
		function formatIcsCalendar(events, calendarName = "DSH 项目日程", now = /* @__PURE__ */ new Date(), timeZone) {
			const stamp = formatUtcStamp(now);
			const lines = [
				"BEGIN:VCALENDAR",
				"VERSION:2.0",
				"PRODID:-//dsh-workplace-pro//Project Calendar//CN",
				"CALSCALE:GREGORIAN",
				`X-WR-CALNAME:${escapeIcsText(calendarName)}`
			];
			for (const event of events) {
				lines.push("BEGIN:VEVENT");
				lines.push(`UID:${escapeIcsText(event.id)}@dsh-workplace-pro`);
				lines.push(`DTSTAMP:${stamp}`);
				if (event.time) {
					const startIso = localDateTime(event.date, event.time, timeZone).iso;
					const startMs = Date.parse(startIso);
					const endMs = startMs + 36e5;
					lines.push(`DTSTART:${formatUtcStamp(new Date(startMs))}`);
					lines.push(`DTEND:${formatUtcStamp(new Date(endMs))}`);
				} else {
					lines.push(`DTSTART;VALUE=DATE:${compactDate(event.date)}`);
					lines.push(`DTEND;VALUE=DATE:${nextDate(event.date)}`);
				}
				lines.push(`SUMMARY:${escapeIcsText(event.title)}`);
				if (event.notes) lines.push(`DESCRIPTION:${escapeIcsText(event.notes)}`);
				lines.push("END:VEVENT");
			}
			lines.push("END:VCALENDAR", "");
			return lines.join("\r\n");
		}
		//#endregion
		//#region src/client/runtime-icon.tsx
		const names = {
			"agy-runtime": "Antigravity",
			"codex-runtime": "Codex",
			"workbuddy-runtime": "WorkBuddy"
		};
		function RuntimeIcon({ provider }) {
			const gradient = (0, react.useId)();
			const name = provider && Object.hasOwn(names, provider) ? names[provider] : void 0;
			if (!name) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				className: "dsh-wp-work-runtime",
				width: "14",
				height: "14",
				viewBox: "0 0 24 24",
				role: "img",
				"aria-label": name,
				"data-runtime-provider": provider,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("title", { children: name }),
					provider === "agy-runtime" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("defs", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("linearGradient", {
						id: gradient,
						x2: "100%",
						y2: "100%",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("stop", { stopColor: "#4285F4" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("stop", {
								offset: "33%",
								stopColor: "#EA4335"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("stop", {
								offset: "66%",
								stopColor: "#FBBC05"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("stop", {
								offset: "100%",
								stopColor: "#34A853"
							})
						]
					}) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
						d: "M12 3 4.5 20c1.6 1.3 3.9-.9 7.5-3.6 3.6 2.7 5.9 4.9 7.5 3.6Z",
						fill: `url(#${gradient})`
					})] }),
					provider === "codex-runtime" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
						fill: "var(--dsw-alias-label-primary, currentColor)",
						d: "M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5Z"
					}),
					provider === "workbuddy-runtime" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
							x: "1",
							y: "1",
							width: "22",
							height: "22",
							rx: "6",
							fill: "#07B989"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
							d: "M4 12 6.5 5l4 3h3l4-3 2.5 7v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z",
							fill: "#F2FFF9"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
							x: "7",
							y: "11",
							width: "10",
							height: "6",
							rx: "3",
							fill: "#07B989"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
							d: "M10 13v2m4-2v2",
							stroke: "#fff",
							strokeWidth: "1.5",
							strokeLinecap: "round"
						})
					] })
				]
			});
		}
		//#endregion
		//#region src/client/project-workbench.tsx
		const projectPages = [
			["command", "指挥台"],
			["sessions", "会话"],
			["files", "文件"],
			["schedule-tasks", "日程与任务"]
		];
		function stripMarkdown(value) {
			return value.replace(/^#{1,6}\s+/gm, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`~]+/g, "").replace(/\s+/g, " ").trim();
		}
		function FileChipIcon() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				className: "dsh-wp-work-file-chip-icon",
				width: "12",
				height: "12",
				viewBox: "0 0 16 16",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.4",
				"aria-hidden": "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M4 2.5h5.2L12.5 5.8V13a.8.8 0 0 1-.8.8H4.3a.8.8 0 0 1-.8-.8V3.3a.8.8 0 0 1 .5-.8Z",
					strokeLinejoin: "round"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M9 2.5V6h3.5",
					strokeLinejoin: "round"
				})]
			});
		}
		function LeadStar({ active }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: "15",
				height: "15",
				viewBox: "0 0 24 24",
				"aria-hidden": "true",
				style: {
					display: "block",
					flex: "0 0 15px",
					color: active ? "var(--dsw-alias-state-business-primary, #4D6BFE)" : "var(--board-secondary)"
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M12 2.5 14.7 9.3 21.5 12 14.7 14.7 12 21.5 9.3 14.7 2.5 12 9.3 9.3Z",
					fill: active ? "currentColor" : "none",
					stroke: "currentColor",
					strokeWidth: active ? 1.2 : 1.7,
					strokeLinejoin: "round"
				})
			});
		}
		const projectDay = new Intl.DateTimeFormat("en-CA", {
			year: "numeric",
			month: "2-digit",
			day: "2-digit"
		});
		const timeLabel = new Intl.DateTimeFormat("zh-CN", {
			month: "short",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit"
		});
		const week = [
			"一",
			"二",
			"三",
			"四",
			"五",
			"六",
			"日"
		];
		const types = {
			event: "日程",
			deadline: "期限",
			task: "任务到期"
		};
		const taskStates = {
			todo: "待开始",
			active: "进行中",
			waiting: "待答复",
			review: "待验收",
			done: "已完成",
			blocked: "等待前置",
			interrupted: "已中断",
			cancelled: "已取消"
		};
		function today() {
			return projectDay.format(/* @__PURE__ */ new Date());
		}
		function dateLabel(value) {
			return value === today() ? "今天" : `${Number(value.slice(5, 7))}月${Number(value.slice(8))}日`;
		}
		function activityTime(value) {
			return timeLabel.format(new Date(value));
		}
		function taskTitle(task, sessionName) {
			return task.title?.trim() || task.sessionId && sessionName(task.sessionId) || "未命名任务";
		}
		function agendaKey(item) {
			return item.kind === "task" ? projectTaskSyncKey(item) : item.id;
		}
		function calendarDays(month) {
			const first = /* @__PURE__ */ new Date(`${month}-01T00:00:00Z`);
			const offset = (first.getUTCDay() + 6) % 7;
			const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
			const total = Math.ceil((offset + daysInMonth) / 7) * 7;
			return Array.from({ length: total }, (_, index) => {
				const day = new Date(first);
				day.setUTCDate(day.getUTCDate() - offset + index);
				return day.toISOString().slice(0, 10);
			});
		}
		function moveMonth(month, direction) {
			const date = /* @__PURE__ */ new Date(`${month}-01T00:00:00Z`);
			date.setUTCMonth(date.getUTCMonth() + direction);
			return date.toISOString().slice(0, 7);
		}
		function agendaItems(tasks, events, sessionName) {
			const taskDates = tasks.flatMap((task) => task.dueDate && task.state !== "done" ? [{
				id: task.id,
				title: taskTitle(task, sessionName),
				date: task.dueDate,
				kind: "task",
				teamRoot: task.teamRoot
			}] : []);
			return [...events, ...taskDates].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title));
		}
		function Block({ title, header, button, children }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dsh-wp-work-section",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", { children: [header ?? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: title }), button] }), children]
			});
		}
		function Entry({ title, meta, onClick, badge, icon }) {
			const inner = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "dsh-wp-work-entry-copy",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "dsh-wp-work-entry-title",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-wp-work-entry-name",
							children: title
						}),
						icon,
						badge && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Tag, {
							tone: "neutral",
							className: "dsh-wp-work-entry-badge",
							children: badge
						})
					]
				}), meta && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: meta })]
			}), onClick && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconRightUpOutlineRegular, {
				size: 14,
				className: "dsh-wp-work-entry-arrow"
			})] });
			return onClick ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "dsh-wp-work-entry",
				onClick,
				children: inner
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-work-entry",
				children: inner
			});
		}
		function Empty({ children }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "dsh-wp-work-empty",
				children
			});
		}
		/**
		* 「待答复」的子会话提问：正文 + 可选快捷答案 + 行内代答输入。
		*
		* 快捷选项只是把答案**填进输入框**（用户可修改），提交仍须按「直接回复」；答复由
		* 工作台以 `reply-question` 走宿主侧 `replyQuestion`，与主会话用 `project_reply` 答复等价。
		*/
		function QuestionReply({ question, busy, reply }) {
			const [answer, setAnswer] = (0, react.useState)("");
			const submit = (event) => {
				event.preventDefault();
				const value = answer.trim();
				if (value === "" || busy) return;
				reply(value);
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dsh-wp-work-question",
				"aria-label": "待答复的子会话提问",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-work-question-head",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-wp-state-pill",
							"data-task-state": "waiting",
							children: "待答复"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-wp-board-meta",
							children: activityTime(question.askedAt)
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dsh-wp-work-question-text",
						children: question.text
					}),
					!!question.options?.length && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-work-question-options",
						children: question.options.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: busy,
							onClick: () => setAnswer(option),
							children: option
						}, option))
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
						className: "dsh-wp-work-question-reply",
						onSubmit: submit,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							"aria-label": "答复子会话提问",
							placeholder: "直接回复子会话…",
							value: answer,
							maxLength: 16e3,
							disabled: busy,
							onChange: (event) => setAnswer(event.target.value)
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "submit",
							size: "sm",
							variant: "primary",
							disabled: busy || answer.trim() === "",
							children: "直接回复"
						})]
					})
				]
			});
		}
		function ReviewActions({ task, busy, change }) {
			const [note, setNote] = (0, react.useState)();
			const revision = task.revision ?? 0;
			if (note !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: "dsh-wp-work-question-reply",
				onSubmit: (event) => {
					event.preventDefault();
					if (note.trim() && !busy) change({
						action: "reject-gate",
						id: task.id,
						revision,
						note: note.trim()
					});
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						autoFocus: true,
						required: true,
						"aria-label": "修改意见",
						placeholder: "写明需要修改的内容",
						maxLength: 2e3,
						value: note,
						disabled: busy,
						onChange: (event) => setNote(event.target.value)
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
						type: "submit",
						size: "sm",
						variant: "primary",
						disabled: busy || !note.trim(),
						children: "发回原会话"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
						type: "button",
						size: "sm",
						variant: "ghost",
						disabled: busy,
						onClick: () => setNote(void 0),
						children: "取消"
					})
				]
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
				type: "button",
				size: "sm",
				variant: "primary",
				className: "dsh-wp-dispatch-op-btn",
				disabled: busy,
				onClick: () => void change({
					action: "approve-gate",
					id: task.id,
					revision
				}),
				children: "批准放行"
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
				type: "button",
				size: "sm",
				variant: "outline",
				className: "dsh-wp-dispatch-op-btn",
				disabled: busy,
				onClick: () => setNote(""),
				children: "退回修改"
			})] });
		}
		function WorkbenchPages(props) {
			const { page, detail, tasks, lead, changePage, editTask, editEvent, openFile } = props;
			const agenda = agendaItems(tasks, detail?.events ?? [], props.sessionName);
			const visitTask = (task) => {
				changePage("schedule-tasks");
				if (props.canUpdateTask(task)) editTask(task);
			};
			const visitAgenda = (item) => {
				if (item.kind === "task") {
					const task = tasks.find((row) => row.id === item.id && row.teamRoot === item.teamRoot);
					if (task) visitTask(task);
				} else {
					changePage("schedule-tasks");
					props.onCalendarDate(item.date);
					editEvent(item);
				}
			};
			if (page === "sessions") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-work-stack",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectSessions, {
					rows: props.sessions,
					lead,
					actions: props.sessionActions,
					open: props.openSession,
					configureLead: props.configureLead,
					unlink: props.unlinkSession,
					busy: props.busy,
					compare: props.compareSession,
					handoff: props.handoffSession
				})
			});
			if (page === "files") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-work-stack",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
					className: "dsh-wp-work-section dsh-wp-work-files-card",
					"aria-label": "项目文件",
					children: props.files
				})
			});
			if (page === "schedule-tasks") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-work-schedule-grid",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectCalendar, {
					items: agenda,
					select: visitAgenda,
					date: props.calendarDate,
					setDate: props.onCalendarDate,
					sync: props.syncEvent,
					results: detail?.syncResults,
					newEvent: props.newEvent
				}), props.taskList]
			});
			const upcoming = agenda.filter((item) => item.date >= today()).slice(0, 5);
			const completions = /* @__PURE__ */ new Map();
			for (const item of detail?.activity ?? []) if (item.kind === "task" && item.target && item.title.startsWith("已完成 · ") && !completions.has(item.target)) completions.set(item.target, item.at);
			const recent = tasks.filter((task) => task.state === "done" && !task.hearingId).reverse().sort((a, b) => (completions.get(b.id) ?? "").localeCompare(completions.get(a.id) ?? "")).slice(0, 3);
			const dispatches = [
				...tasks.filter((task) => task.state === "waiting"),
				...tasks.filter((task) => task.state === "review"),
				...tasks.filter((task) => task.state === "interrupted"),
				...tasks.filter((task) => task.state === "active"),
				...tasks.filter((task) => task.state === "blocked"),
				...recent
			];
			const attention = tasks.filter((task) => [
				"waiting",
				"review",
				"interrupted"
			].includes(task.state)).length;
			const activity = detail?.activity ?? [];
			const activityEntry = (item) => {
				const task = item.kind === "task" ? tasks.find((row) => row.id === item.target) : void 0;
				const event = item.kind === "calendar" ? agenda.find((row) => row.kind !== "task" && row.id === item.target) : void 0;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Entry, {
					title: item.title,
					meta: activityTime(item.at),
					onClick: task ? () => visitTask(task) : event ? () => visitAgenda(event) : void 0
				}, item.id);
			};
			const inLeadMode = props.leadMode === "lead";
			const caseDash = props.caseDashboard;
			const pendingItems = (caseDash?.pendingItems ?? []).filter((item) => !item.done);
			const pendingCount = caseDash ? caseDash.pendingOpenCount : 0;
			const recentArtifacts = caseDash?.recentArtifacts ?? [];
			const nextEvent = caseDash?.nextEvent?.at ? caseDash.nextEvent : void 0;
			const showLeadingSlot = pendingItems.length > 0 && dispatches.length > 0;
			const openPendingView = props.openCasePending ?? caseDash?.openPending;
			const progressParts = [attention ? `${attention} 项待处理` : "", pendingCount > 0 ? `${pendingCount} 项待核` : ""].filter(Boolean);
			const progressTitle = progressParts.length ? `项目进展 · ${progressParts.join(" · ")}` : "项目进展";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-work-stack",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dsh-wp-work-lead",
						"aria-label": "主会话编排",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-work-lead-copy",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-wp-work-lead-title-row",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(LeadStar, { active: Boolean(lead && inLeadMode) }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: lead ? props.sessionName(lead) : "尚未设置主会话" }),
									lead && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "dsh-wp-mode-pill",
										"data-lead-mode": props.leadMode,
										disabled: props.busy,
										title: inLeadMode ? "点击切换至一般工作模式 (/work)" : "点击切换至任务拆解模式 (/lead)",
										onClick: props.toggleLeadMode,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsh-wp-mode-dot",
											"aria-hidden": "true"
										}), inLeadMode ? "任务拆解模式 · /lead" : "一般工作模式 · /work"]
									}),
									lead && props.leadStatus && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-board-meta",
										children: props.leadStatus
									})
								]
							}), lead ? props.projectMeta && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-wp-work-lead-sub",
								children: props.projectMeta
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "dsh-wp-board-meta",
								children: ["指定一条主会话后，可在此一键切换 /lead 拆解并自动回流产出。", props.projectMeta ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [" · ", props.projectMeta] }) : null]
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-work-lead-control",
							children: [
								lead && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
									type: "button",
									size: "sm",
									variant: "outline",
									className: "dsh-wp-work-lead-open",
									onClick: () => props.openSession(lead),
									children: "进入主会话 ↗"
								}),
								props.splitButton,
								props.newSession,
								props.leadControl
							]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Block, {
						title: progressTitle,
						button: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-work-section-head-actions",
							children: [openPendingView && pendingItems.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								type: "button",
								size: "sm",
								variant: "ghost",
								onClick: openPendingView,
								children: "全部待核 ↗"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								type: "button",
								size: "sm",
								variant: "ghost",
								onClick: () => changePage("schedule-tasks"),
								children: "全部任务"
							})]
						}),
						children: dispatches.length || pendingItems.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-work-dispatches",
							children: [dispatches.map((task) => {
								const title = taskTitle(task, props.sessionName);
								const carrier = !!task.hearingId ? "庭审准备" : task.dispatchKind === "subagent" || task.child ? "子代理" : task.dispatchKind === "session" || task.source === "delegated" ? "独立会话" : "手动任务";
								const summary = task.callbackSummary ? stripMarkdown(task.callbackSummary) : void 0;
								const question = task.state === "waiting" ? task.pendingQuestion : void 0;
								return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("article", {
									className: "dsh-wp-work-dispatch",
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-wp-work-dispatch-row",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-wp-work-dispatch-title",
													children: [
														showLeadingSlot && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
															className: "dsh-wp-work-lead-slot",
															"data-task-state": task.state,
															"aria-hidden": "true",
															children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: "dsh-wp-work-lead-dot" })
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: task.hearingId ? "dsh-wp-work-pending-title" : "dsh-wp-board-task",
															title: task.hearingId ? title : void 0,
															onClick: () => visitTask(task),
															children: title
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RuntimeIcon, { provider: task.runtimeProvider }),
														task.decisionGate?.required && task.state === "review" && !!task.revision && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
															className: "dsh-wp-run-badge",
															children: [
																"第 ",
																task.revision,
																" 版"
															]
														})
													]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-wp-work-dispatch-meta",
													children: [
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
															className: "dsh-wp-work-carrier",
															title: task.runId ? `批次 ${task.runId}` : void 0,
															children: carrier
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
															className: "dsh-wp-state-pill",
															"data-task-state": task.state,
															children: taskStates[task.state]
														}),
														task.dueDate && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("time", {
															className: "dsh-wp-board-meta",
															dateTime: task.dueDate,
															children: [dateLabel(task.dueDate), "到期"]
														})
													]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-wp-board-actions dsh-wp-work-dispatch-actions",
													children: [
														props.openTask && (task.sessionId || task.child) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
															type: "button",
															size: "sm",
															variant: "outline",
															className: "dsh-wp-dispatch-op-btn",
															onClick: () => props.openTask?.(task),
															children: "进入会话"
														}),
														task.state === "review" && task.decisionGate?.required && props.change && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ReviewActions, {
															task,
															busy: props.busy,
															change: props.change
														}, task.revision ?? 0),
														task.state === "review" && !task.decisionGate?.required && props.acceptTask && (task.source !== "team" || task.teamRoot && task.revision !== void 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
															type: "button",
															size: "sm",
															variant: "outline",
															className: "dsh-wp-dispatch-op-btn dsh-wp-dispatch-accept-btn",
															disabled: props.busy,
															onClick: () => props.acceptTask?.(task),
															children: "通过"
														}),
														(task.state === "active" || task.state === "waiting") && task.source === "delegated" && props.change && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
															type: "button",
															size: "sm",
															variant: "ghost",
															className: "dsh-wp-dispatch-op-btn",
															disabled: props.busy,
															onClick: () => void props.change?.({
																action: "cancel-task",
																id: task.id
															}),
															children: "取消"
														}),
														task.state === "interrupted" && task.source === "delegated" && props.change && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
															type: "button",
															size: "sm",
															variant: "primary",
															className: "dsh-wp-dispatch-op-btn",
															disabled: props.busy,
															onClick: () => void props.change?.({
																action: "resume-task",
																id: task.id
															}),
															children: "继续执行"
														})
													]
												})
											]
										}),
										task.state === "review" && task.acceptanceCriteria && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
											className: "dsh-wp-work-question-text",
											children: ["验收标准 · ", task.acceptanceCriteria]
										}),
										summary && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											className: "dsh-wp-work-callback",
											title: summary,
											children: summary
										}),
										question && (props.change ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(QuestionReply, {
											question,
											busy: props.busy,
											reply: (answer) => props.change?.({
												action: "reply-question",
												id: task.id,
												askId: question.id,
												answer
											})
										}, question.id) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
											className: "dsh-wp-work-question",
											"aria-label": "待答复的子会话提问",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
												className: "dsh-wp-work-question-head",
												children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-state-pill",
													"data-task-state": "waiting",
													children: "待答复"
												})
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
												className: "dsh-wp-work-question-text",
												children: question.text
											})]
										})),
										(!!task.artifactsJson?.length || task.callbackFullPath) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-wp-work-artifacts",
											"aria-label": "产出文件",
											children: [(task.artifactsJson ?? []).map((path) => openFile ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
												type: "button",
												className: "dsh-wp-work-file-chip",
												title: path,
												onClick: () => openFile(path),
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileChipIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: basename(path) })]
											}, path) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
												className: "dsh-wp-work-file-chip",
												title: path,
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileChipIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: basename(path) })]
											}, path)), task.callbackFullPath && (openFile ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
												type: "button",
												className: "dsh-wp-work-file-chip",
												title: task.callbackFullPath,
												onClick: () => openFile(task.callbackFullPath),
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileChipIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "完整回报 .md" })]
											}, "callback-full") : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
												className: "dsh-wp-work-file-chip",
												title: task.callbackFullPath,
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileChipIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "完整回报 .md" })]
											}, "callback-full"))]
										})
									]
								}, projectTaskSyncKey(task));
							}), pendingItems.slice(0, 3).map((item) => {
								const meta = item.due ? `${item.due.length >= 10 ? dateLabel(item.due.slice(0, 10)) : item.due}到期` : "";
								return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("article", {
									className: "dsh-wp-work-dispatch dsh-wp-work-pending-row",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dsh-wp-work-dispatch-row",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-wp-work-dispatch-title",
											children: [caseDash?.togglePending && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "dsh-wp-work-lead-slot",
												children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													type: "checkbox",
													className: "dsh-wp-work-pending-check",
													disabled: props.busy,
													"aria-label": `完成待核：${item.title}`,
													onChange: (event) => void caseDash.togglePending?.(item.id, event.target.checked)
												})
											}), openPendingView ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-wp-work-pending-title",
												title: item.title,
												onClick: openPendingView,
												children: item.title
											}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "dsh-wp-work-pending-title",
												title: item.title,
												children: item.title
											})]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-wp-work-dispatch-meta",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-state-pill",
													"data-task-state": "review",
													children: "待核"
												}),
												item.issueRef && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-run-badge",
													children: item.issueRef
												}),
												meta && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-board-meta",
													children: meta
												})
											]
										})]
									})
								}, `pending:${item.id}`);
							})]
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, { children: "暂无进行中、待验收或最近完成的任务。" })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-work-columns dsh-wp-work-summaries",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Block, {
							title: "近期截止与日程",
							button: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								type: "button",
								size: "sm",
								variant: "ghost",
								onClick: () => changePage("schedule-tasks"),
								children: "日程与任务 ↗"
							}),
							children: [nextEvent && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Entry, {
								title: nextEvent.title || "开庭 / 程序节点",
								badge: "程序节点",
								meta: [nextEvent.at.length >= 10 ? activityTime(nextEvent.at) : nextEvent.at, nextEvent.location].filter(Boolean).join(" · "),
								onClick: () => changePage("schedule-tasks")
							}), !nextEvent && upcoming.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, { children: props.detailError ? "日程暂时无法读取" : detail ? "近期暂无日程" : "正在读取日程…" }) : upcoming.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Entry, {
								title: item.title,
								meta: `${dateLabel(item.date)}${item.time ? ` ${item.time}` : ""} · ${types[item.kind]}`,
								onClick: () => visitAgenda(item)
							}, agendaKey(item)))]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Block, {
							title: "项目动态与回顾",
							button: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								type: "button",
								variant: "ghost",
								size: "sm",
								onClick: props.editReview,
								children: "记录审阅"
							}),
							children: [
								recentArtifacts.slice(0, 5).map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Entry, {
									title: item.title,
									meta: [item.kind || "案件成果", item.at ? String(item.at).slice(0, 10) : ""].filter(Boolean).join(" · "),
									onClick: item.path && caseDash?.openArtifact ? () => caseDash.openArtifact?.(item.path) : void 0
								}, `art:${item.id}`)),
								activity.length || recentArtifacts.length ? activity.slice(0, 5).map(activityEntry) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, { children: props.detailError || (detail ? "暂无项目记录" : "正在读取项目记录…") }),
								activity.length > 5 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
									className: "dsh-wp-work-history",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: "查看较早动态" }), activity.slice(5).map(activityEntry)]
								})
							]
						})]
					})
				]
			});
		}
		function ProjectSessions({ rows, lead, open, configureLead, unlink, busy, actions, compare, handoff }) {
			const [query, setQuery] = (0, react.useState)("");
			const [leadOnly, setLeadOnly] = (0, react.useState)(false);
			const [menu, setMenu] = (0, react.useState)();
			const trigger = (0, react.useRef)(null);
			const needle = query.trim().toLocaleLowerCase();
			const visible = rows.filter((row) => (!leadOnly || row.id === lead) && row.title.toLocaleLowerCase().includes(needle));
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dsh-wp-work-section dsh-wp-work-sessions-card",
				"aria-label": "项目会话",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-work-toolbar",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: "dsh-wp-work-search",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconSearchOutlineRegular, { size: 16 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "search",
								"aria-label": "搜索会话标题",
								placeholder: "搜索会话标题…",
								value: query,
								onChange: (event) => setQuery(event.target.value)
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-work-scope",
							role: "group",
							"aria-label": "会话筛选",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-pressed": !leadOnly,
								onClick: () => setLeadOnly(false),
								children: "全部"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-pressed": leadOnly,
								onClick: () => setLeadOnly(true),
								children: "主会话"
							})]
						}),
						actions
					]
				}), visible.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-work-sessions-list",
					children: visible.map((row) => {
						const label = `${row.title}的会话操作`;
						const isLead = row.id === lead;
						const time = row.updatedAt && row.updatedAt > 0 ? `更新于 ${activityTime(row.updatedAt)}` : void 0;
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-work-action-row",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Entry, {
									title: row.title,
									icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RuntimeIcon, { provider: row.runtimeProvider }),
									badge: isLead ? "主会话" : void 0,
									meta: time,
									onClick: () => open(row.id)
								}),
								compare && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dsh-wp-work-compare",
									disabled: busy,
									title: `以「${row.title}」为右栏打开双列`,
									onClick: () => compare(row.id),
									children: "右栏对照"
								}),
								handoff && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dsh-wp-work-handoff",
									disabled: busy,
									title: `把「${row.title}」交接成新会话`,
									onClick: () => handoff(row.id),
									children: "交接"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Menu, {
									open: menu === row.id,
									onClose: () => setMenu(void 0),
									align: "end",
									portal: true,
									dense: true,
									anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
										type: "button",
										size: "sm",
										variant: "ghost",
										className: "dsh-wp-board-more",
										"aria-label": label,
										title: label,
										"aria-haspopup": "menu",
										"aria-expanded": menu === row.id,
										disabled: busy,
										onClick: (event) => {
											trigger.current = event.currentTarget;
											setMenu(menu === row.id ? void 0 : row.id);
										},
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconEllipsisOutlineRegular, { size: 16 })
									}),
									items: [
										{
											id: "open",
											label: "打开"
										},
										{
											id: "lead",
											label: isLead ? "配置主会话" : "设为主会话"
										},
										...!isLead && unlink ? [{
											id: "unlink",
											label: "解除关联"
										}] : []
									],
									onSelect: (action) => {
										setMenu(void 0);
										if (action === "open") open(row.id);
										if (action === "lead") configureLead(row.id, trigger.current ?? void 0);
										if (action === "unlink") unlink?.(row.id);
									}
								})
							]
						}, row.id);
					})
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, { children: rows.length ? "没有符合条件的会话" : "暂无项目会话" })]
			});
		}
		function ProjectCalendar({ items, select, date, setDate, sync, results, newEvent }) {
			const now = today();
			const month = date.slice(0, 7);
			const grouped = /* @__PURE__ */ new Map();
			for (const item of items) {
				const group = grouped.get(item.date);
				if (group) group.push(item);
				else grouped.set(item.date, [item]);
			}
			const rows = (entries) => entries.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-work-action-row",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Entry, {
					title: item.title,
					meta: [
						item.time,
						types[item.kind],
						item.basis
					].filter(Boolean).join(" · "),
					onClick: () => select(item)
				}), item.kind !== "task" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-board-actions",
					children: [results?.find((result) => result.item === item.id)?.message && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dsh-wp-board-meta",
						children: results.find((result) => result.item === item.id)?.message
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
						type: "button",
						size: "sm",
						variant: "ghost",
						onClick: () => sync(item),
						children: "同步…"
					})]
				})]
			}, agendaKey(item)));
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dsh-wp-work-section dsh-wp-work-calendar-card",
				"aria-label": "项目日程",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
						className: "dsh-wp-work-calendar-head",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-work-calendar-nav",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h4", { children: [
								month.slice(0, 4),
								"年",
								Number(month.slice(5)),
								"月"
							] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-wp-work-calendar-nav-group",
								role: "group",
								"aria-label": "切换月份",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
										type: "button",
										size: "sm",
										variant: "ghost",
										className: "dsh-wp-work-calendar-nav-btn",
										onClick: () => setDate(`${moveMonth(month, -1)}-01`),
										children: "上月"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
										type: "button",
										size: "sm",
										variant: "ghost",
										className: "dsh-wp-work-calendar-nav-btn",
										onClick: () => setDate(now),
										children: "今天"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
										type: "button",
										size: "sm",
										variant: "ghost",
										className: "dsh-wp-work-calendar-nav-btn",
										onClick: () => setDate(`${moveMonth(month, 1)}-01`),
										children: "下月"
									})
								]
							})]
						}), newEvent]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-work-calendar",
						children: [week.map((day) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-wp-work-weekday",
							children: day
						}, day)), calendarDays(month).map((day) => {
							const entries = grouped.get(day) ?? [];
							return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								"aria-label": `${day}${entries.length ? `，${entries.length} 项` : ""}`,
								"aria-pressed": day === date,
								"aria-current": day === now ? "date" : void 0,
								"data-outside": day.slice(0, 7) !== month || void 0,
								onClick: () => setDate(day),
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-work-calendar-daynum",
										children: Number(day.slice(8))
									}),
									entries.slice(0, 2).map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-work-calendar-event",
										title: `${types[item.kind]} · ${item.title}`,
										children: item.title
									}, agendaKey(item))),
									entries.length > 2 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: "dsh-wp-work-calendar-count",
										children: ["+", entries.length - 2]
									})
								]
							}, day);
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-work-calendar-day",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h5", { children: dateLabel(date) }), grouped.get(date)?.length ? rows(grouped.get(date)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, { children: "当天暂无安排。可用右上角「新建日程」添加。" })]
					})
				]
			});
		}
		function useDatePickerPosition(open, anchorRef, panelRef) {
			const [pos, setPos] = (0, react.useState)({
				top: 0,
				left: 0
			});
			(0, react.useEffect)(() => {
				if (!open) return;
				const update = () => {
					const anchor = anchorRef.current;
					if (!anchor) return;
					const rect = anchor.getBoundingClientRect();
					const panelWidth = panelRef.current?.offsetWidth || 248;
					const panelHeight = panelRef.current?.offsetHeight || 280;
					const margin = 8;
					const gap = 4;
					const vw = window.innerWidth || 1024;
					const vh = window.innerHeight || 768;
					const left = Math.max(margin, Math.min(rect.left, vw - panelWidth - margin));
					const below = rect.bottom + gap;
					const above = rect.top - panelHeight - gap;
					const top = below + panelHeight <= vh - margin || above < margin ? Math.max(margin, Math.min(below, vh - panelHeight - margin)) : above;
					setPos({
						top,
						left
					});
				};
				update();
				window.addEventListener("resize", update);
				window.addEventListener("scroll", update, true);
				return () => {
					window.removeEventListener("resize", update);
					window.removeEventListener("scroll", update, true);
				};
			}, [
				open,
				anchorRef,
				panelRef
			]);
			return pos;
		}
		function WorkbenchDateField({ value, label, required, disabled, change, compact = false }) {
			const [open, setOpen] = (0, react.useState)(false);
			const [month, setMonth] = (0, react.useState)("");
			const trigger = (0, react.useRef)(null);
			const panel = (0, react.useRef)(null);
			const dialogId = (0, react.useId)();
			const position = useDatePickerPosition(open && !disabled, trigger, panel);
			(0, react.useEffect)(() => {
				if (!open || disabled) return;
				const onPointerDown = (event) => {
					const target = event.target;
					if (!target) return;
					if (trigger.current?.contains(target) || panel.current?.contains(target)) return;
					setOpen(false);
				};
				document.addEventListener("pointerdown", onPointerDown, true);
				return () => document.removeEventListener("pointerdown", onPointerDown, true);
			}, [open, disabled]);
			(0, react.useEffect)(() => {
				if (!open || disabled) return;
				const selected = panel.current?.querySelector("[aria-pressed=\"true\"]");
				const current = panel.current?.querySelector("[aria-current=\"date\"]");
				(selected ?? current)?.focus({ preventScroll: true });
			}, [open, disabled]);
			const close = () => {
				setOpen(false);
				trigger.current?.focus({ preventScroll: true });
			};
			const choose = (date) => {
				change(date);
				close();
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: compact ? "dsh-wp-work-date-cell" : "dsh-wp-board-field",
				"data-empty": compact && !value ? "true" : void 0,
				children: [
					compact ? null : label,
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						className: compact ? "dsh-wp-work-date-inline" : "dsh-wp-board-select dsh-wp-work-date-trigger",
						type: "button",
						ref: trigger,
						disabled,
						"aria-label": `${label}：${value || "请选择日期"}`,
						"aria-haspopup": "dialog",
						"aria-expanded": open && !disabled,
						"aria-controls": open && !disabled ? dialogId : void 0,
						onClick: () => {
							setMonth((value || today()).slice(0, 7));
							setOpen((value) => !value);
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: value ? value.replaceAll("-", "/") : compact ? "设到期日" : "请选择日期" }), !compact && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
							"aria-hidden": "true",
							width: "16",
							height: "16",
							viewBox: "0 0 16 16",
							fill: "none",
							stroke: "currentColor",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
								x: "2.5",
								y: "3.5",
								width: "11",
								height: "10",
								rx: "2"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M5 2v3m6-3v3M3 7h10" })]
						})]
					}),
					open && !disabled && (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						ref: panel,
						id: dialogId,
						className: "dsh-wp-work-date-picker",
						role: "dialog",
						"aria-label": label,
						style: {
							position: "fixed",
							...position
						},
						onBlur: (event) => {
							if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== trigger.current) setOpen(false);
						},
						onKeyDown: (event) => {
							if (event.key === "Escape") {
								event.stopPropagation();
								event.preventDefault();
								close();
							}
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
									type: "button",
									size: "sm",
									variant: "ghost",
									"aria-label": "上月",
									title: "上月",
									onClick: () => setMonth(moveMonth(month, -1)),
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconChevronLeftOutlineRegular, { size: 16 })
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
									month.slice(0, 4),
									" 年 ",
									Number(month.slice(5)),
									" 月"
								] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
									type: "button",
									size: "sm",
									variant: "ghost",
									"aria-label": "下月",
									title: "下月",
									onClick: () => setMonth(moveMonth(month, 1)),
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconChevronRightOutlineRegular, { size: 16 })
								})
							] }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-wp-work-date-grid",
								children: [week.map((day) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: day }, day)), calendarDays(month).map((day) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									"aria-label": day,
									"aria-pressed": day === value,
									"aria-current": day === today() ? "date" : void 0,
									"data-outside": day.slice(0, 7) !== month || void 0,
									onClick: () => choose(day),
									children: Number(day.slice(8))
								}, day))]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("footer", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								type: "button",
								size: "sm",
								variant: "ghost",
								onClick: () => choose(today()),
								children: "今天"
							}), !required && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								type: "button",
								size: "sm",
								variant: "ghost",
								onClick: () => choose(""),
								children: "清除"
							})] })
						]
					}), document.body)
				]
			});
		}
		function WorkbenchEditor({ editor, members, sessionName, onSave, onClose, busy }) {
			const event = editor.kind === "event" ? editor.event : void 0;
			const task = editor.kind === "task" ? editor.task : void 0;
			const [date, setDate] = (0, react.useState)(task?.dueDate ?? event?.date ?? (editor.kind === "event" ? editor.date ?? today() : ""));
			const [session, setSession] = (0, react.useState)(task?.sessionId ?? "");
			const [category, setCategory] = (0, react.useState)(event?.kind === "deadline" ? "deadline" : "event");
			const title = editor.kind === "task" ? task ? "编辑任务" : "新建任务" : editor.kind === "event" ? event ? "编辑日程" : "新建日程" : "记录审阅";
			const submit = (form) => {
				form.preventDefault();
				const values = new FormData(form.currentTarget);
				const value = (name) => String(values.get(name) ?? "").trim();
				const base = {
					id: editor.id,
					title: value("title")
				};
				if (!base.title) return;
				if (editor.kind === "task") onSave({
					action: "save-task",
					...base,
					dueDate: date,
					sessionId: session
				});
				if (editor.kind === "event") onSave({
					action: "save-event",
					...base,
					date,
					time: value("time"),
					basis: value("basis"),
					kind: category
				});
				if (editor.kind === "review") onSave({
					action: "record-review",
					...base
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: "dsh-wp-board-form dsh-wp-work-edit",
				"aria-label": title,
				onSubmit: submit,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: title }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [editor.kind === "review" ? "审阅内容" : "名称", /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						name: "title",
						defaultValue: event?.title ?? task?.title,
						autoFocus: true,
						required: true,
						maxLength: editor.kind === "review" ? 500 : 200,
						disabled: busy
					})] }),
					editor.kind !== "review" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-board-fields",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkbenchDateField, {
							value: date,
							label: editor.kind === "task" ? "到期日" : "日期",
							required: editor.kind === "event",
							disabled: busy,
							change: setDate
						}), editor.kind === "event" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: ["时间", /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "time",
							name: "time",
							defaultValue: event?.time,
							disabled: busy
						})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-board-field",
							children: ["关联会话", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
								className: "dsh-wp-board-select",
								listClassName: "dsh-wp-board-options",
								"aria-label": "关联会话",
								value: session,
								disabled: busy,
								onChange: (event) => setSession(event.target.value),
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "",
									children: "暂不关联"
								}), members.map((id) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: id,
									children: sessionName(id)
								}, id))]
							})]
						})]
					}),
					editor.kind === "event" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-board-fields",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-board-field",
							children: ["类别", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
								className: "dsh-wp-board-select",
								listClassName: "dsh-wp-board-options",
								"aria-label": "类别",
								value: category,
								disabled: busy,
								onChange: (event) => setCategory(event.target.value),
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "event",
									children: "日程"
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "deadline",
									children: "期限"
								})]
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: ["日期依据", /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							name: "basis",
							maxLength: 2e3,
							defaultValue: event?.basis,
							disabled: busy
						})] })]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-board-actions dsh-wp-board-form-actions",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "button",
							variant: "ghost",
							onClick: onClose,
							disabled: busy,
							children: "关闭"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "submit",
							variant: "primary",
							disabled: busy,
							children: "保存"
						})]
					})
				]
			});
		}
		const syncMethods = {
			calendar: "Apple 日历（含 macOS 已登录的 iCloud）",
			dida: "滴答清单任务"
		};
		function WorkbenchSync({ item, api, scope, busy, change, close, results }) {
			const [method, setMethod] = (0, react.useState)();
			const [targets, setTargets] = (0, react.useState)();
			const [destination, setDestination] = (0, react.useState)("");
			const [error, setError] = (0, react.useState)("");
			const [syncedLabel, setSyncedLabel] = (0, react.useState)();
			const [exportedIcs, setExportedIcs] = (0, react.useState)(false);
			const exportIcs = () => {
				if (!item.date) return;
				const text = formatIcsCalendar([{
					id: identity,
					title: item.title,
					date: item.date
				}]);
				const blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
				const url = URL.createObjectURL(blob);
				const link = document.createElement("a");
				link.href = url;
				link.download = `${item.title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 60) || "event"}.ics`;
				document.body.appendChild(link);
				link.click();
				link.remove();
				setTimeout(() => URL.revokeObjectURL(url), 1e3);
				setExportedIcs(true);
			};
			const identity = item.item === "task" ? projectTaskSyncKey(item) : item.id;
			const last = results?.filter((result) => result.item === identity && (!method || method === result.method)).sort((left, right) => right.at.localeCompare(left.at))[0];
			const lastTarget = targets?.find((target) => target.id === last?.target)?.label ?? last?.targetLabel;
			const { workspaceId, projectId } = scope;
			(0, react.useEffect)(() => {
				if (!method) return;
				let active = true;
				api.calendarTargets(method === "dida" ? {
					workspaceId,
					projectId
				} : void 0).then((value) => {
					if (active) setTargets(value.targets);
				}, (reason) => {
					if (active) setError(reason instanceof Error ? reason.message : "暂时无法读取目标");
				});
				return () => {
					active = false;
				};
			}, [
				api,
				method,
				workspaceId,
				projectId
			]);
			const selectMethod = (next) => {
				if (next === method) return;
				setMethod(next);
				setError("");
				setTargets(void 0);
				setDestination("");
				setSyncedLabel(void 0);
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: "dsh-wp-board-form dsh-wp-work-edit",
				"aria-label": "同步项目事项",
				onSubmit: async (event) => {
					event.preventDefault();
					if (!destination || !method) return;
					const input = {
						id: item.id,
						item: item.item,
						teamRoot: item.teamRoot,
						title: item.title
					};
					const completed = await change(method === "calendar" ? {
						action: "sync-calendar",
						...input,
						calendarId: destination
					} : {
						action: "sync-dida",
						...input,
						listId: destination
					});
					setSyncedLabel(completed ? targets?.find((target) => target.id === destination)?.label : void 0);
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h4", { children: ["同步 ", item.title] }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-board-actions",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								type: "button",
								variant: method === "calendar" ? "primary" : "outline",
								"aria-pressed": method === "calendar",
								disabled: busy || !item.date,
								onClick: () => selectMethod("calendar"),
								children: syncMethods.calendar
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								type: "button",
								variant: method === "dida" ? "primary" : "outline",
								"aria-pressed": method === "dida",
								disabled: busy,
								onClick: () => selectMethod("dida"),
								children: syncMethods.dida
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								type: "button",
								variant: "outline",
								disabled: busy || !item.date,
								onClick: exportIcs,
								children: "导出 .ics 日历文件"
							})
						]
					}),
					!item.date && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dsh-wp-board-meta",
						children: "事项有日期时可同步到外部日历或导出 .ics。"
					}),
					exportedIcs && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						role: "status",
						children: "已导出 .ics 日历文件，双击即可导入系统日历。"
					}),
					method && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-board-field",
						children: [method === "calendar" ? "目标日历" : "目标清单", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
							className: "dsh-wp-board-select",
							listClassName: "dsh-wp-board-options",
							"aria-label": method === "calendar" ? "目标日历" : "目标清单",
							value: destination,
							disabled: busy || !targets?.length,
							onChange: (event) => setDestination(event.target.value),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: "",
								children: error ? "目标不可用" : targets?.length === 0 ? "没有可写目标" : targets ? "请选择目标" : "正在读取目标…"
							}), targets?.map((target) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: target.id,
								children: target.label
							}, target.id))]
						})]
					}),
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "dsh-wp-board-notice",
						children: error
					}),
					syncedLabel && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						role: "status",
						children: ["已同步到 ", syncedLabel]
					}),
					last && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "dsh-wp-board-meta",
						children: [
							"上次同步 · ",
							syncMethods[last.method],
							lastTarget ? ` · ${lastTarget}` : "",
							" · ",
							activityTime(last.at),
							" · ",
							last.message
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-board-actions dsh-wp-board-form-actions",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "button",
							variant: "ghost",
							onClick: close,
							disabled: busy,
							children: "关闭"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "submit",
							variant: "primary",
							disabled: busy || !destination,
							children: "同步"
						})]
					})
				]
			});
		}
		//#endregion
		//#region src/client/project-board.tsx
		const panel = "dsh-workplace-pro/project-board";
		const projectFolderStorageKey = (workspaceId) => `${panel}:${workspaceId}:folder`;
		const states = [
			{
				id: "todo",
				label: "待开始"
			},
			{
				id: "active",
				label: "进行中"
			},
			{
				id: "review",
				label: "待验收"
			},
			{
				id: "done",
				label: "已完成"
			}
		];
		const emptyStore = {
			subscribe: () => () => {},
			getSnapshot: () => void 0
		};
		function errorMessage(error) {
			return error instanceof Error ? error.message : String(error);
		}
		function taskKey(task) {
			return JSON.stringify([task.teamRoot, task.id]);
		}
		function getSavedWorkspace() {
			try {
				return localStorage.getItem(panel) ?? "";
			} catch {
				return "";
			}
		}
		function folderLabel(folder) {
			return folder === "." ? "根目录" : folder;
		}
		function savedProjectPage(id) {
			try {
				const saved = localStorage.getItem(`${panel}:${id}:page`);
				if (saved === "sessions-files") return "sessions";
				if (saved === "calendar" || saved === "tasks") return "schedule-tasks";
				if (saved === "workpaper") return saved;
				return projectPages.find((row) => row[0] === saved)?.[0] ?? "command";
			} catch {
				return "command";
			}
		}
		function canUpdateTask(task) {
			return !task.hearingId && task.source === "manual" && !task.implicit && /^[a-zA-Z0-9_-]{8,95}$/.test(task.id);
		}
		function countTasks(tasks) {
			const counts = {
				todo: 0,
				active: 0,
				waiting: 0,
				review: 0,
				done: 0,
				blocked: 0,
				interrupted: 0,
				cancelled: 0
			};
			for (const task of tasks) if (!task.implicit) counts[task.state]++;
			return counts;
		}
		function projectForPath(folders, path) {
			let closest;
			for (const folder of folders) {
				if (samePath(folder.path, path)) return folder;
				if (!folder.missing && isPathInside(folder.path, path) && (!closest || folder.path.length > closest.path.length)) closest = folder;
			}
			return closest;
		}
		/** 会话与项目的绑定关系：只认项目成员表，不按会话工作目录猜测。 */
		function boundProjectFor(snapshot, sessionId) {
			if (!snapshot || !sessionId) return void 0;
			return snapshot.folders.find((project) => project.members.includes(sessionId));
		}
		function ProjectGridIcon() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: "14",
				height: "14",
				viewBox: "0 0 16 16",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.4",
				"aria-hidden": "true",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
						x: "2.5",
						y: "2.5",
						width: "4.5",
						height: "4.5",
						rx: "1"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
						x: "9",
						y: "2.5",
						width: "4.5",
						height: "4.5",
						rx: "1"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
						x: "2.5",
						y: "9",
						width: "4.5",
						height: "4.5",
						rx: "1"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
						x: "9",
						y: "9",
						width: "4.5",
						height: "4.5",
						rx: "1"
					})
				]
			});
		}
		function ChevronDownIcon() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: "12",
				height: "12",
				viewBox: "0 0 16 16",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.6",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M4 6l4 4 4-4",
					strokeLinecap: "round",
					strokeLinejoin: "round"
				})
			});
		}
		function ProjectPageTabs({ page, busy, onChange, linked }) {
			const navRef = (0, react.useRef)(null);
			const [indicator, setIndicator] = (0, react.useState)(void 0);
			(0, react.useLayoutEffect)(() => {
				const nav = navRef.current;
				if (!nav) return;
				const measure = (animated) => {
					const active = nav.querySelector("button[aria-current=\"page\"]");
					if (!active || active.offsetWidth === 0) {
						setIndicator(void 0);
						return;
					}
					setIndicator((prev) => {
						const left = active.offsetLeft;
						const width = active.offsetWidth;
						if (prev && prev.left === left && prev.width === width) return prev;
						return {
							left,
							width,
							animated: animated && Boolean(prev)
						};
					});
				};
				measure(true);
				nav.querySelector("button[aria-current=\"page\"]")?.scrollIntoView?.({
					block: "nearest",
					inline: "nearest"
				});
				if (typeof ResizeObserver === "undefined") return;
				const observer = new ResizeObserver(() => measure(false));
				observer.observe(nav);
				return () => observer.disconnect();
			}, [page, linked]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("nav", {
				ref: navRef,
				"aria-label": "项目页面",
				className: "dsh-wp-work-tabs",
				"data-indicator": indicator ? "ready" : void 0,
				children: [(linked ? [
					projectPages[0],
					["workpaper", "底稿"],
					...projectPages.slice(1)
				] : projectPages).map(([id, label]) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					"aria-current": id === page ? "page" : void 0,
					disabled: busy,
					onClick: () => onChange(id),
					children: label
				}, id)), indicator && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					"aria-hidden": "true",
					className: "dsh-wp-work-tab-indicator",
					"data-animated": indicator.animated ? "true" : void 0,
					style: {
						transform: `translateX(${indicator.left}px)`,
						width: `${indicator.width}px`
					}
				})]
			});
		}
		function ProjectBoard({ services, navigation, sessionId, variant }) {
			const { workspaces } = services;
			const Library = useCaseView(services.cases);
			const registry = (0, react.useSyncExternalStore)((0, react.useCallback)((fn) => workspaces.subscribe(fn), [workspaces]), (0, react.useCallback)(() => workspaces.getSnapshot(), [workspaces]));
			const sessionStore = services.sessions ?? emptyStore;
			const sessions = (0, react.useSyncExternalStore)((0, react.useCallback)((fn) => sessionStore.subscribe(fn), [sessionStore]), (0, react.useCallback)(() => sessionStore.getSnapshot(), [sessionStore]))?.byId;
			const request = (0, react.useSyncExternalStore)(navigation.subscribe, navigation.getSnapshot);
			const [selection, setSelection] = (0, react.useState)();
			const [savedWorkspace] = (0, react.useState)(getSavedWorkspace);
			const [menuOpen, setMenuOpen] = (0, react.useState)(false);
			const moreButton = (0, react.useRef)(null);
			const activeFromStore = Object.entries(sessions ?? {}).find(([, item]) => (item?.retainedBy?.mainView ?? 0) > 0)?.[0];
			const active = sessionId ?? activeFromStore;
			const prevActiveRef = (0, react.useRef)(active);
			(0, react.useEffect)(() => {
				if (active === prevActiveRef.current) return;
				prevActiveRef.current = active;
				if (active) setSelection(void 0);
			}, [active]);
			const selectedWorkspace = registry.items.find((row) => row.workspaceId === (request?.workspaceId ?? selection?.workspaceId));
			const workspace = selectedWorkspace ?? (request ? void 0 : registry.items.find((row) => active && row.sessionIds?.includes(active)) ?? registry.items.find((row) => row.workspaceId === savedWorkspace) ?? registry.items[0]);
			const currentWorkspaceId = workspace?.workspaceId;
			const target = request ?? selection?.target;
			const projectTarget = target?.workspaceId === currentWorkspaceId ? target : void 0;
			(0, react.useEffect)(() => {
				if (!request || !selectedWorkspace) return;
				setSelection({
					workspaceId: request.workspaceId,
					target: request
				});
				setMenuOpen(false);
				navigation.consume(request);
			}, [
				navigation,
				request,
				selectedWorkspace
			]);
			(0, react.useEffect)(() => {
				if (currentWorkspaceId) try {
					localStorage.setItem(panel, currentWorkspaceId);
				} catch {}
			}, [currentWorkspaceId]);
			const titlebar = variant === "panel" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
				className: "dsh-wp-board-titlebar",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h1", { children: "工作区总览" })
			});
			if (!workspace) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dsh-wp-board",
				"aria-label": "工作区总览",
				"data-variant": variant,
				children: [titlebar, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-board-empty",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconWorkspaceTreeOutlineRegular, { size: 24 }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: "暂无工作区" }),
						Library && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Library, {})
					]
				})]
			});
			const workspaceSelect = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Select, {
				className: "dsh-wp-board-select dsh-wp-board-crumb-ws",
				listClassName: "dsh-wp-board-options",
				style: {
					height: 32,
					borderRadius: 7,
					paddingLeft: 8,
					paddingRight: 6
				},
				"aria-label": "切换工作区",
				title: workspace.title,
				value: workspace.workspaceId,
				onChange: (event) => {
					if (event.target.value !== workspace.workspaceId) {
						services.cancelPreview?.();
						setSelection({ workspaceId: event.target.value });
					}
				},
				children: registry.items.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
					value: row.workspaceId,
					title: row.title,
					children: row.title
				}, row.workspaceId))
			});
			const workspaceMore = services.manageWorkspace && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Menu, {
				open: menuOpen,
				onClose: () => setMenuOpen(false),
				align: "end",
				portal: true,
				anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
					ref: moreButton,
					type: "button",
					size: "sm",
					variant: "ghost",
					className: "dsh-wp-board-more",
					"aria-label": "工作区更多操作",
					title: "工作区更多操作",
					"aria-haspopup": "menu",
					"aria-expanded": menuOpen,
					onClick: () => setMenuOpen((open) => !open),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconEllipsisOutlineRegular, {})
				}),
				items: [{
					id: "manage",
					label: "管理工作区",
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconSettingsOutlineRegular, { size: 16 })
				}],
				onSelect: () => {
					setMenuOpen(false);
					services.manageWorkspace?.(workspace, moreButton.current ?? void 0);
				}
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dsh-wp-board",
				"aria-label": "工作区总览",
				"data-variant": variant,
				children: [titlebar, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkspaceBoard, {
					workspace,
					sessions,
					services,
					targetPath: projectTarget?.path,
					activeSessionId: active,
					variant,
					workspaceSelect,
					workspaceMore
				}, `${workspace.workspaceId}:${projectTarget?.sequence ?? 0}`)]
			});
		}
		function WorkspaceBoard({ workspace, sessions, services, targetPath, activeSessionId, variant, workspaceSelect, workspaceMore }) {
			const { api, openSession, openChild } = services;
			const { workspaceId } = workspace;
			const [data, setData] = (0, react.useState)();
			const folderStorageKey = projectFolderStorageKey(workspaceId);
			const [folder, setFolder] = (0, react.useState)(() => {
				if (targetPath !== void 0) return void 0;
				try {
					return localStorage.getItem(folderStorageKey) ?? "";
				} catch {
					return "";
				}
			});
			const [mode, setMode] = (0, react.useState)();
			const [member, setMember] = (0, react.useState)("");
			const [strict, setStrict] = (0, react.useState)(false);
			const [roleKeys, setRoleKeys] = (0, react.useState)([]);
			const [busy, setBusy] = (0, react.useState)(false);
			const [readError, setReadError] = (0, react.useState)();
			const [actionError, setActionError] = (0, react.useState)();
			const [statusMessage, setStatusMessage] = (0, react.useState)();
			const [editor, setEditor] = (0, react.useState)();
			const [syncing, setSyncing] = (0, react.useState)();
			const [candidate, setCandidate] = (0, react.useState)("");
			/** 交接弹窗的源会话；`undefined` 即关闭。 */
			const [handoffSource, setHandoffSource] = (0, react.useState)();
			const [registerOpen, setRegisterOpen] = (0, react.useState)(false);
			const registerForm = (0, react.useRef)(null);
			const [taskFilter, setTaskFilter] = (0, react.useState)("all");
			const [taskScope, setTaskScope] = (0, react.useState)("tasks");
			const [calendarDate, setCalendarDate] = (0, react.useState)(today);
			const preview = (0, react.useRef)(void 0);
			const [pageState, setPage] = (0, react.useState)();
			const [loaded, setLoaded] = (0, react.useState)();
			const [reload, setReload] = (0, react.useState)(0);
			const mounted = (0, react.useRef)(true);
			const mutation = (0, react.useRef)(false);
			const form = (0, react.useRef)(null);
			const formTrigger = (0, react.useRef)(null);
			const projectList = (0, react.useRef)(null);
			const [leadMenuOpen, setLeadMenuOpen] = (0, react.useState)(false);
			const leadMenuAnchor = (0, react.useRef)(null);
			const [projectMenuOpen, setProjectMenuOpen] = (0, react.useState)(false);
			const [drawerOpen, setDrawerOpen] = (0, react.useState)(false);
			const projectMenuRef = (0, react.useRef)(null);
			const followedSessionRef = (0, react.useRef)(void 0);
			const bindAttemptRef = (0, react.useRef)(void 0);
			const statusesStore = services.status ?? emptyStore;
			const statuses = (0, react.useSyncExternalStore)((0, react.useCallback)((fn) => statusesStore.subscribe(fn), [statusesStore]), (0, react.useCallback)(() => statusesStore.getSnapshot(), [statusesStore]));
			const locatingTarget = folder === void 0 && targetPath !== void 0 && !samePath(workspace.path, targetPath);
			const requestedProject = locatingTarget && data ? projectForPath(data.folders, targetPath) : void 0;
			const requestedFolder = requestedProject?.folder;
			const activeSessionInWorkspace = activeSessionId !== void 0 && (workspace.sessionIds ?? []).includes(activeSessionId);
			const activeSessionCwd = activeSessionId ? sessions?.[activeSessionId]?.cwd : void 0;
			const boundProject = targetPath === void 0 && activeSessionInWorkspace ? boundProjectFor(data, activeSessionId) : void 0;
			const requiresSessionBinding = variant === "embedded" && targetPath === void 0 && activeSessionInWorkspace && data?.settings?.mode === "multiple" && boundProject === void 0;
			const soleProject = data?.settings?.mode === "multiple" && data.folders.length === 1 ? data.folders[0] : void 0;
			const autoBindProject = requiresSessionBinding && soleProject && activeSessionCwd !== void 0 && (samePath(soleProject.path, activeSessionCwd) || isPathInside(soleProject.path, activeSessionCwd)) ? soleProject : void 0;
			const autoProject = targetPath === void 0 && activeSessionInWorkspace && followedSessionRef.current !== activeSessionId ? boundProjectFor(data, activeSessionId) : void 0;
			const current = requestedProject ?? autoProject ?? (requiresSessionBinding ? void 0 : data?.folders.find((item) => item.folder === folder)) ?? (requiresSessionBinding || data?.settings?.mode === "multiple" ? void 0 : data?.folders[0]);
			const currentFolder = current?.folder ?? folder ?? "";
			const projectId = current?.projectId;
			const CaseView = useCaseView(services.cases);
			const [associationHost, setAssociationHost] = (0, react.useState)(null);
			const [caseHeader, setCaseHeader] = (0, react.useState)();
			const [caseDash, setCaseDash] = (0, react.useState)();
			const [caseMenuOpen, setCaseMenuOpen] = (0, react.useState)(false);
			const caseMenuAnchor = (0, react.useRef)(null);
			const [unlink, setUnlink] = (0, react.useState)();
			const [hearing, setHearing] = (0, react.useState)();
			const [savingHearing, setSavingHearing] = (0, react.useState)(false);
			const scopeKey = JSON.stringify([
				workspaceId,
				projectId,
				activeSessionId,
				variant
			]);
			const linked = !!CaseView && !current?.missing && caseHeader?.key === scopeKey;
			const activeDash = linked && caseDash?.key === scopeKey && caseDash.data.binding === caseHeader?.binding ? caseDash.data : void 0;
			const activeTaskScope = activeDash ? taskScope : "tasks";
			const handleCaseDashboard = (0, react.useCallback)((data) => {
				setCaseDash((previous) => {
					if (!data) return previous?.key === scopeKey ? void 0 : previous;
					return {
						key: scopeKey,
						data
					};
				});
			}, [scopeKey]);
			const savedPage = projectId && pageState?.id === projectId ? pageState.page : projectId && targetPath === void 0 && data?.settings?.mode !== "single" ? savedProjectPage(projectId) : "command";
			const page = savedPage === "workpaper" && !linked ? "command" : savedPage;
			const detail = projectId === loaded?.id ? loaded?.value : void 0;
			const detailError = projectId === loaded?.id ? loaded?.error : void 0;
			const changePage = (next) => {
				if (projectId === void 0) return;
				preview.current?.abort();
				setSyncing(void 0);
				setEditor(void 0);
				setMode(void 0);
				setActionError(void 0);
				setStatusMessage(void 0);
				if (next !== page) setTaskFilter("all");
				setPage({
					id: projectId,
					page: next
				});
				try {
					localStorage.setItem(`${panel}:${projectId}:page`, next);
				} catch {}
			};
			const unavailable = (0, react.useMemo)(() => new Set(data?.folders.flatMap((project) => project.members)), [data]);
			const sessionName = (id) => sessions?.[id]?.displayTitle?.trim() || id;
			const syncTitle = (task) => task.title?.trim() || (task.sessionId ? sessions?.[task.sessionId]?.displayTitle?.trim() ?? "" : "");
			const closeRegister = () => {
				setRegisterOpen(false);
				setCandidate("");
				setActionError(void 0);
			};
			const selectFolder = (name) => {
				preview.current?.abort();
				setSyncing(void 0);
				setFolder(name);
				setTaskFilter("all");
				setTaskScope("tasks");
				setCalendarDate(today());
				setMode(void 0);
				setEditor(void 0);
				setStatusMessage(void 0);
				setActionError(void 0);
				setProjectMenuOpen(false);
				setRegisterOpen(false);
				try {
					localStorage.setItem(folderStorageKey, name);
				} catch {}
			};
			const openForm = (nextMode, trigger) => {
				formTrigger.current = trigger ?? null;
				setEditor(void 0);
				setMode(nextMode);
				setActionError(void 0);
			};
			/** 将当前会话绑定到指定项目（仅会话内「工作区」视图会调用）。 */
			const bindSessionTo = async (project) => {
				if (mutation.current || activeSessionId === void 0 || !activeSessionInWorkspace) return;
				mutation.current = true;
				setBusy(true);
				setActionError(void 0);
				try {
					await api.change(workspaceId, project.path, {
						action: "bind",
						sessionId: activeSessionId
					});
					if (!mounted.current) return;
					followedSessionRef.current = activeSessionId;
					setFolder(project.folder);
					setTaskFilter("all");
					setMode(void 0);
					setEditor(void 0);
					setProjectMenuOpen(false);
					setRegisterOpen(false);
					try {
						localStorage.setItem(folderStorageKey, project.folder);
					} catch {}
					setReload((value) => value + 1);
				} catch (reason) {
					if (mounted.current) setActionError(errorMessage(reason));
				} finally {
					mutation.current = false;
					if (mounted.current) setBusy(false);
				}
			};
			(0, react.useEffect)(() => {
				mounted.current = true;
				return () => {
					mounted.current = false;
				};
			}, []);
			(0, react.useEffect)(() => {
				if (!projectMenuOpen) return;
				const onPointerDown = (event) => {
					const target = event.target;
					if (target && projectMenuRef.current?.contains(target)) return;
					setProjectMenuOpen(false);
				};
				const onKeyDown = (event) => {
					if (event.key === "Escape") setProjectMenuOpen(false);
				};
				document.addEventListener("pointerdown", onPointerDown, true);
				document.addEventListener("keydown", onKeyDown);
				return () => {
					document.removeEventListener("pointerdown", onPointerDown, true);
					document.removeEventListener("keydown", onKeyDown);
				};
			}, [projectMenuOpen]);
			(0, react.useEffect)(() => {
				if (!registerOpen) return;
				const onKeyDown = (event) => {
					if (event.key === "Escape" && !busy) {
						setRegisterOpen(false);
						setCandidate("");
						setActionError(void 0);
					}
				};
				document.addEventListener("keydown", onKeyDown);
				return () => document.removeEventListener("keydown", onKeyDown);
			}, [registerOpen, busy]);
			(0, react.useEffect)(() => {
				if (requestedFolder === void 0) return;
				setFolder(requestedFolder);
				try {
					localStorage.setItem(folderStorageKey, requestedFolder);
				} catch {}
				projectList.current?.querySelector("[aria-pressed=\"true\"]")?.scrollIntoView?.({
					block: "nearest",
					inline: "nearest"
				});
			}, [folderStorageKey, requestedFolder]);
			(0, react.useEffect)(() => {
				if (targetPath !== void 0 || !data || !activeSessionId || !activeSessionInWorkspace || followedSessionRef.current === activeSessionId) return;
				const bound = boundProjectFor(data, activeSessionId);
				if (!bound) return;
				followedSessionRef.current = activeSessionId;
				setFolder(bound.folder);
				setTaskFilter("all");
				setMode(void 0);
				setEditor(void 0);
				setProjectMenuOpen(false);
				setRegisterOpen(false);
				try {
					localStorage.setItem(folderStorageKey, bound.folder);
				} catch {}
			}, [
				data,
				activeSessionId,
				activeSessionInWorkspace,
				targetPath,
				folderStorageKey
			]);
			(0, react.useEffect)(() => {
				if (!autoBindProject || !activeSessionId) return;
				const attempt = `${workspaceId}:${activeSessionId}:${autoBindProject.folder}`;
				if (bindAttemptRef.current === attempt) return;
				bindAttemptRef.current = attempt;
				bindSessionTo(autoBindProject);
			}, [
				activeSessionId,
				autoBindProject?.folder,
				autoBindProject?.path,
				workspaceId
			]);
			(0, react.useEffect)(() => {
				let active = true;
				let timer;
				const read = async () => {
					try {
						const snapshot = await api.read(workspaceId, currentFolder, false);
						if (active && !mutation.current) {
							setData(snapshot);
							setReadError(void 0);
						}
					} catch (error) {
						if (active) {
							setReadError(errorMessage(error));
							setData(void 0);
						}
					} finally {
						if (active) timer = setTimeout(read, 3e3);
					}
				};
				read();
				return () => {
					active = false;
					clearTimeout(timer);
				};
			}, [
				api,
				workspaceId,
				currentFolder,
				reload
			]);
			(0, react.useEffect)(() => {
				if (mode) form.current?.querySelector("[required], [aria-haspopup=\"listbox\"]")?.focus();
			}, [mode]);
			(0, react.useEffect)(() => {
				if (registerOpen) registerForm.current?.querySelector("[aria-haspopup=\"listbox\"]")?.focus();
			}, [registerOpen]);
			(0, react.useEffect)(() => {
				if (!projectId || current?.missing || page === "files") return;
				let active = true;
				api.detail(workspaceId, projectId).then((value) => {
					if (active) setLoaded({
						id: projectId,
						value
					});
				}, (error) => {
					if (active) setLoaded({
						id: projectId,
						error: errorMessage(error)
					});
				});
				return () => {
					active = false;
				};
			}, [
				api,
				workspaceId,
				projectId,
				page,
				reload,
				current?.missing
			]);
			const change = async (action) => {
				if (mutation.current || !current) return false;
				mutation.current = true;
				setBusy(true);
				setActionError(void 0);
				setStatusMessage(void 0);
				try {
					let result = {};
					if (action.action === "unlink") {
						if (!services.unlinkSession) return false;
						await services.unlinkSession(workspaceId, current.path, action.sessionId);
					} else result = await api.change(workspaceId, current.path, action);
					if (!mounted.current) return false;
					const orchestration = result.orchestration;
					if (orchestration) setData((snapshot) => snapshot && {
						...snapshot,
						folders: snapshot.folders.map((folder) => folder.path === current.path ? {
							...folder,
							...orchestration
						} : folder)
					});
					setMode(void 0);
					setEditor(void 0);
					if (result.folder !== void 0) selectFolder(result.folder);
					if (action.action === "sync-calendar") setStatusMessage("已同步到目标日历");
					if (action.action === "sync-dida") setStatusMessage("已同步到滴答清单");
					if (result.sessionId) openSession(result.sessionId);
					return true;
				} catch (error) {
					if (mounted.current) setActionError(errorMessage(error));
					return false;
				} finally {
					mutation.current = false;
					if (mounted.current) {
						setBusy(false);
						setReload((value) => value + 1);
					}
				}
			};
			const setup = async (path, action) => {
				if (mutation.current) return;
				mutation.current = true;
				setBusy(true);
				setActionError(void 0);
				try {
					const result = await api.change(workspaceId, path, action);
					if (result.folder !== void 0) selectFolder(result.folder);
					if (action.action === "configure") setPage(void 0);
					setCandidate("");
					setRegisterOpen(false);
					setReload((value) => value + 1);
				} catch (reason) {
					setActionError(errorMessage(reason));
				} finally {
					mutation.current = false;
					setBusy(false);
				}
			};
			const settings = data?.settings;
			const choosingMode = settings?.mode === null;
			const canRegister = settings?.mode === "multiple";
			const registerButton = canRegister && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "dsh-wp-board-crumb-icon",
				"aria-label": "登记项目",
				title: "登记项目",
				"aria-expanded": registerOpen,
				disabled: busy,
				onClick: () => {
					setRegisterOpen((open) => {
						const next = !open;
						if (next) {
							setProjectMenuOpen(false);
							setDrawerOpen(false);
						}
						return next;
					});
					setCandidate("");
					setActionError(void 0);
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconPlusOutlineRegular, { size: 16 })
			});
			const registerControl = canRegister && registerOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("form", {
				ref: registerForm,
				className: "dsh-wp-board-form",
				"aria-label": "登记项目",
				onSubmit: (event) => {
					event.preventDefault();
					if (candidate) setup(candidate, { action: "register-project" });
				},
				children: settings.candidates.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-board-field",
					children: ["一级子文件夹", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
						className: "dsh-wp-board-select",
						listClassName: "dsh-wp-board-options",
						"aria-label": "选择项目文件夹",
						value: candidate,
						disabled: busy,
						onChange: (event) => setCandidate(event.target.value),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
							value: "",
							children: "选择项目文件夹"
						}), settings.candidates.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
							value: option.path,
							children: option.folder
						}, option.folder))]
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-board-actions dsh-wp-board-form-actions",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
						type: "button",
						size: "sm",
						variant: "ghost",
						disabled: busy,
						onClick: closeRegister,
						children: "取消"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
						type: "submit",
						size: "sm",
						variant: "primary",
						disabled: busy || !candidate,
						children: "设为项目"
					})]
				})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-board-register-empty",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dsh-wp-board-meta",
						children: "暂无可登记的一级子文件夹。"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
						type: "button",
						size: "sm",
						variant: "ghost",
						disabled: busy,
						onClick: closeRegister,
						children: "关闭"
					})]
				})
			});
			const renderSimpleHeader = () => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
				className: "dsh-wp-split-header dsh-wp-board-header",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-board-breadcrumb",
					children: workspaceSelect
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-board-header-actions",
					children: workspaceMore
				})]
			}), CaseView && !readError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-board-inner",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CaseView, { workspaceId })
			})] });
			if (data && requiresSessionBinding) {
				const sole = data.folders.length === 1 ? data.folders[0] : void 0;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [renderSimpleHeader(), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-board-inner dsh-wp-board-project-body",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-board-projects-heading dsh-wp-board-index-heading",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: "当前会话尚未绑定项目" }), registerButton]
						}),
						registerControl,
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
							className: "dsh-wp-board-bind-prompt",
							"aria-label": "绑定项目",
							"aria-live": "polite",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: busy && sole ? `正在将当前会话绑定到「${folderLabel(sole.folder)}」…` : autoBindProject ? `当前会话位于项目「${folderLabel(autoBindProject.folder)}」的目录内，正在确认绑定。` : data.folders.length > 1 ? "该工作区有多个项目，请选择一个项目，将当前会话绑定到该项目。" : "当前会话尚未绑定项目，请选择要绑定的项目。" }),
								data.folders.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
									className: "dsh-wp-board-project-list dsh-wp-board-project-index",
									"aria-label": "绑定项目",
									children: data.folders.map((project) => {
										const name = folderLabel(project.folder);
										return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busy,
											"aria-label": `将当前会话绑定到 ${name}`,
											onClick: () => {
												bindSessionTo(project);
											},
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectFolderIcon, {}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-board-project-name",
													title: project.folder === "." ? project.path : project.folder,
													children: name
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-board-meta",
													children: "绑定"
												}),
												project.missing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-board-meta",
													children: "目录待关联"
												})
											]
										}) }, project.projectId ?? project.folder);
									})
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "dsh-wp-board-meta",
									children: "工作区里暂时没有项目，请先登记项目文件夹。"
								}),
								actionError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									role: "alert",
									children: actionError
								})
							]
						})
					]
				})] });
			}
			if (choosingMode) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [renderSimpleHeader(), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-board-inner dsh-wp-board-project-body",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: "选择工作区项目模式" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectModeButtons, {
						value: null,
						busy,
						select: (mode) => void setup(workspace.path, {
							action: "configure",
							mode
						})
					}),
					actionError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						children: actionError
					})
				]
			})] });
			if (data && settings?.mode === "multiple" && !current) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [renderSimpleHeader(), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-board-inner dsh-wp-board-project-body",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-board-projects-heading dsh-wp-board-index-heading",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: "项目" }), registerButton]
					}),
					registerControl,
					data.folders.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
						className: "dsh-wp-board-project-list dsh-wp-board-project-index",
						"aria-label": "项目文件夹",
						children: data.folders.map((project) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: busy,
							onClick: () => selectFolder(project.folder),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectFolderIcon, {}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-board-project-name",
									title: project.folder,
									children: project.folder
								}),
								project.missing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-board-meta",
									children: "目录待关联"
								})
							]
						}) }, project.projectId ?? project.folder))
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dsh-wp-board-meta",
						children: "工作区里暂无项目文件夹"
					}),
					actionError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						children: actionError
					})
				]
			})] });
			if (!data || !current) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [renderSimpleHeader(), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-board-empty",
				role: readError ? "alert" : "status",
				children: [data && !readError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconWorkspaceTreeOutlineRegular, { size: 24 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: readError || (data ? "工作区里暂无项目文件夹" : "正在读取项目…") })]
			})] });
			const choices = mode === "lead" ? current.members : (workspace.sessionIds ?? []).filter((id) => !unavailable.has(id));
			const liveList = linked && hearing?.key === scopeKey && hearing.list.binding === caseHeader.binding ? hearing.list : void 0;
			const hearingRows = (liveList?.items ?? []).map((item) => ({
				id: "casebench:" + liveList.binding + ":" + item.id,
				hearingId: item.id,
				title: item.title,
				state: item.done ? "done" : "todo",
				source: "manual",
				dueDate: typeof item.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.due) ? item.due : void 0
			}));
			const tasks = [...current.tasks.filter((task) => !task.implicit), ...hearingRows];
			const toggleHearing = async (task, done) => {
				if (!liveList || !task.hearingId || savingHearing) return;
				setSavingHearing(true);
				setActionError(void 0);
				try {
					await liveList.update(task.hearingId, done);
				} catch (error) {
					setActionError(errorMessage(error));
				} finally {
					setSavingHearing(false);
				}
			};
			const counts = countTasks(tasks);
			const visibleTasks = taskFilter === "all" ? tasks : tasks.filter((task) => task.state === taskFilter);
			const taskSyncResults = /* @__PURE__ */ new Map();
			for (const result of detail?.syncResults ?? []) {
				const summary = taskSyncResults.get(result.item) ?? {
					targets: /* @__PURE__ */ new Set(),
					latestError: result.ok ? void 0 : result.message
				};
				if (result.ok) summary.targets.add(result.method === "calendar" ? "Apple 日历" : "滴答清单");
				taskSyncResults.set(result.item, summary);
			}
			const sessionRuntimes = new Map(tasks.flatMap((task) => task.sessionId && task.runtimeProvider ? [[task.sessionId, task.runtimeProvider]] : []));
			const lead = current.lead;
			const leadRuntime = lead ? statuses?.get(lead) : void 0;
			const leadStatus = leadRuntime?.pendingInteraction !== void 0 ? "待处理" : leadRuntime?.running || lead && sessions?.[lead]?.running ? "运行中" : void 0;
			const configureLead = (id, trigger) => {
				setMember(id ?? "");
				setStrict(current.strictRoles);
				setRoleKeys(current.roleKeys?.filter((key) => data.roles.some((role) => role.key === key)) ?? data.roles.map((role) => role.key));
				openForm("lead", trigger);
			};
			const leadMeta = [current.teamEnabled && "官方 Team 已启用", current.strictRoles && "限工作区角色"].filter(Boolean).join(" · ");
			const notice = actionError || readError || current.teamError;
			const editTask = (task) => {
				setMode(void 0);
				setSyncing(void 0);
				setEditor({
					kind: "task",
					id: task?.id ?? crypto.randomUUID(),
					task
				});
			};
			const editEvent = (event, date) => {
				setMode(void 0);
				setSyncing(void 0);
				setEditor({
					kind: "event",
					id: event?.id ?? crypto.randomUUID(),
					event,
					date
				});
			};
			const openProjectFile = (path) => {
				preview.current?.abort();
				const controller = new AbortController();
				preview.current = controller;
				services.openFile?.(workspace, current, path, controller.signal).catch((reason) => {
					if (!controller.signal.aborted) setActionError(errorMessage(reason));
				});
			};
			const openTask = (task) => {
				try {
					if (task.child && services.openChild) services.openChild(task.child);
					else if (task.sessionId && current.members.includes(task.sessionId)) openSession(task.sessionId);
				} catch (error) {
					setActionError(errorMessage(error));
				}
			};
			const newSession = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
				type: "button",
				variant: "primary",
				size: "sm",
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconPlusOutlineRegular, {}),
				disabled: busy || !data.canCreate,
				onClick: () => void change({ action: "new-session" }),
				children: "新建会话"
			});
			const openSplitPanel = (left, options) => {
				const openSplit = services.openSplit;
				const [fallback] = current.members;
				if (openSplit === void 0 || fallback === void 0) return;
				const preferred = left ?? lead ?? fallback;
				const first = current.members.includes(preferred) ? preferred : fallback;
				openSplit(workspaceId, current.path, current.members.map((id) => ({
					id,
					title: sessionName(id)
				})), first, options);
			};
			const compareSession = (id) => {
				const left = lead !== void 0 && lead !== id ? lead : current.members.find((member) => member !== id);
				openSplitPanel(left ?? id, { secondaryId: left === void 0 ? null : id });
			};
			/** 交接：打开弹窗（宿主没接交接或目录待关联时不提供入口）。 */
			const startHandoff = services.handoffSession === void 0 || current.missing ? void 0 : (id) => {
				setHandoffSource({
					id,
					title: sessionName(id)
				});
			};
			const splitButton = services.openSplit !== void 0 && current.members.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
				type: "button",
				variant: "outline",
				size: "sm",
				className: "dsh-wp-board-split",
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconCompareSplitOutlineRegular, { size: 14 }),
				disabled: busy,
				title: "左右对照两个项目会话",
				onClick: () => openSplitPanel(),
				children: "双列对话"
			});
			const leadControl = lead ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Menu, {
				open: leadMenuOpen,
				onClose: () => setLeadMenuOpen(false),
				align: "end",
				portal: true,
				dense: true,
				anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
					ref: leadMenuAnchor,
					type: "button",
					size: "sm",
					variant: "ghost",
					className: "dsh-wp-board-more",
					"aria-label": "主会话更多操作",
					title: "主会话更多操作",
					"aria-haspopup": "menu",
					"aria-expanded": leadMenuOpen,
					disabled: busy,
					onClick: () => setLeadMenuOpen((open) => !open),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconEllipsisOutlineRegular, { size: 16 })
				}),
				items: [{
					id: "configure",
					label: "配置主会话"
				}, ...!current.teamEnabled ? [{
					id: "team",
					label: "启用官方 Team"
				}] : []],
				onSelect: (action) => {
					setLeadMenuOpen(false);
					if (action === "configure") configureLead(lead, leadMenuAnchor.current ?? void 0);
					if (action === "team") change({ action: "enable-team" });
				}
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
				type: "button",
				size: "sm",
				variant: "outline",
				disabled: busy || current.members.length === 0,
				onClick: (event) => configureLead(lead, event.currentTarget),
				children: "设置主会话"
			});
			const projectMeta = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				current.members.length,
				" 个项目会话",
				leadMeta ? ` · ${leadMeta}` : ""
			] });
			const ordinaryPage = page === "workpaper" ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkbenchPages, {
				page,
				detail,
				detailError,
				tasks,
				lead,
				leadStatus,
				busy,
				leadMode: current.leadMode ?? "work",
				toggleLeadMode: () => void change({
					action: "configure-orchestration",
					leadMode: current.leadMode === "lead" ? "work" : "lead"
				}),
				calendarDate,
				onCalendarDate: setCalendarDate,
				sessions: current.members.map((id) => ({
					id,
					title: sessionName(id),
					updatedAt: sessions?.[id]?.updatedAt,
					runtimeProvider: sessionRuntimes.get(id)
				})),
				configureLead,
				unlinkSession: services.unlinkSession && settings?.mode === "multiple" ? (id) => void change({
					action: "unlink",
					sessionId: id
				}) : void 0,
				sessionName,
				openSession,
				openTask,
				change,
				compareSession: services.openSplit !== void 0 ? compareSession : void 0,
				handoffSession: startHandoff,
				acceptTask: (task) => void change({
					action: "state",
					id: task.id,
					state: "done",
					revision: task.revision,
					teamRoot: task.teamRoot
				}),
				changePage,
				editTask,
				canUpdateTask,
				editEvent,
				editReview: () => {
					setMode(void 0);
					setSyncing(void 0);
					setEditor({
						kind: "review",
						id: crypto.randomUUID()
					});
				},
				leadControl,
				projectMeta,
				splitButton,
				newSession,
				caseDashboard: activeDash,
				openCasePending: activeDash ? () => {
					setTaskScope("pending");
					changePage("schedule-tasks");
				} : void 0,
				syncEvent: (item) => {
					setEditor(void 0);
					setSyncing({
						...item,
						item: "event"
					});
				},
				openFile: services.openFile ? (path) => openProjectFile(resolvePath(current.path, path)) : void 0,
				files: page === "files" ? services.renderFiles?.(workspace, current, openProjectFile) : void 0,
				sessionActions: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-board-actions",
					children: [
						activeDash?.openIssues && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "button",
							size: "sm",
							variant: "outline",
							disabled: busy,
							onClick: activeDash.openIssues,
							children: "引用当前争点"
						}),
						settings?.mode !== "single" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "button",
							size: "sm",
							variant: "outline",
							disabled: busy,
							onClick: (event) => {
								setMember("");
								openForm("bind", event.currentTarget);
							},
							children: "关联会话"
						}),
						newSession
					]
				}),
				newEvent: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
					type: "button",
					size: "sm",
					variant: "primary",
					disabled: busy,
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconPlusOutlineRegular, {}),
					onClick: () => editEvent(void 0, calendarDate),
					children: "新建日程"
				}),
				taskList: page === "schedule-tasks" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Block, {
					title: activeDash ? void 0 : "项目任务",
					header: activeDash ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-work-scope",
						role: "group",
						"aria-label": "任务范围",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							"aria-pressed": activeTaskScope === "tasks",
							onClick: () => setTaskScope("tasks"),
							children: "项目任务"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							"aria-pressed": activeTaskScope === "pending",
							onClick: () => setTaskScope("pending"),
							children: ["案件待核", activeDash.pendingOpenCount > 0 ? ` (${activeDash.pendingOpenCount})` : ""]
						})]
					}) : void 0,
					button: activeTaskScope === "tasks" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
						type: "button",
						size: "sm",
						variant: "primary",
						disabled: busy || !projectId || editor?.kind === "task",
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconPlusOutlineRegular, {}),
						onClick: () => editTask(),
						children: "新建任务"
					}) : void 0,
					children: activeTaskScope === "pending" && activeDash ? activeDash.pendingItems.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dsh-wp-work-empty",
						children: "暂无待核事项。"
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-work-pending-list",
						"aria-label": "案件待核清单",
						children: activeDash.pendingItems.map((item) => {
							const done = Boolean(item.done);
							return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-wp-work-pending-item",
								children: [activeDash.togglePending && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "checkbox",
									className: "dsh-wp-work-pending-check",
									checked: done,
									disabled: busy,
									"aria-label": done ? `恢复待核：${item.title}` : `完成待核：${item.title}`,
									onChange: (event) => void activeDash.togglePending?.(item.id, event.target.checked)
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-work-pending-copy",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-work-pending-full",
										"data-done": done || void 0,
										children: item.title
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dsh-wp-work-dispatch-meta",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "dsh-wp-state-pill",
												"data-task-state": done ? "done" : "review",
												children: done ? "已完成" : "待核"
											}),
											item.issueRef && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "dsh-wp-run-badge",
												children: item.issueRef
											}),
											item.due && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
												className: "dsh-wp-board-meta",
												children: [item.due.slice(0, 10), " 到期"]
											})
										]
									})]
								})]
							}, `pend:${item.id}`);
						})
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						tasks.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
							className: "dsh-wp-board-progress",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-board-progress-heading",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: "完成进度" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: counts.done }),
										" / ",
										tasks.length
									] })]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("progress", {
									"aria-label": "任务完成进度",
									value: counts.done,
									max: tasks.length
								}),
								(counts.active > 0 || counts.review > 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-board-progress-meta dsh-wp-board-meta",
									children: [counts.active > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										"data-task-state": "active",
										children: [counts.active, " 项进行中"]
									}), counts.review > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										"data-task-state": "review",
										children: [counts.review, " 项待验收"]
									})]
								})
							]
						}),
						tasks.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-work-scope",
							role: "group",
							"aria-label": "任务状态筛选",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-pressed": taskFilter === "all",
								onClick: () => setTaskFilter("all"),
								children: "全部"
							}), states.map((state) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-pressed": taskFilter === state.id,
								onClick: () => setTaskFilter(state.id),
								children: state.label
							}, state.id))]
						}),
						tasks.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-board-empty",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFlatListOutlineRegular, { size: 24 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: "暂无项目任务。可新建任务来跟进项目事项。" })]
						}) : !visibleTasks.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "dsh-wp-work-empty",
							children: "当前状态下暂无任务"
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-board-table-scroll",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
								className: "dsh-wp-board-table",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
										scope: "col",
										children: "任务"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
										className: "dsh-wp-board-model-column",
										scope: "col",
										children: "模型"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
										className: "dsh-wp-board-due-column",
										scope: "col",
										children: "到期日"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
										className: "dsh-wp-board-state-column",
										scope: "col",
										children: "状态"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
										className: "dsh-wp-board-sync-column",
										scope: "col",
										children: "同步"
									})
								] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: visibleTasks.map((task) => {
									const id = task.sessionId;
									const status = id ? statuses?.get(id) : void 0;
									const name = taskTitle(task, sessionName);
									const sync = taskSyncResults.get(projectTaskSyncKey(task));
									const source = !!task.hearingId ? "庭审准备 · " + task.hearingId : task.source === "team" ? "官方 Team" : task.source === "delegated" ? "主会话交办" : "手动任务";
									const runtime = status?.pendingInteraction !== void 0 ? "待处理" : status?.running ? "运行中" : void 0;
									const launch = task.hearingId ? liveList?.visit : task.child && openChild ? () => openChild(task.child) : id && current.members.includes(id) ? () => openSession(id) : void 0;
									const taskStates = !!task.hearingId ? states.filter((item) => item.id === "todo" || item.id === "done") : task.source === "team" ? states.filter((item) => item.id === "review" || item.id === "done") : states;
									const canChange = !task.decisionGate?.required && (task.source !== "team" || task.state === "review" || task.state === "done");
									return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("td", { children: [
											launch ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												className: "dsh-wp-board-task",
												type: "button",
												onClick: () => {
													try {
														launch();
													} catch (error) {
														setActionError(errorMessage(error));
													}
												},
												children: name
											}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "dsh-wp-board-task-name",
												children: name
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												className: "dsh-wp-board-meta dsh-wp-board-task-meta",
												children: [
													[source, runtime ?? (task.source === "team" && !id ? "待分派" : void 0)].filter(Boolean).join(" · "),
													task.model && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														className: "dsh-wp-board-model-inline",
														children: [" · ", task.model]
													}),
													task.dueDate && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("time", {
														className: "dsh-wp-board-due-inline",
														dateTime: task.dueDate,
														children: ["到期 ", task.dueDate]
													})
												]
											}),
											task.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
												className: "dsh-wp-board-task-error",
												children: task.error
											}),
											canUpdateTask(task) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												className: "dsh-wp-board-actions dsh-wp-work-task-actions",
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
													type: "button",
													size: "sm",
													variant: "ghost",
													disabled: busy,
													onClick: () => editTask(task),
													children: "编辑"
												}), (!launch || task.error) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
													type: "button",
													size: "sm",
													variant: "ghost",
													disabled: busy || !data.canCreate,
													onClick: () => void change({
														action: "start-task",
														id: task.id
													}),
													children: task.error ? "恢复会话" : "创建会话"
												})]
											})
										] }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
											className: "dsh-wp-board-model-column",
											children: task.model || "—"
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
											className: "dsh-wp-board-due-column",
											children: task.implicit || !!task.hearingId || task.source === "team" ? task.dueDate ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
												dateTime: task.dueDate,
												children: task.dueDate
											}) : "—" : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkbenchDateField, {
												compact: true,
												label: `到期日 ${name}`,
												value: task.dueDate ?? "",
												required: false,
												disabled: busy,
												change: (dueDate) => void change({
													action: "set-task-due",
													id: task.id,
													dueDate
												})
											})
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
											className: "dsh-wp-board-state-column",
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
												className: "dsh-wp-board-state",
												"data-task-state": task.state,
												children: canChange ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Select, {
													className: "dsh-wp-board-select dsh-wp-board-state-select",
													listClassName: "dsh-wp-board-options",
													"aria-label": `${name}的任务状态`,
													value: task.state,
													disabled: busy || !!task.hearingId && savingHearing,
													onChange: (event) => !!task.hearingId ? void toggleHearing(task, event.target.value === "done") : void change({
														action: "state",
														id: task.id,
														state: event.target.value,
														revision: task.revision,
														teamRoot: task.teamRoot
													}),
													children: taskStates.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
														value: item.id,
														children: item.label
													}, item.id))
												}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-board-state-label",
													children: states.find((item) => item.id === task.state)?.label
												})
											})
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("td", {
											className: "dsh-wp-board-sync-column",
											children: [
												!!task.hearingId ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-board-meta",
													children: "随底稿"
												}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													className: "dsh-wp-work-quiet",
													disabled: busy || !syncTitle(task),
													"aria-label": `同步任务 ${name}`,
													onClick: () => {
														setEditor(void 0);
														setSyncing({
															...task,
															title: syncTitle(task),
															date: task.dueDate,
															item: "task"
														});
													},
													children: "同步…"
												}),
												sync && sync.targets.size > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-board-meta dsh-wp-work-sync-target",
													children: [...sync.targets].join("、")
												}),
												sync?.latestError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-wp-board-meta dsh-wp-work-sync-target",
													title: sync.latestError,
													children: "上次同步失败"
												})
											]
										})
									] }, taskKey(task));
								}) })]
							})
						})
					] })
				})
			}, projectId ?? currentFolder);
			const projectActions = settings?.mode !== "single" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [data.folders.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "dsh-wp-board-crumb-icon",
				"aria-label": "全部项目进度",
				title: "全部项目进度",
				"aria-pressed": drawerOpen,
				disabled: busy,
				onClick: () => {
					setDrawerOpen((open) => {
						const next = !open;
						if (next) setRegisterOpen(false);
						return next;
					});
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectGridIcon, {})
			}), registerButton] });
			const paper = linked && page === "workpaper";
			const sameCaseName = Boolean(linked && caseHeader?.name && caseHeader.name.trim() === folderLabel(current.folder).trim());
			const caseIdentityLabel = linked && caseHeader?.name ? sameCaseName ? `${caseHeader.role} · ${caseHeader.stage}` : `${caseHeader.name} · ${caseHeader.role} · ${caseHeader.stage}` : "";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
					className: "dsh-wp-split-header dsh-wp-board-header",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-board-breadcrumb",
							children: [workspaceSelect, settings?.mode !== "single" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-wp-board-slash",
								"aria-hidden": "true",
								children: "/"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								ref: projectMenuRef,
								className: "dsh-wp-board-crumb-project-wrap",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "dsh-wp-board-crumb-project",
									"aria-label": "切换项目",
									"aria-haspopup": "menu",
									"aria-expanded": projectMenuOpen,
									disabled: busy,
									onClick: () => {
										setProjectMenuOpen((open) => {
											const next = !open;
											if (next) setRegisterOpen(false);
											return next;
										});
									},
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFolderOpenOutlineRegular, { size: 16 }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsh-wp-board-project-name",
											title: current.folder === "." ? current.path : current.folder,
											children: folderLabel(current.folder)
										}),
										counts.review > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsh-wp-board-crumb-dot",
											"data-task-state": "review",
											title: `${counts.review} 项待验收`
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronDownIcon, {})
									]
								}), projectMenuOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "dsh-wp-board-project-menu",
									role: "menu",
									"aria-label": "项目文件夹",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
										ref: projectList,
										className: "dsh-wp-board-project-list",
										children: data.folders.map((project) => {
											const projectCounts = project === current ? counts : countTasks(project.tasks);
											const total = Object.values(projectCounts).reduce((sum, count) => sum + count, 0);
											return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
												type: "button",
												disabled: busy,
												"aria-pressed": project.folder === currentFolder,
												"data-subdirectory": project.folder !== "." || void 0,
												onClick: () => selectFolder(project.folder),
												children: [
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectFolderIcon, { size: 14 }),
													/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														className: "dsh-wp-board-project-label",
														children: [
															/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
																className: "dsh-wp-board-project-name",
																title: project.folder === "." ? project.path : project.folder,
																children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
																	className: "dsh-wp-board-project-name-text",
																	children: folderLabel(project.folder)
																})
															}),
															project.missing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
																className: "dsh-wp-board-meta",
																children: "目录待关联"
															}),
															projectCounts.review > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
																className: "dsh-wp-board-project-review dsh-wp-board-meta",
																"data-task-state": "review",
																children: [projectCounts.review, " 项待验收"]
															})
														]
													}),
													total > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														className: "dsh-wp-board-meta dsh-wp-board-ratio",
														"aria-label": `已完成 ${projectCounts.done} 项，共 ${total} 项`,
														children: [
															projectCounts.done,
															"/",
															total
														]
													})
												]
											}) }, project.projectId ?? project.folder);
										})
									})
								})]
							})] })]
						}),
						linked && caseHeader.name && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-paper-identity",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Menu, {
								open: caseMenuOpen,
								onClose: () => setCaseMenuOpen(false),
								align: "end",
								portal: true,
								dense: true,
								anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									ref: caseMenuAnchor,
									type: "button",
									className: "dsh-wp-paper-identity-btn",
									"aria-label": "案件管理",
									title: caseHeader.name,
									"aria-haspopup": "menu",
									"aria-expanded": caseMenuOpen,
									disabled: savingHearing || busy,
									onClick: () => setCaseMenuOpen((open) => !open),
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-paper-identity-text",
										children: caseIdentityLabel
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronDownIcon, {})]
								}),
								items: [...activeDash?.openSwitchCase ? [{
									id: "switch",
									label: "更换案件"
								}] : [], {
									id: "unlink",
									label: "解除关联"
								}],
								onSelect: (action) => {
									setCaseMenuOpen(false);
									if (action === "switch") activeDash?.openSwitchCase?.();
									if (action === "unlink") setUnlink((last) => ({
										key: scopeKey,
										count: (last?.count ?? 0) + 1
									}));
								}
							})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-board-header-actions",
							children: [
								CaseView && projectId && !current.missing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-association-host",
									ref: setAssociationHost
								}),
								projectActions,
								current.missing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
									type: "button",
									variant: "outline",
									size: "sm",
									disabled: busy,
									onClick: (event) => {
										setMember("");
										openForm("reattach", event.currentTarget);
									},
									children: "重新关联目录"
								}),
								workspaceMore
							]
						})
					]
				}),
				drawerOpen && settings?.mode !== "single" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
					className: "dsh-wp-board-project-drawer",
					"aria-label": "全部项目进度",
					children: data.folders.map((project) => {
						const projectCounts = project === current ? counts : countTasks(project.tasks);
						const total = Object.values(projectCounts).reduce((sum, count) => sum + count, 0);
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "dsh-wp-board-drawer-card",
							disabled: busy,
							"aria-pressed": project.folder === currentFolder,
							onClick: () => selectFolder(project.folder),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-wp-board-drawer-head",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "dsh-wp-board-drawer-title",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectFolderIcon, { size: 14 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-board-project-name",
										title: project.folder === "." ? project.path : project.folder,
										children: folderLabel(project.folder)
									})]
								}), total > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "dsh-wp-board-meta dsh-wp-board-ratio",
									children: [
										projectCounts.done,
										"/",
										total
									]
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: projectCounts.review > 0 ? "dsh-wp-board-project-review dsh-wp-board-meta" : "dsh-wp-board-meta",
								"data-task-state": projectCounts.review > 0 ? "review" : void 0,
								children: project.missing ? "目录待关联" : projectCounts.review > 0 ? `${projectCounts.review} 项待验收` : `${project.members.length} 个会话`
							})]
						}, project.projectId ?? project.folder);
					})
				}),
				canRegister && registerOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-board-register-bar",
					children: registerControl
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-board-content",
					"data-paper": paper || void 0,
					children: [!current.missing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-board-project-header dsh-wp-board-tabs-bar",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-board-inner dsh-wp-board-tabs-inner",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectPageTabs, {
								linked,
								page,
								busy,
								onChange: changePage
							})
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-board-inner dsh-wp-board-project-body",
						children: [
							notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "alert",
								className: "dsh-wp-board-notice",
								children: notice
							}),
							statusMessage && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "status",
								className: "dsh-wp-board-meta",
								children: statusMessage
							}),
							locatingTarget && !requestedProject && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "status",
								className: "dsh-wp-board-meta",
								children: "找不到该文件夹对应的项目，已显示列表中的第一个项目。"
							}),
							current.missing && !mode && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dsh-wp-work-empty",
								children: "原目录暂时不可用。重新关联同一工作区内的目录后，可以继续处理该项目。"
							}),
							editor && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsh-wp-work-modal-backdrop",
								onClick: (event) => {
									if (event.target === event.currentTarget && !busy) setEditor(void 0);
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkbenchEditor, {
									editor,
									members: current.members,
									sessionName,
									busy,
									onSave: (action) => void change(action),
									onClose: () => setEditor(void 0)
								}, `${projectId}:${editor.id}`)
							}),
							handoffSource && services.handoffSession && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsh-wp-work-modal-backdrop",
								onClick: (event) => {
									if (event.target === event.currentTarget) setHandoffSource(void 0);
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HandoffModal, {
									api,
									workspaceId,
									folder: currentFolder,
									path: current.path,
									source: handoffSource,
									handoff: services.handoffSession,
									close: () => setHandoffSource(void 0),
									done: () => {
										setHandoffSource(void 0);
										setReload((value) => value + 1);
									}
								}, `${projectId}:${handoffSource.id}`)
							}),
							mode && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsh-wp-work-modal-backdrop",
								onClick: (event) => {
									if (event.target === event.currentTarget && !busy) {
										setMode(void 0);
										setActionError(void 0);
										formTrigger.current?.focus();
									}
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
									ref: form,
									className: "dsh-wp-board-form dsh-wp-work-modal-card",
									"aria-label": mode === "reattach" ? "重新关联目录" : mode === "bind" ? "关联会话" : "配置主会话",
									onSubmit: (event) => {
										event.preventDefault();
										if (mode === "reattach" && projectId && member) change({
											action: "reattach",
											projectId,
											destination: member
										});
										if (mode === "bind" && choices.includes(member)) change({
											action: "bind",
											sessionId: member
										});
										if (mode === "lead" && choices.includes(member)) change({
											action: "lead",
											sessionId: member,
											strictRoles: strict,
											...strict ? { roleKeys } : {}
										});
									},
									children: [mode === "reattach" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsh-wp-board-fields",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-wp-board-field",
											children: ["新目录", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
												className: "dsh-wp-board-select",
												listClassName: "dsh-wp-board-options",
												"aria-label": "选择新目录",
												value: member,
												disabled: busy,
												onChange: (event) => setMember(event.target.value),
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "",
													children: "选择当前工作区的目录"
												}), (settings?.candidates ?? data.folders.filter((item) => !item.missing && item.folder !== ".")).map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: item.path,
													children: folderLabel(item.folder)
												}, item.folder))]
											})]
										})
									}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-wp-board-field",
											children: [mode === "lead" ? "主会话" : "关联会话", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
												className: "dsh-wp-board-select",
												listClassName: "dsh-wp-board-options",
												"aria-label": "选择会话",
												value: member,
												disabled: busy,
												onChange: (event) => setMember(event.target.value),
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "",
													children: "选择会话"
												}), choices.map((id) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: id,
													children: sessionName(id)
												}, id))]
											})]
										}),
										mode === "lead" && data.canRestrict && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
											className: "dsh-wp-board-check",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: strict,
												onChange: (event) => setStrict(event.target.checked),
												disabled: busy
											}), "仅通过工作区角色派遣"]
										}),
										mode === "lead" && strict && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
											className: "dsh-wp-board-roles",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("legend", { children: "允许的工作区角色" }),
												data.roles.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "请先在工作区设置启用 DSH 子代理" }),
												data.roles.map((role) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
													className: "dsh-wp-board-check",
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
														type: "checkbox",
														checked: roleKeys.includes(role.key),
														disabled: busy,
														onChange: (event) => setRoleKeys((keys) => event.target.checked ? [...keys, role.key] : keys.filter((key) => key !== role.key))
													}), role.name]
												}, role.key))
											]
										})
									] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dsh-wp-board-actions dsh-wp-board-form-actions",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
											type: "button",
											disabled: busy,
											variant: "ghost",
											onClick: () => {
												setMode(void 0);
												setActionError(void 0);
												formTrigger.current?.focus();
											},
											children: "取消"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
											type: "submit",
											disabled: busy || (mode === "reattach" ? !member : !choices.includes(member) || mode === "lead" && strict && roleKeys.length === 0),
											variant: "primary",
											children: "保存"
										})]
									})]
								})
							}),
							syncing && projectId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsh-wp-work-modal-backdrop",
								onClick: (event) => {
									if (event.target === event.currentTarget && !busy) setSyncing(void 0);
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkbenchSync, {
									item: syncing,
									api,
									scope: {
										workspaceId,
										projectId
									},
									busy,
									close: () => setSyncing(void 0),
									change,
									results: detail?.syncResults
								}, JSON.stringify([
									syncing.item,
									syncing.teamRoot,
									syncing.id
								]))
							}),
							!current.missing && (CaseView && projectId ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CaseView, {
								panel: variant,
								workspaceId,
								projectId,
								sessionId: activeSessionInWorkspace ? activeSessionId : void 0,
								page,
								renderAssociation: (label, open, disabled) => associationHost && (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
									type: "button",
									variant: "ghost",
									size: "sm",
									disabled: busy || disabled,
									onClick: open,
									children: label
								}), associationHost),
								embeddedHeader: true,
								picker: Select,
								unlinkRequest: unlink?.key === scopeKey ? unlink.count : 0,
								onHearing: (list) => setHearing(list ? {
									key: scopeKey,
									list
								} : void 0),
								onDashboard: handleCaseDashboard,
								onLinked: (value, identity) => setCaseHeader((previous) => {
									if (!value) return previous?.key === scopeKey ? void 0 : previous;
									if (previous?.key === scopeKey && previous.binding === identity?.binding && previous.name === identity?.name && previous.role === identity?.role && previous.stage === identity?.stage) return previous;
									return {
										key: scopeKey,
										...identity
									};
								}),
								navigate: changePage,
								openFile: openProjectFile,
								insert: services.insertCaseDraft,
								children: ordinaryPage
							}, scopeKey) : ordinaryPage)
						]
					})]
				})
			] });
		}
		function mountProjectBoard(slots, layout, services) {
			let request;
			let sequence = 0;
			const listeners = /* @__PURE__ */ new Set();
			const publish = (next) => {
				request = next;
				for (const listener of listeners) listener();
			};
			const navigation = {
				getSnapshot: () => request,
				subscribe(listener) {
					listeners.add(listener);
					return () => {
						listeners.delete(listener);
					};
				},
				consume(target) {
					if (request === target) publish(void 0);
				}
			};
			const main = slots.inject("main", () => slots.register({
				name: "main",
				key: panel
			}, () => guarded("工作区总览", /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectBoard, {
				services,
				navigation,
				variant: "panel"
			}))));
			const nav = slots.inject("sidebar.panellist", () => slots.register({
				name: "sidebar.panellist",
				id: panel,
				order: 30,
				label: () => "工作区总览"
			}, OverviewIcon));
			const workspaceView = mountWorkspaceView(slots, (props) => guarded("工作区", /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectBoard, {
				services,
				navigation,
				variant: "embedded",
				sessionId: props?.sessionId
			})));
			return {
				show(workspaceId, path) {
					services.cancelPreview?.();
					publish({
						workspaceId,
						path,
						sequence: ++sequence
					});
					layout.selectPanel(panel);
				},
				dispose() {
					if (layout.panelInfo.getSnapshot().activePanelId === panel) layout.selectPanel(null);
					services.cancelPreview?.();
					nav();
					main();
					workspaceView();
					request = void 0;
					listeners.clear();
				}
			};
		}
		//#endregion
		//#region src/client/session-panel-handoff.tsx
		/**
		* 右上角会话面板「新建与接续」分栏（方案 2A）。
		*
		* 顶部 28px 分段控制选择「空白对话 / 接续当前会话」（默认空白，接续须显式切换）；下方按
		* 「内置与当前模型」「外部 CLI 运行时」两组列出快捷执行器，行结构复用宿主
		* `[data-session-panel-row]` 的原生行样式；外部 CLI 可点 `›` 原地展开模型子项。
		* 底部是「高级接续选项…」（共享 HandoffModal，渲染到 body Portal）与「双列对照」。
		*/
		const SESSION_HANDOFF_SECTION_ID = "dsh-workplace-pro.session-handoff";
		const SESSION_HANDOFF_SECTION_LABEL = "新建与接续";
		/** 外部 CLI 分组顺序与展示名。 */
		const CLI_GROUPS = [
			{
				id: "agy-runtime",
				runtimeId: "agy",
				name: "Antigravity CLI"
			},
			{
				id: "codex-runtime",
				runtimeId: "codex",
				name: "Codex CLI"
			},
			{
				id: "workbuddy-runtime",
				runtimeId: void 0,
				name: "WorkBuddy CLI"
			}
		];
		const CLI_PROVIDERS = new Set(CLI_GROUPS.map((group) => group.id));
		const EMPTY_SESSION_SNAPSHOT = {
			byId: {},
			projectionsBySession: {}
		};
		const EMPTY_SESSION_STORE = {
			getSnapshot: () => EMPTY_SESSION_SNAPSHOT,
			subscribe: () => () => {}
		};
		const EMPTY_QUOTA_STORE = {
			getSnapshot: () => void 0,
			subscribe: () => () => {}
		};
		function unwrapQuotaResponse(raw) {
			if (Array.isArray(raw)) return raw;
			if (raw && typeof raw === "object" && "ok" in raw) {
				const envelope = raw;
				if (envelope.ok !== true) return [];
				if (Array.isArray(envelope.value)) return envelope.value;
			}
			return [];
		}
		function pickMinPercentWindow(windows, predicate) {
			let best;
			for (const item of windows) {
				if (!item || !predicate(item)) continue;
				const pct = typeof item.remainingPercent === "number" && Number.isFinite(item.remainingPercent) ? item.remainingPercent : void 0;
				if (pct === void 0) continue;
				if (best === void 0 || pct < best.pct) best = {
					window: item,
					pct
				};
			}
			return best;
		}
		/** 将额度快照压缩为无重置时间的轻量单行提示（5h + 周）。 */
		function formatInlineQuota(snapshot) {
			if (snapshot?.status !== "ok" || !Array.isArray(snapshot.windows)) return void 0;
			const short = pickMinPercentWindow(snapshot.windows, (item) => item.windowDurationMins === 300) ?? pickMinPercentWindow(snapshot.windows, (item) => item.windowDurationMins !== 10080);
			const weekly = pickMinPercentWindow(snapshot.windows, (item) => item.windowDurationMins === 10080 && item !== short?.window);
			if (short === void 0 && weekly === void 0) return void 0;
			const parts = [];
			const values = [];
			if (short !== void 0) {
				const prefix = short.window.windowDurationMins === 300 ? "5h " : "";
				parts.push(`${prefix}${Math.round(short.pct)}%`);
				values.push(short.pct);
			}
			if (weekly !== void 0) {
				parts.push(`周 ${Math.round(weekly.pct)}%`);
				values.push(weekly.pct);
			}
			const minPct = Math.min(...values);
			const tone = minPct < 20 ? "critical" : minPct <= 50 ? "low" : "normal";
			return {
				text: parts.join(" · "),
				tone
			};
		}
		function routeOf(model) {
			return {
				provider: model.provider,
				model: model.model,
				...model.defaultEffort ? { reasoningEffort: model.defaultEffort } : {}
			};
		}
		function createHandoffModalHost() {
			let host;
			let root;
			let onKeyDown;
			const close = () => {
				if (onKeyDown !== void 0 && typeof document !== "undefined") {
					document.removeEventListener("keydown", onKeyDown);
					onKeyDown = void 0;
				}
				root?.unmount();
				root = void 0;
				host?.remove();
				host = void 0;
			};
			const open = (req) => {
				if (typeof document === "undefined") return;
				close();
				const container = document.createElement("div");
				container.dataset.dshWorkplaceHandoffModal = "";
				document.body.appendChild(container);
				host = container;
				const nextRoot = (0, react_dom_client.createRoot)(container);
				root = nextRoot;
				onKeyDown = (event) => {
					if (event.key === "Escape") close();
				};
				document.addEventListener("keydown", onKeyDown);
				nextRoot.render(/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-sp-modal-backdrop",
					onClick: (event) => {
						if (event.target === event.currentTarget) close();
					},
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HandoffModal, {
						api: req.api,
						workspaceId: req.workspaceId,
						folder: req.folder,
						path: req.path,
						source: req.source,
						handoff: req.handoff,
						close,
						done: close
					}, `${req.folder}:${req.source.id}`)
				}));
			};
			return {
				open,
				close,
				dispose: close
			};
		}
		let sharedFallbackModalHost;
		function fallbackModalHost() {
			if (sharedFallbackModalHost === void 0) sharedFallbackModalHost = createHandoffModalHost();
			return sharedFallbackModalHost;
		}
		/** 分栏组件本体（导出以便单测直接渲染；正常经 `mountSessionPanelHandoff` 挂载）。 */
		function SessionPanelHandoffView({ sessionId, presentation, dismissOverlay, services, openHandoffModal }) {
			const wsSource = services.workspaces;
			const wsSnap = (0, react.useSyncExternalStore)((0, react.useCallback)((listener) => wsSource.subscribe(listener), [wsSource]), () => wsSource.getSnapshot());
			const sessionSource = services.sessions ?? EMPTY_SESSION_STORE;
			const sessionSnap = (0, react.useSyncExternalStore)((0, react.useCallback)((listener) => sessionSource.subscribe(listener), [sessionSource]), () => sessionSource.getSnapshot());
			const workspace = wsSnap.items.find((item) => item.sessionIds?.includes(sessionId));
			const workspaceId = workspace?.workspaceId;
			const sessionRow = sessionSnap.byId?.[sessionId];
			const cwd = sessionRow?.cwd;
			const sessionTitle = sessionRow?.displayTitle?.trim() || "当前会话";
			const currentSelection = sessionSnap.projectionsBySession?.[sessionId]?.values?.modelSelection?.next;
			const quotaSource = services.runtimeQuota ?? EMPTY_QUOTA_STORE;
			const quotaRemote = (0, react.useSyncExternalStore)((0, react.useCallback)((listener) => quotaSource.subscribe(listener), [quotaSource]), () => quotaSource.getSnapshot());
			const [mode, setMode] = (0, react.useState)("blank");
			const [expanded, setExpanded] = (0, react.useState)(null);
			const [busy, setBusy] = (0, react.useState)(false);
			const busyRef = (0, react.useRef)(false);
			const [error, setError] = (0, react.useState)();
			const [snapshot, setSnapshot] = (0, react.useState)();
			const [loading, setLoading] = (0, react.useState)(false);
			const [loadError, setLoadError] = (0, react.useState)();
			const [reload, setReload] = (0, react.useState)(0);
			const [quotaByRuntime, setQuotaByRuntime] = (0, react.useState)({});
			(0, react.useEffect)(() => {
				if (quotaRemote === void 0) {
					setQuotaByRuntime({});
					return;
				}
				let active = true;
				Promise.resolve(quotaRemote.quota("all", false)).then((raw) => {
					if (!active) return;
					const mapped = {};
					for (const item of unwrapQuotaResponse(raw)) if (item && typeof item.runtimeId === "string") mapped[item.runtimeId] = item;
					setQuotaByRuntime(mapped);
				}, () => {});
				return () => {
					active = false;
				};
			}, [quotaRemote]);
			(0, react.useEffect)(() => {
				if (workspaceId === void 0) {
					setSnapshot(void 0);
					setLoading(false);
					setLoadError(void 0);
					return;
				}
				let active = true;
				setLoading(true);
				setLoadError(void 0);
				services.api.read(workspaceId, "", true).then((next) => {
					if (!active) return;
					setSnapshot(next);
					setLoading(false);
				}, (reason) => {
					if (!active) return;
					setSnapshot(void 0);
					setLoadError(errorMessage$1(reason));
					setLoading(false);
				});
				return () => {
					active = false;
				};
			}, [
				workspaceId,
				services.api,
				reload
			]);
			const folder = snapshot === void 0 ? void 0 : snapshot.settings?.mode === "single" ? snapshot.folders.find((candidate) => candidate.folder === ".") ?? snapshot.folders[0] : snapshot.folders.find((candidate) => candidate.members.includes(sessionId)) ?? (cwd === void 0 ? void 0 : [...snapshot.folders].filter((candidate) => samePath(candidate.path, cwd) || isPathInside(candidate.path, cwd)).sort((left, right) => right.path.length - left.path.length)[0]);
			const ready = workspace !== void 0 && folder !== void 0 && snapshot !== void 0 && !loading && loadError === void 0;
			const models = snapshot?.models ?? [];
			const currentModel = currentSelection?.model === void 0 ? void 0 : models.find((item) => item.provider === currentSelection.provider && item.model === currentSelection.model)?.label ?? currentSelection.model;
			const builtinModels = models.filter((model) => !CLI_PROVIDERS.has(model.provider));
			const cliGroups = CLI_GROUPS.map((group) => ({
				...group,
				models: models.filter((model) => model.provider === group.id)
			}));
			const closeOverlay = () => {
				dismissOverlay?.();
			};
			const run = async (route) => {
				if (busyRef.current || workspace === void 0 || folder === void 0) return;
				busyRef.current = true;
				setBusy(true);
				setError(void 0);
				try {
					closeOverlay();
					if (mode === "handoff") {
						const sourceTitle = sessionRow?.displayTitle?.trim();
						const created = await services.changeFolderSession(workspace.workspaceId, folder.path, {
							action: "handoff-session",
							sourceSessionId: sessionId,
							...sourceTitle ? { title: sourceTitle } : {},
							...route === void 0 ? {} : { route },
							saveFile: false,
							autoSend: false
						});
						if (!created.sessionId) throw new Error("原生会话已创建，但未能返回会话标识");
						if (created.draftPrompt) services.fillDraftPrompt(created.sessionId, created.draftPrompt);
						services.openSession(created.sessionId);
					} else {
						const created = await services.api.change(workspace.workspaceId, folder.path, {
							action: "new-session",
							...route === void 0 ? {} : { route }
						});
						if (!created.sessionId) throw new Error("原生会话已创建，但未能返回会话标识");
						services.openSession(created.sessionId);
					}
					setExpanded(null);
				} catch (reason) {
					setError(errorMessage$1(reason));
				} finally {
					busyRef.current = false;
					setBusy(false);
				}
			};
			const handleHandoff = async (workspaceKey, path, input) => {
				const created = await services.changeFolderSession(workspaceKey, path, {
					action: "handoff-session",
					...input
				});
				if (!created.sessionId) throw new Error("原生会话已创建，但未能返回会话标识");
				if (!input.autoSend && created.draftPrompt) services.fillDraftPrompt(created.sessionId, created.draftPrompt);
				services.openSession(created.sessionId);
				return {
					sessionId: created.sessionId,
					...created.title === void 0 ? {} : { title: created.title },
					...created.draftPrompt === void 0 ? {} : { draftPrompt: created.draftPrompt },
					...created.handoffFile === void 0 ? {} : { handoffFile: created.handoffFile }
				};
			};
			const degrade = () => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-sp-note",
				role: "note",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "当前会话未关联项目目录，点击管理工作区" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dsh-wp-sp-link",
					onClick: () => services.openWorkspace?.(sessionId),
					children: "打开工作区"
				})]
			});
			if (workspace === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-sp-root",
				"aria-label": SESSION_HANDOFF_SECTION_LABEL,
				children: degrade()
			});
			if (loading && snapshot === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-sp-root",
				"aria-label": SESSION_HANDOFF_SECTION_LABEL,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-sp-note",
					role: "status",
					children: "正在读取项目…"
				})
			});
			if (loadError !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-sp-root",
				"aria-label": SESSION_HANDOFF_SECTION_LABEL,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-sp-note",
					role: "alert",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: loadError }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dsh-wp-sp-link",
						onClick: () => setReload((value) => value + 1),
						children: "重试"
					})]
				})
			});
			if (snapshot === void 0 || folder === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-sp-root",
				"aria-label": SESSION_HANDOFF_SECTION_LABEL,
				children: degrade()
			});
			const selectMode = (next) => {
				if (busy) return;
				setMode(next);
				setExpanded(null);
				setError(void 0);
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-sp-root",
				"aria-label": SESSION_HANDOFF_SECTION_LABEL,
				"data-presentation": presentation ?? "docked",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-sp-segment",
						role: "group",
						"aria-label": "新建方式",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsh-wp-sp-seg-btn",
							"aria-pressed": mode === "blank",
							disabled: busy,
							onClick: () => selectMode("blank"),
							children: "空白对话"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "dsh-wp-sp-seg-btn",
							"aria-pressed": mode === "handoff",
							disabled: busy,
							onClick: () => selectMode("handoff"),
							children: ["接续当前会话", /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Tooltip, {
								label: "提取最近核心对话与已核验项目文件，预填到同项目新会话",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-sp-info",
									"aria-hidden": "true",
									children: "ⓘ"
								})
							})]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-sp-group",
						children: "内置与当前模型"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-sp-row",
						"data-session-panel-row": "",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							"data-row-part": "body",
							className: "dsh-wp-sp-body",
							disabled: busy || !ready,
							onClick: () => void run(),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-row-part": "icon",
								"aria-hidden": "true",
								children: "◈"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-row-part": "content",
								children: "沿用当前模型"
							})]
						}), currentModel !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"data-row-part": "trailing",
							className: "dsh-wp-sp-trailing",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-wp-sp-trailing-text",
								title: currentModel,
								children: currentModel
							})
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-sp-row",
						"data-session-panel-row": "",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							"data-row-part": "body",
							className: "dsh-wp-sp-body",
							disabled: busy || !ready || builtinModels.length === 0,
							"aria-expanded": expanded === "builtin",
							onClick: () => setExpanded(expanded === "builtin" ? null : "builtin"),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									"data-row-part": "icon",
									"aria-hidden": "true",
									children: "◫"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									"data-row-part": "content",
									children: "选择其他内置模型…"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-sp-chevron",
									"aria-hidden": "true",
									children: "›"
								})
							]
						})
					}),
					expanded === "builtin" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-sp-models",
						role: "group",
						"aria-label": "内置模型",
						children: builtinModels.map((model) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsh-wp-sp-model",
							disabled: busy,
							onClick: () => void run(routeOf(model)),
							children: model.label
						}, `${model.provider}:${model.model}`))
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-sp-group",
						children: "外部 CLI 运行时"
					}),
					cliGroups.map((group) => {
						const available = group.models.length > 0;
						const defaultModel = group.models[0];
						const isExpanded = expanded === group.id;
						const quotaHint = available && group.runtimeId !== void 0 ? formatInlineQuota(quotaByRuntime[group.runtimeId]) : void 0;
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: `dsh-wp-sp-row${available ? "" : " dsh-wp-sp-disabled"}`,
							"data-session-panel-row": "",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									"data-row-part": "body",
									className: "dsh-wp-sp-body",
									disabled: !available || busy || !ready,
									"aria-label": available ? group.name : `${group.name} 未启用`,
									onClick: () => {
										if (defaultModel) run(routeOf(defaultModel));
									},
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										"data-row-part": "icon",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RuntimeIcon, { provider: group.id })
									}), quotaHint !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										"data-row-part": "lines",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											"data-row-part": "content",
											children: group.name
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											"data-row-part": "detail",
											className: "dsh-wp-sp-quota",
											"data-tone": quotaHint.tone,
											children: quotaHint.text
										})]
									}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										"data-row-part": "content",
										children: group.name
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									"data-row-part": "trailing",
									className: "dsh-wp-sp-trailing",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-sp-trailing-text",
										title: available ? defaultModel.label : "未启用",
										children: available ? defaultModel.label : "未启用"
									})
								}),
								available && group.models.length > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dsh-wp-sp-expand",
									"aria-label": `展开 ${group.name} 的模型`,
									"aria-expanded": isExpanded,
									onClick: () => setExpanded(isExpanded ? null : group.id),
									children: "›"
								})
							]
						}), available && isExpanded && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-sp-models",
							role: "group",
							"aria-label": `${group.name} 模型`,
							children: group.models.map((model) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsh-wp-sp-model",
								disabled: busy,
								onClick: () => void run(routeOf(model)),
								children: model.label
							}, `${model.provider}:${model.model}`))
						})] }, group.id);
					}),
					error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "dsh-wp-sp-error",
						children: error
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-sp-footer",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: busy || !ready,
							onClick: () => {
								closeOverlay();
								const req = {
									api: services.api,
									workspaceId: workspace.workspaceId,
									folder: folder.folder,
									path: folder.path,
									source: {
										id: sessionId,
										title: sessionTitle
									},
									handoff: handleHandoff
								};
								if (openHandoffModal !== void 0) openHandoffModal(req);
								else fallbackModalHost().open(req);
							},
							children: "高级接续选项…"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: busy || !ready || services.openSplit === void 0,
							onClick: () => {
								closeOverlay();
								const records = (workspace.sessionIds ?? []).map((id) => ({
									id,
									title: sessionSnap.byId?.[id]?.displayTitle?.trim() || "新对话"
								}));
								services.openSplit?.(workspace.workspaceId, folder.path, records, sessionId);
							},
							children: "双列对照"
						})]
					})
				]
			});
		}
		/**
		* 注册会话面板分栏；关闭 multiProject 时由上层 disposer 完整卸载。
		*/
		function mountSessionPanelHandoff(slots, services) {
			const modalHost = createHandoffModalHost();
			const offSlot = slots.inject("conversation.session.panel.section", () => {
				const options = {
					name: "conversation.session.panel.section",
					id: SESSION_HANDOFF_SECTION_ID,
					order: 20,
					label: () => SESSION_HANDOFF_SECTION_LABEL,
					inject: (sessionId) => ({ sessionId })
				};
				return slots.register(options, (props) => guarded(SESSION_HANDOFF_SECTION_LABEL, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionPanelHandoffView, {
					...props,
					services,
					openHandoffModal: modalHost.open
				})));
			});
			return () => {
				offSlot();
				modalHost.dispose();
			};
		}
		//#endregion
		//#region src/client/file-reference.ts
		/** The registered source name; the chip's `source` routes here for serialization. */
		const FILE_REF_SOURCE = "codex-project:file";
		/** The conversation input event the composer hub listens for on a session scope. */
		const INSERT_REFERENCE_EVENT = "slash/input-insert-reference";
		/** Maximum rows this source contributes for one query (mirrors core's 20). */
		const MAX_CANDIDATES = 20;
		/** Control characters and quotes the trigger grammar cannot write back. */
		const UNREPRESENTABLE_RE = /[\u0000-\u001f\u007f-\u009f"]/u;
		/** The trailing slash that marks a directory reference for the model. */
		const DIRECTORY_SUFFIX = "/";
		/**
		* Split one trigger query into the directory being listed and the fragment
		* typed after its last separator — core's `WorkspaceFileSearch.list` protocol,
		* where a slash-bearing query IS the request to descend.
		* @param query - path text following `@` or `@"`.
		*/
		function splitQuery(query) {
			const normalized = query.replaceAll("\\", "/");
			const slash = normalized.lastIndexOf("/");
			if (slash < 0) return {
				directory: "",
				fragment: normalized
			};
			return {
				directory: normalized.slice(0, slash + 1),
				fragment: normalized.slice(slash + 1)
			};
		}
		/**
		* Render one destination as trigger text, following core's `formatFileMention`
		* grammar: a directory keeps its trailing slash open so the next query can
		* descend another level, and a path containing whitespace is quoted. Control
		* characters and quotes cannot be written back at all.
		* @param path - absolute path, separators normalized to `/`.
		* @param isDirectory - whether the destination is a directory.
		* @param quoted - retain an explicitly opened quote even when unnecessary.
		* @returns the insertion text, or undefined when the grammar cannot represent it.
		*/
		function formatProjectMention(path, isDirectory, quoted = false) {
			const withSlash = isDirectory ? `${normalize(path)}/` : path;
			if (UNREPRESENTABLE_RE.test(withSlash)) return void 0;
			if (!quoted && !/\s/u.test(withSlash)) return `@${withSlash}`;
			return isDirectory ? `@"${withSlash}` : `@"${withSlash}"`;
		}
		/** Normalize one absolute path to forward slashes, dropping trailing separators. */
		function normalize(path) {
			return path.replaceAll("\\", "/").replace(/\/+$/, "");
		}
		/** Whether `path` sits inside (or equals) `root`, per the platform's case convention. */
		function isUnder(root, path) {
			const parent = normalize(root);
			const child = normalize(path);
			if (samePath(parent, child)) return true;
			const prefix = `${parent}/`;
			return child.length > prefix.length && samePath(child.slice(0, prefix.length), prefix);
		}
		/** The root an absolute path belongs to, or undefined when it escapes the project. */
		function rootFor(roots, path) {
			return [roots.main, ...roots.dirs].find((root) => isUnder(root, path));
		}
		/**
		* Resolve the directory a query names against the project roots. A query is
		* absolute once a drill wrote one back; a hand-typed query is relative and
		* resolves under the main root. Paths that leave the project — after `..` is
		* folded — yield undefined: the host refuses them anyway, and this source
		* simply offers nothing.
		* @param roots - the project roots.
		* @param directory - the query's directory part (empty at the project root).
		*/
		function resolveQueryDirectory(roots, directory) {
			const text = directory.replaceAll("\\", "/");
			if (text === "") return normalize(roots.main);
			const resolved = normalize(resolvePath(normalize(roots.main), text));
			return rootFor(roots, resolved) === void 0 ? void 0 : resolved;
		}
		/** The display name of one project root; the main root is marked as such. */
		function rootLabel(root, roots) {
			return samePath(root, roots.main) ? `${basename(root)} (主)` : basename(root);
		}
		/**
		* The breadcrumb of a drilled listing: one step from the containing root down
		* to the directory being listed. Only a drill produces one — a path the user
		* typed carries its own context in the draft, while a drill replaced the text
		* they were reading and owes them the way back (core's `crumbsFor` rule).
		* @param roots - the project roots.
		* @param query - the live trigger query.
		* @param quoted - whether the active token is an open quoted path.
		* @param drilled - whether a drill pick, rather than typing, produced the query.
		* @returns the crumbs, or undefined when this listing needs no header.
		*/
		function crumbsFor(roots, query, quoted, drilled) {
			if (!drilled) return void 0;
			const { directory } = splitQuery(query);
			if (directory === "") return void 0;
			const target = resolveQueryDirectory(roots, directory);
			if (target === void 0) return void 0;
			const root = rootFor(roots, target);
			if (root === void 0) return void 0;
			const rootPath = normalize(root);
			const rootMention = formatProjectMention(rootPath, true, quoted);
			if (rootMention === void 0) return void 0;
			const crumbs = [{
				label: rootLabel(root, roots),
				value: encodeValue({
					kind: "dir",
					path: rootPath,
					mention: rootMention
				})
			}];
			const segments = relativePath(rootPath, target).split("/").filter((segment) => segment !== "" && segment !== "." && segment !== "..");
			for (const [index, segment] of segments.entries()) {
				const path = `${rootPath}/${segments.slice(0, index + 1).join("/")}`;
				const mention = formatProjectMention(path, true, quoted);
				if (mention === void 0) return void 0;
				crumbs.push({
					label: segment,
					value: encodeValue({
						kind: "dir",
						path,
						mention
					}),
					...index === segments.length - 1 ? { current: true } : {}
				});
			}
			return crumbs;
		}
		/** Encode one row's payload as its opaque candidate value. */
		function encodeValue(value) {
			return JSON.stringify(value);
		}
		/** Decode one row's payload, tolerating rows this source did not produce. */
		function decodeValue(value) {
			if (value === void 0) return void 0;
			try {
				const parsed = JSON.parse(value);
				if (parsed.kind !== "dir" && parsed.kind !== "file") return void 0;
				if (typeof parsed.path !== "string" || typeof parsed.mention !== "string") return void 0;
				return {
					kind: parsed.kind,
					path: parsed.path,
					mention: parsed.mention
				};
			} catch {
				return;
			}
		}
		/** Rank one entry name against a fragment; `undefined` drops the row. */
		function score(name, fragment) {
			if (fragment === "") return 0;
			const needle = fragment.toLowerCase();
			const target = name.toLowerCase();
			if (target === needle) return 400;
			if (target.startsWith(needle)) return 300;
			if (target.includes(needle)) return 200;
		}
		/** Order two level rows: score, then directories first, then name. */
		function compareRows(a, b) {
			return b.score - a.score || Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name);
		}
		/**
		* Build the project `@` source: one directory level at a time over the session
		* project's main root plus every shared additional dir, with drill-down
		* descent and breadcrumbs — the multi-root answer to core's cwd-rooted
		* `@files`.
		*
		* The source serves the session that opened the menu and nothing else: its
		* roots are the project anchored at that session's cwd, resolved exactly like
		* the 项目文件夹 tab (`/project` + `/list`, fenced to the project). When no
		* project anchors the cwd, the source contributes nothing — like core
		* discovery, an unanchored session sees no project files.
		* @param api - the project API.
		* @param deps - optional source dependencies (a session→cwd projection).
		*/
		function createFileReferenceSource(api, deps = {}) {
			const refDeps = {
				api: {
					project: async (cwd) => api?.project(cwd) ?? null,
					listDir: async (cwd, path) => {
						return await api?.listDir(cwd, path) ?? {
							path,
							entries: [],
							truncated: false
						};
					}
				},
				...deps.cwdFor === void 0 ? {} : { cwdFor: deps.cwdFor }
			};
			/** Per-session root cache; `header` is synchronous and reads it. */
			const rootsBySession = /* @__PURE__ */ new Map();
			/**
			* Resolve one session's project roots, or undefined when the session cwd is
			* still cold or no record anchors it.
			*/
			const rootsFor = async (sessionId) => {
				const cached = rootsBySession.get(sessionId);
				if (cached !== void 0) return cached;
				const cwd = refDeps.cwdFor?.(sessionId);
				if (cwd === void 0 || cwd === "") return void 0;
				let project = null;
				try {
					project = await refDeps.api.project(cwd);
				} catch {
					return;
				}
				if (project === null) return void 0;
				const roots = {
					cwd,
					main: project.path ?? normalize(cwd),
					dirs: project.dirs ?? []
				};
				rootsBySession.set(sessionId, roots);
				return roots;
			};
			/** The project's own roots, main first — the entry points core never reaches. */
			const rootRows = (roots, fragment) => {
				const labeled = [{
					root: roots.main,
					label: rootLabel(roots.main, roots)
				}, ...roots.dirs.map((dir) => ({
					root: dir,
					label: basename(dir)
				}))];
				const rows = [];
				for (const row of labeled) {
					if (fragment !== "" && !row.label.toLowerCase().includes(fragment.toLowerCase())) continue;
					const path = normalize(row.root);
					const mention = formatProjectMention(path, true);
					if (mention === void 0) continue;
					rows.push({
						name: `${row.label}/`,
						icon: "folder",
						section: "项目文件夹",
						value: encodeValue({
							kind: "dir",
							path,
							mention
						}),
						drill: true
					});
				}
				return rows.slice(0, MAX_CANDIDATES);
			};
			/** The location shown under a row: its parent, relative to the containing root. */
			function rowLocation(root, path) {
				const relative = relativePath(root, path);
				const slash = relative.lastIndexOf("/");
				return slash < 0 ? "" : relative.slice(0, slash);
			}
			/** One directory level, ranked and capped. */
			const levelRows = async (roots, directory, fragment) => {
				if (rootFor(roots, directory) === void 0) return [];
				let entries;
				try {
					entries = (await refDeps.api.listDir(roots.cwd, directory)).entries;
				} catch {
					return [];
				}
				return entries.filter((entry) => !entry.hidden).map((entry) => ({
					entry,
					score: score(entry.name, fragment)
				})).filter((row) => row.score !== void 0).sort((left, right) => compareRows({
					name: left.entry.name,
					isDir: left.entry.isDir,
					score: left.score
				}, {
					name: right.entry.name,
					isDir: right.entry.isDir,
					score: right.score
				})).slice(0, MAX_CANDIDATES).flatMap((row) => {
					const path = normalize(row.entry.path);
					const mention = formatProjectMention(path, row.entry.isDir);
					if (mention === void 0) return [];
					const location = rowLocation(normalize(rootFor(roots, path) ?? roots.main), path);
					return [{
						name: row.entry.isDir ? `${row.entry.name}/` : row.entry.name,
						...location === "" ? {} : { description: location },
						icon: row.entry.isDir ? "folder" : "file",
						section: "项目文件夹",
						value: encodeValue({
							kind: row.entry.isDir ? "dir" : "file",
							path,
							mention
						}),
						...row.entry.isDir ? { drill: true } : {}
					}];
				});
			};
			return {
				trigger: "@",
				name: FILE_REF_SOURCE,
				order: 10,
				async candidates(session, req) {
					const roots = await rootsFor(session.sessionId);
					if (roots === void 0 || req.signal.aborted) return [];
					const { directory, fragment } = splitQuery(req.query);
					if (directory === "") return rootRows(roots, fragment);
					const resolved = resolveQueryDirectory(roots, directory);
					if (resolved === void 0) return [];
					return levelRows(roots, resolved, fragment);
				},
				header(session, req) {
					const cached = rootsBySession.get(session.sessionId);
					if (cached === void 0) return void 0;
					return crumbsFor(cached, req.query, req.quoted === true, req.drilled);
				},
				onPick(pick) {
					const value = decodeValue(pick.candidate.value);
					if (value === void 0) return void 0;
					if (value.kind === "dir" && pick.action === "drill") return {
						text: value.mention,
						continue: true
					};
					const isDirectory = value.kind === "dir";
					return { insert: {
						source: FILE_REF_SOURCE,
						ref: isDirectory ? `${value.path}${DIRECTORY_SUFFIX}` : value.path,
						label: isDirectory ? `${basename(value.path)}/` : basename(value.path),
						appearance: isDirectory ? "folder" : "file",
						clipboardText: value.path
					} };
				},
				codec: {
					clipboardText: (ref) => ref,
					serialize: (ref) => Promise.resolve(`\`${ref}\``)
				}
			};
		}
		/**
		* The composer's TRUE detect end: the offset (in DETECT coordinates) at which a
		* new reference chip should be appended. The composer's `slash/input-insert-reference`
		* span is expressed in detect coordinates, where each existing chip counts as one
		* U+FFFC — but the public InputState exposes only the CLIPBOARD draft, where a chip
		* expands to its (long) clipboard text. Plain text/gaps/newlines count 1:1 in both
		* planes, so the detect end is exactly the clipboard length minus one per extra
		* char each chip contributes (`occ.length − 1`). Computing this fresh before EVERY
		* insert lets multiple genuine chips stack (see insertFileReference).
		* @param draft - the clipboard draft text (`state.draft`).
		* @param occurrences - the chip occurrences in clipboard coordinates (`state.occurrences`).
		* @returns the detect length (== the correct collapsed insert offset for a new chip).
		*/
		function detectEnd(draft, occurrences) {
			let over = 0;
			for (const occurrence of occurrences) over += Math.max(0, occurrence.length - 1);
			return Math.max(0, draft.length - over);
		}
		/**
		* Inject one file/directory reference chip into the session composer draft as a
		* GENUINE dsh reference chip (the same chip the native `@` picker makes). Each
		* call appends ONE chip at the composer's current DETECT end; re-reading the
		* input state fresh every call lets several references stack into one composer
		* (each chip keeps its own address, exactly like N user-typed `@` tokens).
		*
		* Directories carry the trailing slash the harness prompt reads as "list it when
		* its contents matter". Degrades to a logged no-op when the conversation service,
		* session scope, or input shell is unavailable.
		* @param ctx - the client runtime context.
		* @param scope - the target session.
		* @param path - absolute path of the referenced file or directory.
		* @param options - `isDirectory` marks a directory reference.
		*/
		function insertFileReference(ctx, scope, path, options = {}) {
			try {
				const actx = ctx.sessions?.scope(scope.sessionId);
				if (actx === void 0) return;
				const conversation = ctx.get?.("conversation");
				if (conversation === void 0) return;
				const input = conversation.input?.for(actx);
				if (input === void 0) return;
				const state = input.state.getSnapshot();
				const end = detectEnd(state.draft, state.occurrences ?? []);
				const span = {
					start: end,
					end,
					draftRev: state.draftRev
				};
				const isDirectory = options.isDirectory === true;
				const reference = {
					source: FILE_REF_SOURCE,
					ref: isDirectory ? `${normalize(path)}${DIRECTORY_SUFFIX}` : path,
					label: isDirectory ? `${basename(path)}/` : basename(path),
					...isDirectory ? { appearance: "folder" } : { appearance: "file" },
					clipboardText: path
				};
				actx.emit(INSERT_REFERENCE_EVENT, {
					reference,
					span
				});
			} catch (error) {
				console.warn("[dsh-workplace-pro] file reference insert failed:", error);
			}
		}
		//#endregion
		//#region src/client/relevant-mutation.ts
		/** Detect controls added or removed inside a replacement subtree, including a portal. */
		function touchesControl(change, selector) {
			if (change.target instanceof Element && change.target.closest(selector)) return true;
			return [...change.addedNodes, ...change.removedNodes].some((node) => node instanceof Element && (node.matches(selector) || node.querySelector(selector) !== null));
		}
		//#endregion
		//#region src/client/context.ts
		/**
		* The record id of one workspace row, tolerating both wire spellings.
		*
		* Host routes key their writes on this id (`PUT /dirs { workspaceId, dirs }`);
		* sending `undefined` makes the host reject the body with 400 rather than say
		* which field is missing, so every reader goes through here instead of touching
		* one spelling directly.
		*/
		function workspaceRecordId(workspace) {
			const id = workspace?.workspaceId ?? workspace?.id;
			return typeof id === "string" && id !== "" ? id : void 0;
		}
		//#endregion
		//#region src/client/project-orchestration-settings.tsx
		let nextRuleUid = 1;
		function createUid() {
			return `rule-${nextRuleUid++}`;
		}
		const legacyLabels = {
			longTask: "长任务",
			coding: "编程",
			quickReview: "快速复核"
		};
		function routesToRows(routes) {
			return Object.entries(routes ?? {}).map(([scenario, route]) => ({
				uid: createUid(),
				scenario: legacyLabels[scenario] ?? scenario,
				dispatchMode: route.dispatchMode === "subagent" ? "subagent" : "session",
				provider: route.provider,
				model: route.model,
				reasoningEffort: route.reasoningEffort ?? ""
			}));
		}
		/** 开关统一走宿主原生 Switch（§2.4.4 插件级要求），不再自绘轨道。 */
		function SwitchControl({ checked, disabled, label, onChange }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Switch, {
				checked,
				disabled,
				label,
				onChange
			});
		}
		function ProjectOrchestrationSettings({ api, workspace }) {
			const [snapshot, setSnapshot] = (0, react.useState)();
			const [folder, setFolder] = (0, react.useState)("");
			const [error, setError] = (0, react.useState)("");
			const [retry, setRetry] = (0, react.useState)(0);
			const [saving, setSaving] = (0, react.useState)(false);
			const { workspaceId } = workspace;
			(0, react.useEffect)(() => {
				let active = true;
				let previous = "";
				try {
					previous = localStorage.getItem(projectFolderStorageKey(workspaceId)) ?? "";
				} catch {}
				api.read(workspaceId, previous, true).then((value) => {
					if (!active) return;
					const projects = value.folders.filter((project) => !project.missing);
					setFolder(projects.some((project) => project.folder === previous) ? previous : projects.length === 1 ? projects[0].folder : "");
					setSnapshot(value);
				}, (reason) => {
					if (active) setError(reason instanceof Error ? reason.message : String(reason));
				});
				return () => {
					active = false;
				};
			}, [
				api,
				workspaceId,
				retry
			]);
			const projects = snapshot?.folders.filter((project) => !project.missing) ?? [];
			const project = projects.find((project) => project.folder === folder);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dsh-wp-orchestration dsh-wp-settings-stack",
				"aria-label": "主会话编排策略",
				children: [
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-panel-error",
						role: "alert",
						children: [error, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "button",
							variant: "ghost",
							size: "sm",
							onClick: () => {
								setError("");
								setRetry((value) => value + 1);
							},
							children: "重试"
						})]
					}),
					!snapshot && !error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-settings-card",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-dialog-hint",
							role: "status",
							children: "正在读取项目编排策略…"
						})
					}),
					snapshot && projects.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-settings-card",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-settings-empty-inline",
							children: "请在「项目与目录」设置项目模式，或在工作区总览登记项目。"
						})
					}),
					projects.length > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dsh-wp-settings-group",
						"aria-label": "配置项目",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-settings-group-head",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: "配置项目" })
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-settings-card",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-wp-settings-row",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-settings-row-copy",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-settings-row-label",
										children: "当前项目"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-settings-row-desc",
										children: "编排策略与分流规则按项目独立保存。"
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "dsh-wp-settings-control-fit",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
										"aria-label": "配置项目",
										className: "dsh-wp-board-select",
										listClassName: "dsh-wp-board-options",
										value: folder,
										disabled: saving,
										onChange: (event) => setFolder(event.target.value),
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: "",
											children: "选择项目"
										}), projects.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: item.folder,
											children: item.folder === "." ? workspace.title : item.folder
										}, item.folder))]
									})
								})]
							})
						})]
					}),
					project && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PolicyForm, {
						project,
						api,
						workspaceId,
						models: snapshot?.models ?? [],
						saving,
						setSaving
					}, project.projectId ?? project.folder)
				]
			});
		}
		function projectPolicy(project) {
			return {
				leadMode: project.leadMode ?? "work",
				confirmBeforeDispatch: project.confirmBeforeDispatch ?? true,
				autoCallback: project.autoCallback ?? true,
				defaultRoutes: project.defaultRoutes
			};
		}
		function PolicyForm({ project, api, workspaceId, models, saving, setSaving }) {
			const [saved, setSaved] = (0, react.useState)(() => projectPolicy(project));
			const [leadMode, setLeadMode] = (0, react.useState)(saved.leadMode);
			const [confirmBeforeDispatch, setConfirmBeforeDispatch] = (0, react.useState)(saved.confirmBeforeDispatch);
			const [autoCallback, setAutoCallback] = (0, react.useState)(saved.autoCallback);
			const [rows, setRows] = (0, react.useState)(() => routesToRows(saved.defaultRoutes));
			const [dirty, setDirty] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)("");
			const [status, setStatus] = (0, react.useState)("");
			const providerMap = /* @__PURE__ */ new Map();
			for (const item of models) {
				let group = providerMap.get(item.provider);
				if (!group) {
					group = {
						id: item.provider,
						label: item.providerLabel ?? item.provider,
						models: []
					};
					providerMap.set(item.provider, group);
				}
				group.models.push(item);
			}
			const providers = [...providerMap.values()];
			const markDirty = () => {
				setDirty(true);
				setStatus("");
				setError("");
			};
			const updateRow = (uid, patch) => {
				setRows((current) => current.map((row) => row.uid === uid ? {
					...row,
					...patch
				} : row));
				markDirty();
			};
			const changeProvider = (uid, nextProvider) => {
				const firstModel = providerMap.get(nextProvider)?.models[0];
				updateRow(uid, {
					provider: nextProvider,
					model: firstModel?.model ?? "",
					reasoningEffort: ""
				});
			};
			const changeModel = (uid, currentRow, nextModel) => {
				const validEffort = (providerMap.get(currentRow.provider)?.models.find((item) => item.model === nextModel))?.efforts?.some((item) => item.id === currentRow.reasoningEffort) ? currentRow.reasoningEffort : "";
				updateRow(uid, {
					model: nextModel,
					reasoningEffort: validEffort
				});
			};
			const addRule = () => {
				const firstGroup = providers[0];
				const firstModel = firstGroup?.models[0];
				setRows((current) => [...current, {
					uid: createUid(),
					scenario: "",
					dispatchMode: "session",
					provider: firstGroup?.id ?? "",
					model: firstModel?.model ?? "",
					reasoningEffort: ""
				}]);
				markDirty();
			};
			const removeRule = (uid) => {
				setRows((current) => current.filter((row) => row.uid !== uid));
				markDirty();
			};
			const save = async (event) => {
				event.preventDefault();
				if (saving) return;
				setError("");
				setStatus("");
				const builtRoutes = {};
				for (const row of rows) {
					const scenario = row.scenario.trim();
					const provider = row.provider.trim();
					const model = row.model.trim();
					const reasoningEffort = row.reasoningEffort.trim() || void 0;
					if (!scenario) {
						setError("请为每条自定义规则填写场景名称（例如：债权审查、法条快查）。");
						return;
					}
					if (Object.hasOwn(builtRoutes, scenario)) {
						setError(`场景名称「${scenario}」重复，请修改后再保存。`);
						return;
					}
					if (!provider || !model) {
						setError(`场景「${scenario}」需要选择执行器与模型。`);
						return;
					}
					builtRoutes[scenario] = {
						provider,
						model,
						dispatchMode: row.dispatchMode,
						...reasoningEffort ? { reasoningEffort } : {}
					};
				}
				setSaving(true);
				try {
					if (!(await api.read(workspaceId, project.folder, false)).folders.find((item) => item.folder === project.folder && item.projectId === project.projectId && !item.missing)) throw new Error("项目目录已变更，请重新打开管理工作区。");
					const result = await api.change(workspaceId, project.path, {
						action: "configure-orchestration",
						leadMode,
						confirmBeforeDispatch,
						autoCallback,
						defaultRoutes: Object.keys(builtRoutes).length > 0 ? builtRoutes : null
					});
					if (!result.orchestration) throw new Error("未收到服务器保存的编排策略");
					setSaved(result.orchestration);
					setLeadMode(result.orchestration.leadMode);
					setConfirmBeforeDispatch(result.orchestration.confirmBeforeDispatch);
					setAutoCallback(result.orchestration.autoCallback);
					setRows(routesToRows(result.orchestration.defaultRoutes));
					setDirty(false);
					setStatus("已保存编排策略");
				} catch (reason) {
					setError(reason instanceof Error ? reason.message : String(reason));
				} finally {
					setSaving(false);
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: "dsh-wp-settings-stack dsh-wp-orchestration-form",
				"aria-label": "主会话编排策略",
				"aria-busy": saving,
				onSubmit: save,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dsh-wp-settings-group",
						"aria-label": "主会话编排",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-settings-group-head",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: "主会话编排" })
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-settings-card",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-settings-row",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dsh-wp-settings-row-copy",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsh-wp-settings-row-label",
											children: "主会话模式"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsh-wp-settings-row-desc",
											children: "随时可在对话中用 /work 与 /lead 切换。"
										})]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dsh-wp-segmented",
										role: "group",
										"aria-label": "主会话模式",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "dsh-wp-segmented-item",
											"aria-pressed": leadMode === "work",
											disabled: saving,
											onClick: () => {
												setLeadMode("work");
												markDirty();
											},
											children: "一般工作 (/work)"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "dsh-wp-segmented-item",
											"aria-pressed": leadMode === "lead",
											disabled: saving,
											onClick: () => {
												setLeadMode("lead");
												markDirty();
											},
											children: "任务拆解 (/lead)"
										})]
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: "dsh-wp-settings-divider" }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-settings-row",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dsh-wp-settings-row-copy",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsh-wp-settings-row-label",
											children: "派发前确认"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsh-wp-settings-row-desc",
											children: "主会话通过工具或协议发起交办、派遣子代理时，由宿主逐次确认。"
										})]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SwitchControl, {
										checked: confirmBeforeDispatch,
										disabled: saving,
										label: "派发前确认",
										onChange: (next) => {
											setConfirmBeforeDispatch(next);
											markDirty();
										}
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: "dsh-wp-settings-divider" }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-settings-row",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dsh-wp-settings-row-copy",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsh-wp-settings-row-label",
											children: "独立会话自动回流"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dsh-wp-settings-row-desc",
											children: "被派发会话完成后自动汇总结论与产出文件回主会话。"
										})]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SwitchControl, {
										checked: autoCallback,
										disabled: saving,
										label: "独立会话自动回流",
										onChange: (next) => {
											setAutoCallback(next);
											markDirty();
										}
									})]
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dsh-wp-settings-group",
						"aria-label": "分流规则",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-settings-group-head",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: "分流规则" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								type: "button",
								variant: "outline",
								size: "sm",
								disabled: saving || rows.length >= 20,
								onClick: addRule,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconPlusOutlineRegular, { size: 14 }), " 添加规则"]
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-settings-card",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-wp-orchestration-builtin",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-settings-row-label",
									children: "内置分流规则（默认生效）"
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "dsh-wp-settings-row-desc",
									children: [
										"产出正式文件、耗时长或需多轮追问默认走",
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "独立会话" }),
										"；一次性短平快检索或核对可走",
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "子代理" }),
										"；支持 ",
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: "+codex" }),
										" / ",
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: "+agy" }),
										" / ",
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: "+wb" }),
										" 快捷指定。自定义规则优先于内置规则。"
									]
								})]
							}), rows.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsh-wp-orchestration-rule-list",
								children: rows.map((row, index) => {
									const providerOptions = providers.some((p) => p.id === row.provider) || !row.provider ? providers : [{
										id: row.provider,
										label: row.provider,
										models: []
									}, ...providers];
									const groupModels = providerMap.get(row.provider)?.models ?? [];
									const modelOptions = groupModels.some((m) => m.model === row.model) || !row.model ? groupModels : [{
										provider: row.provider,
										model: row.model,
										label: row.model
									}, ...groupModels];
									const selectedModel = groupModels.find((m) => m.model === row.model);
									const efforts = selectedModel?.efforts ?? [];
									const hasEfforts = efforts.length > 0;
									const defaultEffortLabel = selectedModel?.defaultEffort ? efforts.find((e) => e.id === selectedModel.defaultEffort)?.name ?? selectedModel.defaultEffort : void 0;
									return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
										className: "dsh-wp-orchestration-rule-card",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-wp-orchestration-rule-head",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												type: "text",
												className: "dsh-wp-orchestration-scenario",
												"aria-label": `规则 ${index + 1} 场景名称`,
												placeholder: "场景名称，如：债权审查、法条快查、代码开发",
												maxLength: 40,
												disabled: saving,
												value: row.scenario,
												onChange: (event) => updateRow(row.uid, { scenario: event.target.value })
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-wp-icon-btn",
												"aria-label": `删除规则 ${row.scenario || index + 1}`,
												title: "删除此规则",
												disabled: saving,
												onClick: () => removeRule(row.uid),
												children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconTrashOutlineRegular, { size: 14 })
											})]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-wp-orchestration-rule-grid",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-wp-board-field",
													children: ["执行方式", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
														"aria-label": `${row.scenario || `规则 ${index + 1}`}执行方式`,
														className: "dsh-wp-board-select",
														listClassName: "dsh-wp-board-options",
														value: row.dispatchMode,
														disabled: saving,
														onChange: (event) => updateRow(row.uid, { dispatchMode: event.target.value }),
														children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
															value: "session",
															children: "独立会话"
														}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
															value: "subagent",
															children: "子代理"
														})]
													})]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-wp-board-field",
													children: ["执行器", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
														"aria-label": `${row.scenario || `规则 ${index + 1}`}执行器`,
														className: "dsh-wp-board-select",
														listClassName: "dsh-wp-board-options",
														value: row.provider,
														disabled: saving || providerOptions.length === 0,
														onChange: (event) => changeProvider(row.uid, event.target.value),
														children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
															value: "",
															children: providerOptions.length ? "选择执行器" : "暂无可用执行器"
														}), providerOptions.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
															value: item.id,
															children: item.label
														}, item.id))]
													})]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-wp-board-field",
													children: ["模型", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
														"aria-label": `${row.scenario || `规则 ${index + 1}`}模型`,
														className: "dsh-wp-board-select",
														listClassName: "dsh-wp-board-options",
														value: row.model,
														disabled: saving || !row.provider || modelOptions.length === 0,
														onChange: (event) => changeModel(row.uid, row, event.target.value),
														children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
															value: "",
															children: row.provider ? "选择模型" : "先选执行器"
														}), modelOptions.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
															value: item.model,
															children: item.label
														}, item.model))]
													})]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-wp-board-field",
													children: ["思考强度", /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Select, {
														"aria-label": `${row.scenario || `规则 ${index + 1}`}思考强度`,
														className: "dsh-wp-board-select",
														listClassName: "dsh-wp-board-options",
														value: hasEfforts ? row.reasoningEffort : "",
														disabled: saving || !hasEfforts,
														onChange: (event) => updateRow(row.uid, { reasoningEffort: event.target.value }),
														children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
															value: "",
															children: hasEfforts ? defaultEffortLabel ? `自动（默认：${defaultEffortLabel}）` : "自动（模型默认）" : "模型不支持"
														}), efforts.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
															value: item.id,
															children: item.name
														}, item.id))]
													})]
												})
											]
										})]
									}, row.uid);
								})
							})]
						})]
					}),
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-panel-error",
						role: "alert",
						children: error
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-settings-footer",
						children: [status && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-wp-dialog-hint",
							role: "status",
							children: status
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
							type: "submit",
							variant: "primary",
							disabled: saving || !dirty,
							children: saving ? "正在保存…" : "保存编排策略"
						})]
					})
				]
			});
		}
		//#endregion
		//#region src/client/folder-picker.tsx
		/**
		* FolderPicker — the in-page 选择目录 browser inside the 管理工作区 dialog.
		*
		* It replaces the OS-native folder dialog for 添加附加目录: native dialogs
		* spawned by the background dsh web process (windowsHide) never grab the
		* foreground, so they open behind the browser — and passing the browser window
		* as an owner breaks the dialog entirely. An in-page browser is always on top
		* of the GUI and has focus by construction.
		*
		* UX: start at the workspace's own path; show its subdirectories; clicking a
		* directory descends; up/home ascends to the drive roots; a PATH INPUT accepts
		* native (`C:\`, `C:/Users/...`) and Git-Bash Linux-style (`/c`, `/d`,
		* `/c/Users/...`) paths and jumps there (on Win10 typing `/c` / `/d` goes to a
		* drive root). The user selects the CURRENT directory as the additional
		* writable dir.
		*
		* Data comes from the plugin's own unbounded (loopback, read-only) pick-browse
		* host feed, so it needs no DSH directory-picker backend.
		* @module dsh-workplace-pro/client/folder-picker
		*/
		//#endregion
		//#region src/client/workspace-dialog.tsx
		/**
		* The 管理工作区 dialog: the unified workspace-configuration surface of
		* dsh-workplace-pro (merged 2026-10).
		*
		* 项目与目录管理项目模式和附加可写目录，规则与技能承接工作区配置，
		* 编排与执行器管理项目策略及工作区专家模板。
		*
		* 模块开关位于插件设置页。停用模块的 tab 显示提示，已保存的数据保留。
		*
		* Face: the plugin's own popup (rendered into `document.body`, closed by
		* Escape / outside click / the close button). The profile panels keep their
		* own overlay dialogs (子代理编辑 / 注入预览) on top of this one.
		* @module dsh-workplace-pro/client/workspace-dialog
		*/
		const TAB_DEFS = [
			{
				id: "dirs",
				label: "项目与目录"
			},
			{
				id: "rules",
				label: "规则与技能"
			},
			{
				id: "orchestration",
				label: "编排与多智能体"
			}
		];
		const FEATURE_LABEL = {
			profile: "工作区配置",
			multiProject: "项目工作台"
		};
		/**
		* The manage-dialog body.
		* @param props - the workspace, the dirs API, the workspaces service, the profile bridge, and the close callback.
		*/
		function WorkspaceDialog(props) {
			const { workspace, api, workspaces, profile, onClose } = props;
			const workspaceId = workspaceRecordId(workspace);
			const [tab, setTab] = (0, react.useState)("dirs");
			const [projectModeRevision, setProjectModeRevision] = (0, react.useState)(0);
			const [orchestrationVisited, setOrchestrationVisited] = (0, react.useState)(false);
			const [features, setFeatures] = (0, react.useState)(null);
			const closeButton = (0, react.useRef)(null);
			const tabsWrapRef = (0, react.useRef)(null);
			const [tabIndicator, setTabIndicator] = (0, react.useState)(void 0);
			(0, react.useEffect)(() => {
				closeButton.current?.focus({ preventScroll: true });
			}, []);
			(0, react.useLayoutEffect)(() => {
				const host = tabsWrapRef.current;
				if (!host) return;
				const measure = (animated) => {
					const list = host.querySelector("[role=\"tablist\"]");
					const active = host.querySelector("[role=\"tab\"][aria-selected=\"true\"]");
					if (!list || !active || active.offsetWidth === 0) {
						setTabIndicator(void 0);
						return;
					}
					const hostRect = host.getBoundingClientRect();
					const activeRect = active.getBoundingClientRect();
					const left = activeRect.left - hostRect.left;
					const width = activeRect.width;
					setTabIndicator((prev) => {
						if (prev && Math.abs(prev.left - left) < .5 && Math.abs(prev.width - width) < .5) return prev;
						return {
							left,
							width,
							animated: animated && Boolean(prev)
						};
					});
				};
				measure(true);
				if (typeof ResizeObserver === "undefined") return;
				const observer = new ResizeObserver(() => measure(false));
				observer.observe(host);
				return () => observer.disconnect();
			}, [tab]);
			const remote = (0, react.useMemo)(() => profile.getRemote(), [profile]);
			(0, react.useEffect)(() => {
				if (remote === void 0 || remote === null) return void 0;
				let alive = true;
				(async () => {
					try {
						const value = unwrap(await remote.features());
						if (alive) setFeatures({
							profile: value.profile !== false,
							multiProject: value.multiProject !== false,
							revision: value.revision ?? null
						});
					} catch {
						if (alive) setFeatures(null);
					}
				})();
				return () => {
					alive = false;
				};
			}, [remote]);
			(0, react.useEffect)(() => {
				const onKeyDown = (event) => {
					if (event.key !== "Escape") return;
					onClose();
				};
				document.addEventListener("keydown", onKeyDown);
				return () => {
					document.removeEventListener("keydown", onKeyDown);
				};
			}, [onClose]);
			/** 停用模块仍保留工作区数据，在插件设置页可以重新开启。 */
			const disabledNotice = (feature) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-dialog-empty",
				"data-dsh-workplace-feature-off": feature,
				children: [
					"「",
					FEATURE_LABEL[feature],
					"」模块已停用。可在插件 → dsh-workplace-pro 的设置页面重新开启；已保存的配置不会丢失。"
				]
			});
			const profilePanel = (controlledTab, active) => {
				if (features !== null && features.profile === false) return disabledNotice("profile");
				if (remote === void 0 || remote === null) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-dialog-empty",
					children: "Remote 通道不可用，无法读取工作区配置。"
				});
				return (0, react.createElement)(SectionBoundary, { children: (0, react.createElement)(WorkspaceCompositionSection, {
					remote,
					locale: profile.locale,
					validateRoute: (provider, model, reasoningEffort) => remote.validateRoute({
						provider,
						model,
						reasoningEffort
					}),
					fixedWorkspaceId: workspaceId,
					controlledTab,
					active
				}) });
			};
			const dirsTab = () => {
				if (features !== null && features.multiProject === false) return disabledNotice("multiProject");
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-dialog-content dsh-wp-settings-stack",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dsh-wp-settings-group",
						"aria-label": "工作区与项目模式",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-settings-group-head",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: "工作区与项目模式" })
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-settings-card",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsh-wp-primary-directory",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-root-info",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: "dsh-wp-root-label",
										children: [workspace.title, " · 主目录"]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-root-path",
										children: workspace.path
									})]
								})
							}), props.projectApi && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: "dsh-wp-settings-divider" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectDirectorySettings, {
								api: props.projectApi,
								workspace,
								onModeChanged: () => setProjectModeRevision((value) => value + 1)
							})] })]
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dsh-wp-settings-row-desc",
						children: "在侧栏的“编辑工作区”中管理文件夹。更改将在下一轮生效。"
					})]
				}) });
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-dialog-overlay",
				"data-dsh-workplace-dialog": true,
				onClick: (event) => {
					if (event.target === event.currentTarget) onClose();
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-dialog",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": `管理工作区：${workspace.title}`,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-dialog-header",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-dialog-headtext",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-dialog-title",
										children: "管理工作区"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: "dsh-wp-dialog-context",
										title: workspace.path,
										children: [
											workspace.title,
											" · ",
											workspace.path
										]
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
									ref: closeButton,
									size: "sm",
									variant: "ghost",
									onClick: onClose,
									"aria-label": "关闭",
									title: "关闭",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconCloseOutlineRegular, {})
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							ref: tabsWrapRef,
							className: "dsh-wp-dialog-tabs",
							"data-indicator": tabIndicator ? "ready" : void 0,
							children: [(0, react.createElement)(SectionTabs, {
								tabs: TAB_DEFS.map((def) => ({
									id: def.id,
									label: def.label
								})),
								activeId: tab,
								onSelect: (next) => {
									setTab(next);
									if (next === "orchestration") setOrchestrationVisited(true);
								}
							}), tabIndicator && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"aria-hidden": "true",
								className: "dsh-wp-dialog-tab-indicator",
								"data-animated": tabIndicator.animated ? "true" : void 0,
								style: {
									transform: `translateX(${tabIndicator.left}px)`,
									width: `${tabIndicator.width}px`
								}
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-dialog-body",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									role: "tabpanel",
									id: "workspace-profile-panel-dirs",
									"aria-labelledby": "workspace-profile-tab-dirs",
									hidden: tab !== "dirs",
									children: dirsTab()
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									id: tab === "orchestration" ? "workspace-profile-panel-rules" : "workspace-profile-panel-orchestration",
									hidden: true
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									role: "tabpanel",
									id: `workspace-profile-panel-${tab === "orchestration" ? "orchestration" : "rules"}`,
									"aria-labelledby": `workspace-profile-tab-${tab === "orchestration" ? "orchestration" : "rules"}`,
									hidden: tab === "dirs",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsh-wp-dialog-orchestration",
										hidden: tab !== "orchestration",
										children: orchestrationVisited && (features?.multiProject === false ? disabledNotice("multiProject") : props.projectApi ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectOrchestrationSettings, {
											api: props.projectApi,
											workspace
										}, projectModeRevision) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: "dsh-wp-dialog-empty",
											children: "项目编排服务不可用。"
										}))
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsh-wp-dialog-profile",
										children: profilePanel(tab === "orchestration" ? "subagents" : "rules", tab === "rules")
									})]
								})
							] })
						})
					]
				})
			});
		}
		/** The injected rows' labels. */
		const MENU_OPEN_DIRECTORY_LABEL = "打开本地目录";
		const MENU_MANAGE_LABEL = "管理工作区";
		/**
		* Mirror of ui-primitives' POINTER_GRACE_MS: the workspace menu closes 200ms
		* after the pointer leaves its region unless it re-enters.
		*/
		const MENU_POINTER_GRACE_MS = 200;
		/** The open workspace row: the native row whose overflow menu is open. */
		function openWorkspaceRow() {
			return document.querySelector("[class*=\"projectRow\"][class*=\"menuOpen\"]");
		}
		/** The portalled menu popup nearest to the open row (the workspace menu). */
		function workspaceMenuPopup(row) {
			const rowRect = row.getBoundingClientRect();
			let best = null;
			let bestDistance = Number.POSITIVE_INFINITY;
			for (const menu of document.querySelectorAll("[role=\"menu\"]")) {
				const rect = menu.getBoundingClientRect();
				if (rect.width === 0 && rect.height === 0) continue;
				const distance = Math.abs(rect.top - rowRect.bottom) + Math.abs(rect.left - rowRect.left);
				if (distance < bestDistance) {
					bestDistance = distance;
					best = menu;
				}
			}
			return best;
		}
		/** The workspace owning the open row (matched by display title). */
		function workspaceOfRow(row, workspaces) {
			const label = row.querySelector("[class*=\"title\"]")?.textContent?.trim();
			if (label === void 0 || label === "") return void 0;
			return workspaces.list.getSnapshot().items.find((candidate) => candidate.title === label);
		}
		/** Close the open native menu (its document-level Escape listener). */
		function closeNativeMenu() {
			document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
		}
		/**
		* Mount the 「…」 menu injection (打开本地目录 + 管理工作区) and its manage
		* dialog.
		* @param deps - the workspaces service (identity), the spaces API, and the
		*   profile bridge the dialog needs for the 配置/技能/子智能体 tabs.
		* @returns the shared dialog opener and the disposer.
		*/
		function mountWorkspaceMenuManageEntry(deps) {
			const { workspaces, api, profile } = deps;
			let dialogRoot;
			let dialogHost;
			const itemRoots = /* @__PURE__ */ new Set();
			const pendingCloses = /* @__PURE__ */ new Set();
			/**
			* The workspace menu closes on pointer-leave (`closeOnPointerLeave`): the
			* native Menu treats the portaled list and the trigger as ONE React-tree
			* region, so moving the pointer between them never arms the 200ms grace
			* close. Our injected rows render from a separate React root — the host
			* div is a root-container boundary the enter/leave simulation cannot see
			* inside — so a pointer move onto a row looks like leaving the region and
			* arms a close that never gets cancelled (the menu vanishes while
			* hovering). Fix: intercept (document capture — the common ancestor of
			* the sidebar trigger and the portaled list) every `pointerout` whose
			* relatedTarget lands inside the injected host, so the arm event never
			* reaches React's delegated listener. Visual hovers are pure CSS `:hover`,
			* so nothing visible is affected.
			*/
			let activeHost;
			const stopLeaveArm = (event) => {
				const related = event.relatedTarget;
				if (related instanceof Node && activeHost?.contains(related) === true) event.stopPropagation();
			};
			document.addEventListener("pointerout", stopLeaveArm, true);
			const closeDialog = () => {
				dialogRoot?.unmount();
				dialogRoot = void 0;
				dialogHost?.remove();
				dialogHost = void 0;
			};
			const openDialog = (workspace, returnFocus) => {
				closeDialog();
				dialogHost = document.createElement("div");
				dialogHost.dataset.dshWorkplaceDialog = "";
				document.body.appendChild(dialogHost);
				dialogRoot = (0, react_dom_client.createRoot)(dialogHost);
				dialogRoot.render((0, react.createElement)(WorkspaceDialog, {
					workspace,
					api,
					projectApi: deps.projectApi,
					workspaces,
					profile,
					onClose: () => {
						closeDialog();
						if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
					}
				}));
			};
			/** One native-cell menu row: icon + label, self-bound click. */
			const menuRow = (idAttribute, label, icon, onClick) => (0, react.createElement)("button", {
				type: "button",
				role: "menuitem",
				[idAttribute]: "",
				className: "dsh-wp-menu-item",
				onClick: (event) => {
					event.stopPropagation();
					onClick();
				}
			}, (0, react.createElement)(react.Fragment, null, (0, react.createElement)("span", { className: "dsh-wp-menu-icon" }, icon), (0, react.createElement)("span", { className: "dsh-wp-menu-label" }, label)));
			const ensure = () => {
				if (typeof document === "undefined") return;
				const row = openWorkspaceRow();
				if (row === null) return;
				const menu = workspaceMenuPopup(row);
				if (menu === null) return;
				if (menu.querySelector("[data-dsh-workplace-menu-actions]") !== null) return;
				const viewport = menu.querySelector("[role=\"presentation\"]") ?? menu;
				const wrapper = row.querySelector("button")?.parentElement ?? void 0;
				const host = document.createElement("div");
				host.dataset.dshWorkplaceMenuActions = "";
				const root = (0, react_dom_client.createRoot)(host);
				itemRoots.add(root);
				(0, react_dom.flushSync)(() => {
					root.render((0, react.createElement)(react.Fragment, null, menuRow("data-dsh-workplace-menu-open-directory", MENU_OPEN_DIRECTORY_LABEL, (0, react.createElement)(_deepseek_ai_dsh_client_ui_primitives_client.IconFolderOpenOutlineRegular, { size: 14 }), () => {
						const workspace = workspaceOfRow(row, workspaces);
						if (workspace === void 0) return;
						closeNativeMenu();
						api.openPath(workspace.path).catch((error) => {
							console.error("[dsh-workplace-pro] open path failed:", error);
						});
					}), menuRow("data-dsh-workplace-menu-manage", MENU_MANAGE_LABEL, (0, react.createElement)(_deepseek_ai_dsh_client_ui_primitives_client.IconSettingsOutlineRegular, { size: 14 }), () => {
						const workspace = workspaceOfRow(row, workspaces);
						if (workspace === void 0) return;
						closeNativeMenu();
						openDialog(workspace);
					})));
				});
				viewport.appendChild(host);
				activeHost = host;
				const scheduleMenuClose = () => {
					const timer = setTimeout(() => {
						pendingCloses.delete(timer);
						if (menu.isConnected) closeNativeMenu();
					}, MENU_POINTER_GRACE_MS);
					pendingCloses.add(timer);
				};
				const onItemLeave = (event) => {
					const related = event.relatedTarget;
					if (related instanceof Node && (menu.contains(related) || wrapper?.contains(related) === true)) return;
					scheduleMenuClose();
				};
				const onItemEnter = () => {
					for (const timer of pendingCloses) clearTimeout(timer);
					pendingCloses.clear();
				};
				host.addEventListener("pointerout", onItemLeave);
				host.addEventListener("pointerover", onItemEnter);
				console.log("[dsh-workplace-pro] 打开本地目录/管理工作区 items injected into workspace menu");
			};
			const startWaitObserver = () => {
				if (document.body === null) {
					document.addEventListener("DOMContentLoaded", startWaitObserver, { once: true });
					return;
				}
				observer.observe(document.body, {
					childList: true,
					subtree: true
				});
				ensure();
			};
			const observer = new MutationObserver((changes) => {
				if (changes.some((change) => touchesControl(change, "[role=\"menu\"], [class*=\"projectRow\"][class*=\"menuOpen\"]"))) ensure();
			});
			startWaitObserver();
			const dispose = () => {
				observer.disconnect();
				document.removeEventListener("pointerout", stopLeaveArm, true);
				closeDialog();
				for (const root of itemRoots) root.unmount();
				itemRoots.clear();
				for (const timer of pendingCloses) clearTimeout(timer);
				pendingCloses.clear();
			};
			return {
				openDialog,
				dispose
			};
		}
		/** The menu row that opens the project tree. */
		const OPEN_PROJECT_ID = "open-project";
		/**
		* The injected control: one `⋯` button whose dropdown lists the project entries.
		* @param props.openProject - opens the project file tree in this Session's column.
		*/
		function FilesEntry(props) {
			const { openProject } = props;
			const [open, setOpen] = (0, react.useState)(false);
			const select = (0, react.useCallback)((id) => {
				setOpen(false);
				if (id === OPEN_PROJECT_ID) openProject();
			}, [openProject]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Menu, {
				open,
				anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dsh-wp-files-tool",
					"data-dsh-workplace-files-entry": true,
					title: "项目",
					"aria-label": "项目",
					"aria-haspopup": "menu",
					"aria-expanded": open,
					onClick: () => {
						setOpen((value) => !value);
					},
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconEllipsisOutlineRegular, {})
				}),
				items: [{
					id: OPEN_PROJECT_ID,
					label: "项目文件夹",
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFolderOpenOutlineRegular, { size: 14 })
				}],
				onSelect: select,
				onClose: () => {
					setOpen(false);
				},
				align: "end",
				side: "bottom",
				portal: true,
				dense: true,
				className: "dsh-wp-files-menu"
			});
		}
		/**
		* Keep the project entry injected beside the native Files tab's reload button.
		* @param deps.openProjectTab - opens the project tree (bound to the sidebar controller by the caller).
		* @returns the disposer (observer off, React root unmounted).
		*/
		function mountFilesHeaderEntry(deps) {
			let host;
			let root;
			/** Tear the injected control down (unmounting its root, so the Menu closes with it). */
			const retire = () => {
				const mounted = root;
				root = void 0;
				host?.remove();
				host = void 0;
				if (mounted !== void 0) mounted.unmount();
			};
			const ensure = () => {
				if (typeof document === "undefined") return;
				const reload = document.querySelector("[data-files-reload]");
				const header = reload?.parentElement ?? null;
				if (reload === null || header === null) {
					retire();
					return;
				}
				if (header.querySelector("[data-dsh-workplace-files-entry]") !== null) return;
				retire();
				host = document.createElement("div");
				host.className = "dsh-wp-files-entry";
				root = (0, react_dom_client.createRoot)(host);
				(0, react_dom.flushSync)(() => {
					root.render((0, react.createElement)(FilesEntry, { openProject: deps.openProjectTab }));
				});
				reload.after(host);
			};
			const startWaitObserver = () => {
				if (document.body === null) {
					document.addEventListener("DOMContentLoaded", startWaitObserver, { once: true });
					return;
				}
				observer.observe(document.body, {
					childList: true,
					subtree: true
				});
				ensure();
			};
			const observer = new MutationObserver((changes) => {
				if (changes.some((change) => touchesControl(change, `[data-files-reload], [data-dsh-workplace-files-entry]`))) ensure();
			});
			startWaitObserver();
			return () => {
				observer.disconnect();
				retire();
			};
		}
		//#endregion
		//#region src/client/runtime-context.ts
		/**
		* Build the runtime context for a body this plugin renders.
		* @param ctx - this plugin's client context.
		* @returns the runtime context (its members are `undefined` when the runtime does not provide them, which the consumers tolerate).
		*/
		function runtimeContextFor(ctx) {
			let sessions;
			try {
				sessions = ctx.reflect.get("sessions");
			} catch {
				sessions = void 0;
			}
			return {
				get: (name) => ctx.get(name),
				sessions
			};
		}
		//#endregion
		//#region src/client/resource-address.ts
		/**
		* The project resource address codec: `dsh-resource://codex-project/…`.
		*
		* A codex-project resource is one file read through one Session, and the
		* address names both — the same shape the product uses for its own file
		* addresses (`dsh-resource://file/session/<sessionId>/<path>`), with the type
		* segment saying which package owns the read.
		*
		* **The codec is a deliberate mirror of the product's** (`ui-sidebar-files`'
		* `file-address.ts`): segment-wise `encodeURIComponent` with `:` kept literal so
		* a Windows drive letter survives, `/` as the only separator after backslash
		* normalization, and no normalizing of `..`. Mirroring rather than inventing
		* keeps a path spelled in one address spelling readable in both, and keeps this
		* file's behaviour auditable against the product's.
		*
		* The path is **not** an authorization: it is a request. The Session id names
		* whose working directory and shared roots the request is resolved against, and
		* the service refuses anything outside them.
		* @module dsh-workplace-pro/client/resource-address
		*/
		/** The tab kind of the project file tree (a page type, opened by kind). */
		const PROJECT_KIND_PROJECT = "codex-project:project";
		/**
		* Build the address of a file read through one Session, in the PRODUCT's own
		* scheme (`dsh-resource://file/session/<sessionId>/<path>`).
		*
		* The product's document-preview tab claims this scheme with a `canOpen` that
		* accepts a Session address whose path may be RELATIVE OR ABSOLUTE, and its
		* readers (`remote.workspaceFiles.stat/read/readBytes/readAll/readRelated`) are
		* not root-confined — only directory LISTING is. So a file outside the session
		* workspace is reachable through its own address, and every renderer registered
		* in the product's preview registry (this plugin's neighbours included) is
		* selected by the address's extension.
		* @param sessionId - the Session whose filesystem resolves the path.
		* @param path - the file's absolute path; backslashes are normalized to `/`.
		* @returns the `dsh-resource://file/session/<sessionId>/<path>` address.
		*/
		/** Component-encode one id or path segment, keeping `:` literal for drive letters. */
		function encodeSegment(segment) {
			return encodeURIComponent(segment).replace(/%3A/gi, ":");
		}
		/** Encode a `/`-separated path segment by segment. */
		function encodePath(path) {
			return path.split("/").map(encodeSegment).join("/");
		}
		function productFileAddress(sessionId, path) {
			const normalized = path.replace(/\\/g, "/");
			return `dsh-resource://file/session/${encodeSegment(sessionId)}/${encodePath(normalized)}`;
		}
		//#endregion
		//#region src/client/styles.ts
		/**
		* Project-space DOM styles, injected once as a `<style>` tag (data-plugin
		* guarded). Attribute-scoped so nothing leaks into the rest of the GUI;
		* colors ride the dsh `--dsw-*` tokens so the entries follow the active
		* theme (light/dark/skins), mirroring the reference dsh-web-ui panels.
		*
		* Metrics follow DSH-PLUGIN-DESIGN-SYSTEM 2.0 (Native Metrics Revision):
		* UI Body 14/22, Secondary 13/20, Metadata 12/18, Standard Control 36px,
		* Nav Row 40px, Compact ObjectRow 48px, Layout Spacing Tokens 4/8/12/16/24/32.
		* Text sits on the Content Rail (16px page gutter); a row's Hover/Selected
		* surface bleeds 8px outward and never moves its text (2.0 §4.4).
		*
		* Metrics whose source is the host's own CSS modules are taken verbatim from
		* `@deepseek-ai/dsh-client-ui-primitives` (`Menu.module.css` item =
		* 34px/6px 8px/13px 20px/14px icon, `Button.module.css` md 36px + sm 28px,
		* `Modal.module.css` title 16/24/500, mask + prominent elevation), because the
		* 管理工作区 rows are injected INTO the host's own popup and must line up with
		* the host's rows beside them (2.0 §3.4, §28).
		* @module dsh-workplace-pro/client/styles
		*/
		/** The injected style tag's identity (idempotent injection). */
		const TAG_ID = "dsh-workplace-pro";
		const CSS = `
.dsh-wp-module-settings {color:var(--dsw-alias-label-primary);font-size:14px;line-height:20px;display:flex;flex-direction:column;gap:16px;padding:16px;border:0.5px solid var(--dsw-alias-settings-card-stroke);border-radius:12px;background:var(--dsw-alias-settings-card-fill);}
.dsh-wp-module-settings h4 {font:inherit;font-weight:500;margin:0;}
.dsh-wp-module-settings-row {display:flex;align-items:center;gap:16px;min-height:48px;}
.dsh-wp-module-settings-row>div {flex:1;min-width:0;}
.dsh-wp-module-settings p {margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:18px;}

/* 插件设置页：全部类名用 ps- 前缀隔离在自身根容器内，避免与「管理工作区」的
   .dsh-wp-settings-row（Flex 行）串台。对标破产助理顶部 Header + 透明底横向 Tabs，
   字号层级固定 20/28、14/22、14/20、13/18、12/18。 */
.dsh-wp-plugin-settings {container-type:inline-size;container-name:ps-settings;display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:18px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
.dsh-wp-plugin-settings [hidden] {display:none!important;}
.dsh-wp-ps-header {display:grid;grid-template-columns:minmax(0,1fr);gap:8px;min-width:0;}
.dsh-wp-ps-title-group {display:grid;gap:4px;min-width:0;}
.dsh-wp-ps-title-group h1 {margin:0;font-size:20px;line-height:28px;font-weight:500;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-title-group p {margin:0;font-size:13px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-tabs {display:flex;gap:24px;border-bottom:1px solid var(--dsw-alias-border-l3, var(--dsw-alias-border-l2));overflow-x:auto;min-width:0;}
.dsh-wp-ps-tabs > button {appearance:none;position:relative;flex:0 0 auto;min-height:36px;padding:8px 0;border:0;border-radius:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:14px;line-height:20px;font-weight:400;white-space:nowrap;cursor:pointer;transition:color .15s ease;}
.dsh-wp-ps-tabs > button:hover {color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-tabs > button[aria-selected="true"] {color:var(--dsw-alias-label-primary);font-weight:500;}
.dsh-wp-ps-tabs > button[aria-selected="true"]::after {content:"";position:absolute;bottom:0;left:0;right:0;height:2px;background:var(--dsw-alias-label-primary);}
.dsh-wp-ps-tabs > button:focus-visible {outline:var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));outline-offset:-2px;border-radius:4px;}
.dsh-wp-ps-panel {display:grid;grid-template-columns:minmax(0,1fr);gap:24px;min-width:0;}
.dsh-wp-ps-group {display:grid;grid-template-columns:minmax(0,1fr);gap:8px;min-width:0;}
.dsh-wp-ps-group-head {display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:28px;padding:0 2px;min-width:0;}
.dsh-wp-ps-group-head h3 {margin:0;font-size:14px;line-height:22px;font-weight:500;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-group-aside {display:inline-flex;align-items:center;gap:10px;flex:none;}
.dsh-wp-ps-card {display:grid;grid-template-columns:minmax(0,1fr);min-width:0;padding:4px 16px;border-radius:12px;border:0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));background:var(--dsw-alias-bg-layer-1, var(--dsw-alias-settings-card-fill));box-shadow:none;}
.dsh-wp-ps-row {display:grid;grid-template-columns:140px minmax(0,1fr);align-items:baseline;align-content:center;gap:4px 16px;min-height:48px;padding:12px 0;min-width:0;}
.dsh-wp-ps-row + .dsh-wp-ps-row,
.dsh-wp-ps-status-row + .dsh-wp-ps-status-row,
.dsh-wp-ps-cli-row + .dsh-wp-ps-cli-row {border-top:1px solid var(--dsw-alias-border-l2);}
.dsh-wp-ps-row h4 {margin:0;font-size:14px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-row-value {display:block;min-width:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-status-row {display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-height:48px;padding:12px 0;min-width:0;align-content:center;}
.dsh-wp-ps-status-top {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;min-width:0;}
.dsh-wp-ps-status-main {display:grid;gap:2px;flex:1 1 240px;min-width:0;}
.dsh-wp-ps-status-title {font-size:14px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-status-copy {font-size:13px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-status-aside {display:inline-flex;align-items:center;gap:8px;flex:none;}
.dsh-wp-ps-test-result {margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-test-result[data-ok="false"] {color:var(--dsw-alias-state-error-primary, #dc2626);}
.dsh-wp-ps-guide {margin-top:2px;min-width:0;}
.dsh-wp-ps-guide > summary {display:inline-flex;align-items:center;gap:4px;font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-secondary);cursor:pointer;list-style:disclosure-closed;user-select:none;}
.dsh-wp-ps-guide[open] > summary {list-style:disclosure-open;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-guide > summary:hover {color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-guide-body {display:grid;gap:8px;margin-top:8px;padding-left:12px;border-left:2px solid var(--dsw-alias-border-l2);min-width:0;}
.dsh-wp-ps-guide-steps {margin:0;padding-left:18px;display:grid;gap:4px;font-size:13px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-guide-prompt {display:grid;gap:8px;min-width:0;}
.dsh-wp-ps-guide-prompt pre {margin:0;padding:8px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-2, var(--dsw-alias-interactive-bg-hover));font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);white-space:pre-wrap;word-break:break-word;}
.dsh-wp-ps-guide-actions {display:inline-flex;align-items:center;gap:8px;}
.dsh-wp-ps-guide-links {display:flex;flex-wrap:wrap;gap:12px;font-size:12px;line-height:18px;}
.dsh-wp-ps-guide-links a {color:var(--dsw-alias-label-primary);text-decoration:underline;text-underline-offset:2px;}
.dsh-wp-plugin-settings p {margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:18px;}
.dsh-wp-ps-hint {margin:0;padding:0 2px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-cli {display:grid;grid-template-columns:minmax(0,1fr);min-width:0;}
.dsh-wp-ps-cli-row {display:grid;grid-template-columns:minmax(0,1fr);gap:4px;min-width:0;min-height:48px;padding:12px 0;align-content:center;}
.dsh-wp-ps-cli-main {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;min-width:0;}
.dsh-wp-ps-cli-name {display:inline-flex;align-items:center;gap:6px;min-width:0;font-size:14px;line-height:20px;font-weight:500;}
.dsh-wp-ps-cli-name em {font-style:normal;font-size:12px;line-height:18px;font-weight:400;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-cli-state {display:inline-flex;align-items:center;gap:8px;flex:none;}
.dsh-wp-ps-row-copy {display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;min-width:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-cli-note {color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-badge {display:inline-flex;align-items:center;gap:6px;padding:2px 8px;border-radius:999px;font-size:12px;line-height:18px;font-weight:500;white-space:nowrap;}
.dsh-wp-ps-badge i {display:inline-block;width:6px;height:6px;border-radius:999px;flex:none;}
.dsh-wp-ps-badge[data-tone="ready"] {background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-badge[data-tone="ready"] i {background:var(--dsw-alias-state-success-primary, #16a34a);}
.dsh-wp-ps-badge[data-tone="pending"] {border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-badge[data-tone="pending"] i {border:1.5px solid var(--dsw-alias-state-warning-primary, #d97706);}
.dsh-wp-ps-badge[data-tone="muted"] {padding:0;color:var(--dsw-alias-label-secondary);font-weight:400;}
.dsh-wp-ps-badge[data-tone="warn"] {border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-badge .dsh-wp-ps-warn {width:12px;height:12px;margin-top:0;color:var(--dsw-alias-state-error-primary, #dc2626);}
.dsh-wp-ps-skeleton {display:grid;gap:0;min-width:0;}
.dsh-wp-ps-skeleton-row {display:flex;align-items:center;min-height:48px;padding:12px 0;min-width:0;}
.dsh-wp-ps-skeleton-row + .dsh-wp-ps-skeleton-row {border-top:1px solid var(--dsw-alias-border-l2);}
.dsh-wp-ps-skeleton-row i {display:block;height:14px;border-radius:6px;background:var(--dsw-alias-interactive-bg-hover);}
.dsh-wp-ps-pathline {display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-path,
.dsh-wp-ps-code {font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;font-size:12px;line-height:18px;padding:1px 6px;border-radius:4px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-path {display:inline-block;max-width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom;}
.dsh-wp-ps-source {font-style:normal;flex:none;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-path:focus-visible {white-space:normal;word-break:break-all;outline:var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));outline-offset:2px;border-radius:4px;}
.dsh-wp-ps-meta {color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;white-space:nowrap;}
.dsh-wp-ps-overview, .dsh-wp-ps-banner, .dsh-wp-ps-banner-blocked, .dsh-wp-ps-meta-bar {display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:12px;min-width:0;}
.dsh-wp-ps-banner-blocked {padding:12px 16px;border-radius:12px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);}
.dsh-wp-ps-banner {padding:12px 16px;border-radius:12px;background:var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1));border:0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));}
.dsh-wp-ps-meta-bar {align-items:center;min-height:40px;padding:8px 14px;border-radius:12px;background:var(--dsw-alias-bg-layer-2, var(--dsw-alias-interactive-bg-hover));font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-meta-bar-main {display:inline-flex;align-items:center;gap:8px;min-width:0;}
.dsh-wp-ps-meta-bar-actions, .dsh-wp-ps-banner-actions {display:inline-flex;align-items:center;gap:10px;flex:none;}
.dsh-wp-ps-summary {display:grid;gap:2px;flex:1 1 220px;min-width:0;}
.dsh-wp-ps-summary strong {font-size:14px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);}
.dsh-wp-ps-dot {width:6px;height:6px;border-radius:999px;background:var(--dsw-alias-label-primary);flex:none;}
.dsh-wp-ps-dot[data-tone="ready"] {background:var(--dsw-alias-state-success-primary, #16a34a);}
.dsh-wp-ps-dot[data-tone="pending"] {margin-top:7px;background:var(--dsw-alias-state-warning-primary, #d97706);}
.dsh-wp-ps-warn {width:16px;height:16px;flex:none;margin-top:2px;color:var(--dsw-alias-state-error-primary, #dc2626);}
.dsh-wp-ps-notice {margin:0;padding:8px 12px;border-radius:12px;background:var(--dsw-alias-bg-layer-2);}
.dsh-wp-ps-fail {display:flex;align-items:center;gap:8px;min-height:48px;padding:12px 0;color:var(--dsw-alias-label-secondary);}
.dsh-wp-ps-fail .dsh-wp-ps-action {margin-left:auto;}
.dsh-wp-ps-link {appearance:none;border:0;background:transparent;padding:4px 6px;border-radius:6px;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;font-weight:500;cursor:pointer;white-space:nowrap;}
.dsh-wp-ps-link:hover {color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover);}
.dsh-wp-ps-link:focus-visible {outline:var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));outline-offset:2px;}
.dsh-wp-ps-action {flex:none;height:28px;min-width:68px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;font-weight:500;cursor:pointer;}
.dsh-wp-ps-action:hover:not(:disabled) {background:var(--dsw-alias-interactive-bg-hover);}
.dsh-wp-ps-action:focus-visible {outline:var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));outline-offset:2px;}
.dsh-wp-ps-action:disabled {opacity:.5;cursor:not-allowed;}
.dsh-wp-plugin-settings .dsh-wp-module-settings[data-embedded] {gap:0;padding:4px 16px;border:0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));border-radius:12px;background:var(--dsw-alias-bg-layer-1, var(--dsw-alias-settings-card-fill));}
.dsh-wp-plugin-settings .dsh-wp-module-settings[data-embedded] .dsh-wp-module-settings-row {padding:12px 0;}
.dsh-wp-plugin-settings .dsh-wp-module-settings[data-embedded] .dsh-wp-module-settings-row > div > span {font-size:14px;line-height:20px;font-weight:500;}
.dsh-wp-plugin-settings .dsh-wp-module-settings[data-embedded] p {font-size:13px;line-height:18px;}
.dsh-wp-plugin-settings .dsh-wp-module-settings[data-embedded] > p {margin:0 0 12px;}
@container ps-settings (max-width:480px) {.dsh-wp-ps-tabs {gap:16px;} .dsh-wp-ps-row {grid-template-columns:minmax(0,1fr);}}

/* 按 DSH-PLUGIN-DESIGN-SYSTEM 2.0 统一语义，Canvas 交由宿主。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) {
  --plugin-surface-subtle: light-dark(#f7f7f7, #252525);
  --plugin-surface-control: light-dark(#ffffff, #181818);
  --plugin-interactive-hover: var(--dsw-alias-interactive-bg-hover);
  --plugin-interactive-selected: var(--dsw-alias-interactive-bg-active);
  --plugin-interactive-active: var(--dsw-alias-interactive-bg-active);
  --plugin-edge: var(--dsw-alias-border-l2);
  /* Layout Spacing Token（2.0 §8） */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  /* Radius（2.0 §11） */
  --radius-lg: 12px;
  --radius-md: 12px;
  --radius-sm: 12px;
  --radius-pill: 999px;
  /* Component Metric（2.0 §3.3–§4.6），不得当作通用间距使用 */
  --page-gutter: 16px;
  --bleed: 8px;
  --leading-size: 20px;
  --leading-gap: 12px;
  --control-height: 36px;
  /* Nav Row = 30px：2.0 §3.3 的修订值（2026-10-03，原 40px），依据是宿主 Files 面板
     实测行距 29.5px = 13px×1.5 + 上下 5px padding。取 30px = 本插件 14/22 正文 + 上下 4px，
     行距与宿主面板一致而字号仍按 2.0 的 UI Body。 */
  --nav-row: 30px;
  --object-row: 48px;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
  font-size: var(--dsh-content-font-size, 14px);
  line-height: 22px;
  color: var(--dsw-alias-label-primary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) *,
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) *::before {
  box-sizing: border-box;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(button, input) {
  font: inherit;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(button, input, [role="button"]):focus-visible {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) button:disabled {
  opacity: .4;
  cursor: default;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog]) :is(.dsh-wp-tab-error, .dsh-wp-panel-error, .dsh-wp-files-status-fail) {
  color: var(--dsw-alias-state-error-primary);
  border: 1px solid var(--plugin-edge);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
/* 注入宿主工作区菜单的行：取值逐条对齐宿主 Menu.item，插进去与原生行等高。 */
[data-dsh-workplace-menu-actions] .dsh-wp-menu-item {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 34px;
  padding: 6px 8px;
  border: none;
  border-radius: var(--dsw-radius-md, var(--radius-md));
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  text-align: left;
  cursor: pointer;
}
[data-dsh-workplace-menu-actions] .dsh-wp-menu-item:hover:not(:disabled),
[data-dsh-workplace-menu-actions] .dsh-wp-menu-item:focus-visible:not(:disabled) {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-menu-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-menu-icon, var(--dsw-alias-label-tertiary));
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-menu-icon svg {
  width: 14px;
  height: 14px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-menu-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 管理工作区：主目录一个 Surface，附加目录采用连续 ObjectRow。 */
[data-dsh-workplace-dialog].dsh-wp-dialog-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-5) var(--space-4);
  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, .35));
  backdrop-filter: var(--dsw-mask-blur, none);
}
[data-dsh-workplace-dialog] .dsh-wp-dialog {
  /* 720px: the unified dialog hosts the profile panels — at 688px content
     width the Skills grid gets its two columns (needs ~652px, measured in
     logs/dsh-workspace-profile.md). */
  width: min(100%, 720px);
  height: min(640px, calc(100dvh - 48px));
  max-height: calc(100dvh - 48px);
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-lg);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, var(--plugin-surface-control)));
  box-shadow: var(--dsw-elevation-prominent, none);
  overflow: hidden;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-4) var(--page-gutter) 0;
  flex: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-headtext {
  display: flex;
  flex-direction: column;
  gap: 4px; /* Title → Context: 4px (Design System §0.3) */
  min-width: 0;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-title {
  /* Page Title (Design System §0.2): the dialog is the page. */
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
  min-width: 0;
  overflow-wrap: anywhere;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-context {
  /* Header Context (§0.2): 13/18 Secondary, one line. */
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #61666b);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* The tab strip's container: Context/Title → Tabs 8px (§0.2); the strip's own
   bottom rule (from the profile stylesheet) is the header/content divider, so
   this box adds none of its own. */
[data-dsh-workplace-dialog] .dsh-wp-dialog-tabs {
  flex: none;
  margin-top: 8px;
  padding: 0 var(--page-gutter);
}
.dsh-wp-dialog-tabs [role="tablist"] {
  border-bottom-width: 1px;
  gap: 16px;
  overflow-x: auto;
  scrollbar-width: thin;
}
.dsh-wp-dialog-tabs [role="tab"] { flex: none; white-space: nowrap; }
.dsh-wp-dialog-tabs [role="tab"][aria-selected="true"] { font-weight: 500; }
.dsh-wp-dialog-tabs [role="tab"][aria-selected="true"]::after { bottom: 0; }
.dsh-wp-dialog-tabs [role="tab"]:focus-visible { outline-offset: -2px; }
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-gutter: stable;
  padding: 16px var(--page-gutter) var(--page-gutter);
}
[data-dsh-workplace-dialog] .dsh-wp-dialog-picking {
  display: flex;
}
[data-dsh-workplace-dialog] .dsh-wp-dialog-picking .dsh-wp-folder-picker-list {
  flex: 1 1 160px;
  min-height: 80px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-section {
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
  margin: var(--space-1) 0 0;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-primary-directory {
  background: var(--plugin-surface-subtle);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
}
/* ObjectRow 序列：行内文字落 Content Rail，Surface 只向外扩。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-rows {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--object-row);
  /* 两行内容的 ObjectRow：6px 上下让行落在 48–56 的 Compact 区间（实高 54）。 */
  padding: 6px var(--bleed);
  margin-inline: calc(-1 * var(--bleed));
  border-radius: var(--radius-md);
  min-width: 0;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-row:hover {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-root-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-root-label {
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-root-path {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-dialog-empty, .dsh-wp-dialog-hint, .dsh-wp-folder-picker-hint, .dsh-wp-tab-hint) {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-empty {
  padding: var(--space-4) 0;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-dialog-add {
  align-self: flex-start;
  min-height: 40px;
  border-radius: var(--radius-md);
}
/* Icon Button（2.0 §12.5）：28px，与宿主 Modal 的关闭键同尺寸。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-icon-btn, .dsh-wp-tab-icon-btn) {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-icon-btn, .dsh-wp-tab-icon-btn) svg {
  width: 16px;
  height: 16px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-icon-btn, .dsh-wp-tab-icon-btn):hover:not(:disabled) {
  background: var(--plugin-interactive-hover);
  color: var(--dsw-alias-label-primary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-icon-btn, .dsh-wp-tab-icon-btn):active:not(:disabled) {
  background: var(--plugin-interactive-active);
}
/* 目录选择器共用于弹窗与侧栏。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-height: 0;
  flex: 1;
}
[data-dsh-workplace-tab] > .dsh-wp-folder-picker {
  overflow-y: auto;
  overflow-x: hidden;
  padding: var(--space-4) var(--page-gutter);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-path {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--plugin-surface-subtle);
  min-width: 0;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-path svg {
  flex: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-crumb {
  min-width: 0;
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-label {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-jump {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
/* Standard Control（2.0 §12.1）：36px / 14px / 12px radius。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-input {
  flex: 1;
  min-width: 0;
  width: 100%;
  height: var(--control-height);
  padding: 0 var(--space-3);
  border: 1px solid var(--plugin-edge);
  border-radius: var(--radius-md);
  background: var(--plugin-surface-control);
  color: inherit;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-busy {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-list {
  flex: 1 0 auto;
  min-height: 120px;
  max-height: 280px;
  overflow-y: auto;
  overflow-x: hidden;
  /* 列表自己也外扩 8px，否则 overflow 会把行的 Surface Bleed 裁掉，
     行文字只能内缩，落不到 Content Rail。 */
  margin-inline: calc(-1 * var(--bleed));
  padding: var(--space-1) var(--bleed);
}
/* Nav Row：目录行是导航行，30px（贴齐宿主 Files 面板的实测 29.5px）、正文 14/22，
   文字落 Content Rail。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-row {
  display: flex;
  align-items: center;
  gap: var(--leading-gap);
  min-height: var(--nav-row);
  padding: var(--space-1) var(--bleed);
  margin-inline: calc(-1 * var(--bleed));
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  cursor: pointer;
  text-align: left;
  align-self: stretch;
  width: 100%;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-row > svg {
  flex: none;
  width: var(--leading-size);
  height: 16px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-row:hover:not(:disabled) {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-row:active:not(:disabled) {
  background: var(--plugin-interactive-active);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--plugin-edge);
  flex: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-hint {
  flex-basis: 100%;
}
/* Primary Action（2.0 §12.2）：40px，与弹窗内的主操作同高。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-folder-picker-confirm {
  min-height: 40px;
  border-radius: var(--radius-md);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog]) .dsh-wp-folder-picker-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
/* Object List：搜索独占一行，QuietAction 独立排列，320px 不挤压输入。 */
[data-dsh-workplace-tab] {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  height: 100%;
  min-height: 0;
  min-width: 0;
  /* 限宽只收右边（2.0 §18）：左基线始终落在 Page Rail。 */
  max-width: 600px;
  width: 100%;
  margin-left: 0;
  margin-right: auto;
  overflow: hidden;
  container-type: inline-size;
}
.dsh-wp-files-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-1);
  padding: var(--space-1) var(--page-gutter);
  flex: none;
  background: var(--dsw-alias-bg-base, var(--plugin-surface-control));
}
/* 四个 QuietAction 一个整体：始终与搜索同一行（窄栏由搜索让位，不让键换行）。 */
.dsh-wp-files-tools {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  flex: none;
}
/* Search（2.0 §25）：Compact 36px / 13px / 12px radius。
   与四个 QuietAction 永远同处一行（工具栏高 44px）：
   - flex-basis 取 0，否则输入框的内在宽度会先把整行吃掉；
   - **min-width 取 0**，否则换行算法会在窄栏下把四个键整组推到第二行
     （2026-10-03 实测：291px 侧栏 + min-width 140px 时工具栏 76px、搜索独占一行）。
     搜索框可以缩到很窄，四个键 28px × 4 + 间隔 12 + 间距 4 = 128px 是不可压缩的下限。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: var(--control-height);
  padding: 0 var(--space-3);
  border: 1px solid var(--plugin-edge);
  border-radius: var(--radius-md);
  background: var(--plugin-surface-control);
  color: var(--dsw-alias-label-tertiary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search:focus-within {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
/* 窄面板（≤300px）：只收搜索框自己的内部留白（省 12px），把宽度让给四个操作键，
   仍不换行、不动 Page Rail。 */
@container (max-width: 300px) {
  .dsh-wp-files-search {
    gap: var(--space-1);
    padding: 0 var(--space-2);
  }
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search > svg {
  flex: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-input {
  flex: 1;
  min-width: 0;
  width: 100%;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  outline: none;
}
[data-dsh-workplace-tab] .dsh-wp-files-search-input:focus-visible {
  outline: none;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-spin {
  flex: none;
  font-size: 12px;
  line-height: 18px;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tab-tree, .dsh-wp-files-search-results) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-gutter: stable;
  padding: var(--space-1) var(--page-gutter) var(--space-4);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-results {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
/* Nav Row：30px（贴齐宿主 Files 面板），Surface 向外扩 8px，文字仍落 Content Rail。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-row, .dsh-wp-files-search-row) {
  display: flex;
  align-items: center;
  gap: var(--leading-gap);
  min-height: var(--nav-row);
  min-width: 0;
  padding: var(--space-1) var(--bleed);
  margin-inline: calc(-1 * var(--bleed));
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
/* 搜索结果行承载两个字段（文件名 + 相对路径），按 Compact ObjectRow 给高。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-row {
  flex: none;
  min-height: var(--object-row);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-row, .dsh-wp-files-search-row):hover {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-row, .dsh-wp-files-search-row):active {
  background: var(--plugin-interactive-active);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-row, .dsh-wp-files-search-row)[aria-pressed="true"] {
  background: var(--plugin-interactive-selected);
  font-weight: 500;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-tree-missing {
  cursor: default;
  color: var(--dsw-alias-label-secondary);
}
/* Leading Rail（2.0 §4.6）：固定 20px 前导列 + 12px 间距。树行与搜索结果行共用。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-icon, .dsh-wp-leading) {
  flex: none;
  width: var(--leading-size);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-label-tertiary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-name, .dsh-wp-files-search-name) {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-name {
  display: flex;
  flex-direction: column;
  text-align: left;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-title {
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-search-path {
  font-size: 12px;
  line-height: 18px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-tree-symlink {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-row-copied {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) :is(.dsh-wp-tree-note, .dsh-wp-tab-note) {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  padding: var(--space-3) 0;
  overflow-wrap: anywhere;
}
.dsh-wp-split {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
/* 工作区总览：4.0 主 Rail、原生主题色与单一页级分隔线。 */
.dsh-wp-board {
  --board-canvas: var(--dsw-alias-bg-layer-1);
  --board-surface: color-mix(in srgb, var(--dsw-alias-label-primary, #18181b) 3%, var(--dsw-alias-bg-layer-1, #ffffff));
  --board-well: color-mix(in srgb, var(--dsw-alias-label-primary, #18181b) 5.5%, var(--dsw-alias-bg-layer-1, #ffffff));
  --board-card: var(--dsw-alias-bg-layer-1, #ffffff);
  --board-card-border: color-mix(in srgb, var(--dsw-alias-label-primary, #18181b) 8%, transparent);
  --board-card-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  --board-edge: var(--dsw-alias-border-l2);
  --board-divider: var(--dsw-alias-border-l1);
  --board-hover: var(--dsw-alias-interactive-bg-hover);
  --board-selected: var(--dsw-alias-interactive-bg-active);
  --board-secondary: var(--dsw-alias-label-secondary);
  --board-max: 1160px;
  --board-pad: 24px;
  --board-gutter: max(var(--board-pad), (100% - var(--board-max)) / 2);
  --board-embedded-bottom: 156px;
  container: workplace-overview / inline-size;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  min-width: 0;
  background: var(--board-canvas);
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: 20px;
}
.dsh-wp-board *, .dsh-wp-board *::before { box-sizing: border-box; }
.dsh-wp-board[data-variant="embedded"] { padding-block-start: 4px; box-sizing: border-box; }
@container workplace-overview (max-width: 600px) {
  .dsh-wp-board { --board-pad: 16px; }
}
.dsh-wp-board-titlebar {
  box-sizing: border-box;
  flex: none;
  display: flex;
  align-items: center;
  height: 76px;
  padding-top: 16px;
  padding-inline: max(var(--board-gutter), var(--dsh-frame-leading-clearance, 0px)) var(--board-gutter);
  background: var(--board-canvas);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-board-titlebar h1 {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  letter-spacing: normal;
}
/* 案件身份胶囊（同名去重 + 菜单收拢更换案件/查看概况/解除关联）。 */
.dsh-wp-paper-identity { min-width:0; display:flex; align-items:center; margin-left:auto; flex:0 1 auto; }
.dsh-wp-paper-identity-btn {
  display:inline-flex; align-items:center; gap:5px; max-width:300px; min-width:0;
  height:28px; padding:0 9px; border-radius:7px;
  border:1px solid var(--board-card-border);
  background:var(--board-surface); color:var(--board-secondary);
  font:inherit; font-size:12px; line-height:18px; white-space:nowrap; overflow:hidden; cursor:pointer;
}
.dsh-wp-paper-identity-btn:hover:not(:disabled),
.dsh-wp-paper-identity-btn[aria-expanded="true"] {
  background:var(--board-well); color:var(--dsw-alias-label-primary);
}
.dsh-wp-paper-identity-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dsh-wp-paper-identity-btn > svg { flex:none; width:12px; height:12px; color:var(--board-secondary); }
.dsh-wp-board-header:has(.dsh-wp-paper-identity) .dsh-wp-board-breadcrumb { overflow:visible; }
.dsh-wp-board-content[data-paper] { display:flex; flex-direction:column; }
.dsh-wp-board-content[data-paper] .dsh-wp-board-project-header { flex:none; }
.dsh-wp-board-content[data-paper] .dsh-wp-board-project-body { display:flex; flex-direction:column; flex:1; min-height:0; padding-block:0; }
.dsh-wp-board-content[data-paper] .dsh-wp-board-project-body > .cb-panel { min-height:0; flex:1; overflow:auto; display:flex; flex-direction:column; }
/* 会话内嵌模式下避让宿主底部悬浮输入框（含统计条约 132–140px）。 */
.dsh-wp-board[data-variant="embedded"] .dsh-wp-board-content:not([data-paper]) .dsh-wp-board-project-body {
  padding-block-end: var(--board-embedded-bottom);
}
.dsh-wp-board[data-variant="embedded"] .cb-book .cb-catalog,
.dsh-wp-board[data-variant="embedded"] .cb-book .cbw-reading {
  padding-bottom: var(--board-embedded-bottom);
}
@container workplace-overview (max-width:720px) {
  .dsh-wp-paper-identity-btn { max-width:180px; }
}
.dsh-wp-board-breadcrumb {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1 1 0;
  min-width: 0;
}
.dsh-wp-board-select.dsh-wp-board-crumb-ws {
  width: auto;
  max-width: 180px;
  height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--board-secondary);
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-board-select.dsh-wp-board-crumb-ws:hover:not(:disabled) {
  background: var(--board-hover);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-board-select.dsh-wp-board-crumb-ws[aria-expanded="true"] {
  background: var(--board-selected);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-board-slash {
  color: var(--board-secondary);
  opacity: 0.45;
  font-size: 13px;
  user-select: none;
  flex: none;
}
.dsh-wp-board-crumb-project-wrap {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
  max-width: min(420px, 60cqw);
}
.dsh-wp-board-crumb-project {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-width: 0;
  height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  cursor: pointer;
}
.dsh-wp-board-crumb-project:hover:not(:disabled) {
  background: var(--board-hover);
}
.dsh-wp-board-crumb-project[aria-expanded="true"] {
  background: var(--board-selected);
}
.dsh-wp-board-crumb-project > svg { flex: none; }
.dsh-wp-board-crumb-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  flex: none;
  background: var(--board-state, var(--dsw-alias-state-warn-primary, #d97706));
}
.dsh-wp-board-crumb-icon {
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--board-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  cursor: pointer;
}
.dsh-wp-board-crumb-icon:hover:not(:disabled) {
  background: var(--board-hover);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-board-crumb-icon[aria-pressed="true"],
.dsh-wp-board-crumb-icon[aria-expanded="true"] {
  background: var(--board-selected);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-board-project-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 40;
  width: min(340px, 80cqw);
  max-height: 360px;
  overflow: auto;
  padding: 6px;
  border-radius: 10px;
  border: 1px solid var(--board-card-border);
  background: var(--board-card);
  box-shadow: var(--dsw-alias-shadow-m, 0 12px 32px rgba(15, 23, 42, 0.14));
}
.dsh-wp-board-project-menu .dsh-wp-board-project-list {
  padding: 0;
}
.dsh-wp-board-project-menu .dsh-wp-board-project-list button[aria-pressed="true"] {
  background: var(--board-well);
  border-color: transparent;
  box-shadow: none;
}
.dsh-wp-board-project-drawer {
  background: var(--board-surface);
  border-top: 1px solid var(--board-card-border);
  border-bottom: 1px solid var(--board-card-border);
  padding: 10px 20px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(186px, 1fr));
  gap: 8px;
  flex: none;
}
.dsh-wp-board-drawer-card {
  display: grid;
  gap: 3px;
  min-width: 0;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--board-card-border);
  background: var(--board-card);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  text-align: start;
  cursor: pointer;
}
.dsh-wp-board-drawer-card:hover:not(:disabled) {
  background: var(--board-hover);
}
.dsh-wp-board-drawer-card[aria-pressed="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 8%, var(--board-card));
}
.dsh-wp-board-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.dsh-wp-board-drawer-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-weight: 500;
}
.dsh-wp-board-drawer-title svg { flex: none; }
.dsh-wp-board-register-bar {
  padding: 10px 20px;
  border-top: 1px solid var(--board-card-border);
  border-bottom: 1px solid var(--board-card-border);
  background: var(--board-surface);
  flex: none;
}
.dsh-wp-board-register-bar .dsh-wp-board-form {
  max-width: 460px;
  gap: 10px;
  padding: 12px 14px;
  background: var(--board-card);
}
.dsh-wp-board-register-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.dsh-wp-board-tabs-inner { display: flex; align-items: center; }
.dsh-wp-board :is(button, input):focus-visible {
  outline: 2px solid var(--dsw-alias-focus-ring, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dsh-wp-board-select, .dsh-wp-board-form input:not([type=checkbox]) {
  min-width: 0;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--board-edge);
  border-radius: 8px;
  background: var(--board-canvas);
  color: inherit;
  font: inherit;
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-board-select:hover:not(:disabled) { background: var(--board-hover); }
.dsh-wp-board-select:disabled { opacity: .48; }
.dsh-wp-association-host { display:inline-flex; align-items:center; white-space:nowrap; }
.dsh-wp-association-host:empty { display:none; }
.dsh-wp-board-header-actions { display: flex; flex: none; align-items: center; gap: 6px; }
.dsh-wp-board-workspace { flex: 1; }
.dsh-wp-board-more { flex: none; width: 32px; height: 32px; padding: 0; }
.dsh-wp-board-options [role="option"] { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsh-wp-board-options [role="option"]:hover:not([aria-selected="true"]) {
  background: var(--dsw-alias-interactive-bg-hover) !important;
}
.dsh-wp-board-layout {
  flex: 1;
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  grid-template-columns: clamp(208px, 24cqw, 280px) minmax(0, 1fr);
  min-height: 0;
}
.dsh-wp-board-projects {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--board-surface);
  border-inline-end: 1px solid var(--board-card-border);
}
.dsh-wp-board-projects-heading, .dsh-wp-board-progress-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.dsh-wp-board-projects-heading { align-items: center; min-height: 28px; padding: 10px 12px 6px; }
.dsh-wp-board-index-heading { padding: 0; }
.dsh-wp-board-projects-heading h3 {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  color: var(--board-secondary);
}
.dsh-wp-board-progress h4 {
  margin: 0;
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
}
.dsh-wp-board-project-list {
  overflow: auto;
  list-style: none;
  padding: 2px 8px 12px;
  margin: 0;
}
.dsh-wp-board-project-list li + li { margin-top: 2px; }
.dsh-wp-board-project-list button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 34px;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  text-align: start;
  cursor: pointer;
}
.dsh-wp-board-project-list button:hover:not(:disabled) { background: var(--board-hover); }
.dsh-wp-board-project-list button[aria-pressed="true"] {
  background: var(--board-card);
  border-color: var(--board-card-border);
  box-shadow: var(--board-card-shadow);
}
.dsh-wp-board-project-list button:disabled { cursor: default; }
.dsh-wp-board-project-list button[data-subdirectory] { padding-inline-start: 10px; }
.dsh-wp-board-bind-prompt { display: grid; gap: 8px; min-width: 0; max-width: 560px; }
.dsh-wp-board-bind-prompt > p { margin: 0; color: var(--board-secondary); font-size: 13px; line-height: 20px; overflow-wrap: anywhere; }
.dsh-wp-board-bind-prompt > .dsh-wp-board-project-list { padding: 0; }
.dsh-wp-board-project-options [role="option"] + [role="option"] { text-indent: 8px; }
.dsh-wp-board-project-list svg, .dsh-wp-board-project-identity svg { flex: none; }
.dsh-wp-board-project-label { display: grid; gap: 2px; flex: 1; min-width: 0; }
.dsh-wp-board-project-name {
  display: block;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsh-wp-board-project-name-text {
  display: inline-block;
  will-change: transform;
}
.dsh-wp-board-project-name[data-marquee="true"] {
  text-overflow: clip;
  mask-image: linear-gradient(to right, #000 0%, #000 88%, transparent 100%);
  -webkit-mask-image: linear-gradient(to right, #000 0%, #000 88%, transparent 100%);
}
.dsh-wp-board-project-name[data-marquee="true"] .dsh-wp-board-project-name-text {
  animation: dsh-wp-marquee var(--marquee-duration, 3.2s) ease-in-out infinite alternate;
}
@keyframes dsh-wp-marquee {
  0%, 15% { transform: translateX(0); }
  85%, 100% { transform: translateX(var(--marquee-shift, 0px)); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-wp-board-project-name[data-marquee="true"] .dsh-wp-board-project-name-text { animation: none; }
}
.dsh-wp-board-project-list button[aria-pressed="true"] .dsh-wp-board-project-name { font-weight: 500; }
.dsh-wp-board-meta { color: var(--board-secondary); font-size: 12px; line-height: 18px; }
.dsh-wp-board-ratio { flex: none; font-variant-numeric: tabular-nums; }
.dsh-wp-board-project-picker { display: none; }
.dsh-wp-board-content {
  container: workplace-content / inline-size;
  flex: 1;
  overflow: auto;
  min-width: 0;
  min-height: 0;
  scroll-padding-block-start: 56px;
  background: var(--board-canvas);
}
.dsh-wp-board-inner { width: min(100%, calc(var(--board-max) + var(--board-pad) * 2)); padding-inline: var(--board-pad); }
.dsh-wp-board-project-header {
  position: sticky;
  inset-block-start: 0;
  z-index: 2;
  background: var(--board-canvas);
}
.dsh-wp-board-project-intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
  min-height: 42px;
  padding-block: 10px 0;
}
.dsh-wp-board-project-identity { display: flex; align-items: center; gap: 8px; flex: 1 1 200px; min-width: 0; }
.dsh-wp-board-project-identity > div { min-width: 0; }
.dsh-wp-board-project-intro h3 {
  margin: 0;
  font-size: 17px;
  line-height: 24px;
  font-weight: 500;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}
.dsh-wp-board-project-intro p { margin: 1px 0 0; font-size: 12px; line-height: 16px; color: var(--board-secondary); }
.dsh-wp-board-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.dsh-wp-board-actions > button { max-width: 100%; }
.dsh-wp-board-project-body { display: grid; gap: 12px; align-content: start; padding-block: 12px 20px; }
.dsh-wp-work-tabs {
  margin-block-start: 0;
  position: relative;
  display: flex;
  gap: 18px;
  flex: 1;
  min-width: 0;
  border-bottom: 0;
  overflow-x: auto;
  scrollbar-width: thin;
}
.dsh-wp-work-tabs > button {
  min-height: 34px;
  flex: none;
  padding: 0 0 1px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--board-secondary);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-wp-work-tabs > button:hover, .dsh-wp-work-tabs > button[aria-current] { color: var(--dsw-alias-label-primary); }
.dsh-wp-work-tabs > button[aria-current] { font-weight: 500; }
.dsh-wp-work-tabs:not([data-indicator]) > button[aria-current] { border-bottom-color: var(--dsw-alias-label-primary); }
.dsh-wp-work-tabs > button:focus-visible { outline-offset: -2px; }
.dsh-wp-work-tab-indicator {
  position: absolute;
  inset-block-end: 0;
  inset-inline-start: 0;
  height: 2px;
  background: var(--dsw-alias-label-primary);
  pointer-events: none;
}
.dsh-wp-work-tab-indicator[data-animated="true"] {
  transition: transform 200ms cubic-bezier(0.2, 0, 0, 1), width 200ms cubic-bezier(0.2, 0, 0, 1);
}
@media (prefers-reduced-motion: reduce) {
  .dsh-wp-work-tab-indicator[data-animated="true"] { transition: none; }
}
.dsh-wp-board-layout.dsh-wp-board-single { grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
.dsh-wp-board-projects > .dsh-wp-board-form { margin: 0 16px 16px; }
.dsh-wp-work-action-row { display: flex; align-items: center; gap: 8px; }
.dsh-wp-work-action-row > .dsh-wp-work-entry { flex: 1; min-width: 0; }
.dsh-wp-main-files.dsh-wp-tab { max-width: none; height: auto; overflow: visible; }
.dsh-wp-main-files[data-dsh-workplace-tab] :is(.dsh-wp-files-toolbar, .dsh-wp-tab-tree, .dsh-wp-files-search-results) { padding-inline: 0; }
.dsh-wp-main-files[data-dsh-workplace-tab] :is(.dsh-wp-tab-tree, .dsh-wp-files-search-results) { overflow: visible; scrollbar-gutter: auto; }
.dsh-wp-main-files .dsh-wp-files-toolbar { background: transparent; padding-block: 0 8px; }
.dsh-wp-main-files[data-dsh-workplace-tab] :is(.dsh-wp-tree-row, .dsh-wp-files-search-row) { margin-inline: 0; }
.dsh-wp-main-files .dsh-wp-file-line { display: flex; align-items: center; gap: 4px; border-radius: 6px; }
.dsh-wp-main-files .dsh-wp-file-line:hover { background: var(--board-hover); }
.dsh-wp-main-files[data-dsh-workplace-tab] .dsh-wp-file-line > :is(.dsh-wp-tree-row, .dsh-wp-files-search-row) { flex: 1; }
.dsh-wp-main-files[data-dsh-workplace-tab] .dsh-wp-tree-row { min-height: 28px; font-size: 13px; }
.dsh-wp-main-files .dsh-wp-file-more { flex: none; opacity: 0; }
.dsh-wp-main-files :is(.dsh-wp-file-line:hover, .dsh-wp-file-line:focus-within) .dsh-wp-file-more,
.dsh-wp-main-files .dsh-wp-file-more[aria-expanded="true"] { opacity: 1; }
@media (hover: none) { .dsh-wp-main-files .dsh-wp-file-more { opacity: 1; } }
.dsh-wp-file-meta {
  display: flex;
  flex: none;
  align-items: center;
  gap: 10px;
  color: var(--board-secondary);
  font-size: 12px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.dsh-wp-file-meta time { min-width: 82px; text-align: end; }
.dsh-wp-file-size { min-width: 52px; text-align: end; }
/* DSH 4.0：主 Rail 由工作台内框提供，内容按语义分组。 */
.dsh-wp-work-stack { display: grid; gap: 12px; min-width: 0; }
.dsh-wp-work-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.dsh-wp-work-section { min-width: 0; }
.dsh-wp-work-section > header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.dsh-wp-work-section > header + * { margin-block-start: 10px; }
.dsh-wp-work-summaries > .dsh-wp-work-section, .dsh-wp-work-lead {
  padding: 12px;
  border: 1px solid var(--board-divider);
  border-radius: 12px;
}
.dsh-wp-work-lead, .dsh-wp-work-dispatch-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}
.dsh-wp-work-lead-copy { display: grid; flex: 1 1 180px; min-width: 0; gap: 4px; }
.dsh-wp-work-lead h4 { margin: 0; font-size: 14px; line-height: 22px; font-weight: 500; overflow-wrap: anywhere; }
.dsh-wp-work-lead-meta, .dsh-wp-work-dispatch-meta, .dsh-wp-work-artifacts {
  display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px;
}
.dsh-wp-work-lead-control { display: grid; gap: 8px; }
.dsh-wp-work-dispatches { display: grid; gap: 8px; }
.dsh-wp-work-history > summary { padding-block: 8px; color: var(--board-secondary); cursor: pointer; }
.dsh-wp-work-dispatch { display: grid; gap: 4px; padding-block: 8px; }
.dsh-wp-work-dispatch-row { min-height: 32px; }
.dsh-wp-work-dispatch-title { display: flex; flex: 1 1 140px; align-items: center; gap: 8px; min-width: 0; }
.dsh-wp-work-dispatch-title button { overflow-wrap: anywhere; }
.dsh-wp-work-runtime { flex: none; }
.dsh-wp-work-dispatch-actions { margin-inline-start: auto; }
.dsh-wp-work-dispatch-actions:empty { display: none; }
.dsh-wp-work-callback {
  margin: 0; color: var(--board-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.dsh-wp-work-artifacts > button { min-width: 0; max-width: 100%; height: auto; white-space: normal; overflow-wrap: anywhere; }
.dsh-wp-work-artifacts > button > span { min-width: 0; white-space: normal; }
.dsh-wp-work-lead-meta > :first-child { border-radius: 999px; }
@container workplace-content (max-width: 640px) {
  .dsh-wp-work-columns { grid-template-columns: minmax(0, 1fr); }
}
.dsh-wp-dialog-header:has(+ .dsh-wp-dialog-picking) { min-height: 60px; padding-block: 16px; border-bottom: 1px solid var(--plugin-divider, var(--dsw-alias-line-tertiary)); }
.dsh-wp-dialog-orchestration:not([hidden]) { margin-block-end: 24px; }
.dsh-wp-dialog-skill-section { min-width: 0; }
.dsh-wp-orchestration { display: grid; min-width: 0; gap: 16px; container-type: inline-size; }
.dsh-wp-orchestration h4, .dsh-wp-dialog-profile > h4, .dsh-wp-dialog-skill-section h4 {
  margin: 0; font-size: 14px; line-height: 22px; font-weight: 500;
}
.dsh-wp-dialog-profile > h4 { margin-block-end: 16px; }
.dsh-wp-dialog-skill-section { margin-block-start: 8px; }
.dsh-wp-orchestration-form {
  --board-canvas: var(--dsw-alias-bg-layer-2);
  --board-edge: var(--dsw-alias-settings-card-stroke);
  --board-divider: var(--board-edge);
  --board-hover: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-orchestration-checks { display: flex; flex-wrap: wrap; gap: 4px 16px; }
.dsh-wp-orchestration-routes { display: grid; gap: 8px; }
.dsh-wp-orchestration-routes h5 { margin: 0; font-size: 14px; line-height: 20px; font-weight: 500; }
.dsh-wp-orchestration-routes p { margin: 0; }
.dsh-wp-orchestration-route { display: grid; gap: 4px; min-width: 0; padding: 0; margin: 0; border: 0; }
.dsh-wp-orchestration-route legend { padding: 0; font-size: 13px; font-weight: 500; }
.dsh-wp-orchestration-route > div { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.dsh-wp-orchestration-route label { display: grid; gap: 4px; min-width: 0; font-size: 12px; }
@container (max-width: 440px) {
  .dsh-wp-orchestration-route > div { grid-template-columns: minmax(0, 1fr); }
}
.dsh-wp-work-section h4, .dsh-wp-work-edit h4 { margin: 0; font-size: 13px; line-height: 18px; font-weight: 500; }
.dsh-wp-work-entry {
  display: flex;
  align-items: center;
  min-height: 40px;
  width: 100%;
  gap: 8px;
  padding: 6px 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: start;
}
button.dsh-wp-work-entry {
  cursor: pointer;
  padding: 6px 8px;
  margin-inline: -8px;
  width: calc(100% + 16px);
  border-radius: 8px;
  transition: background 0.12s ease;
}
button.dsh-wp-work-entry:hover { background: var(--board-hover); }
.dsh-wp-work-action-row > button.dsh-wp-work-entry {
  padding: 6px 0;
  margin-inline: 0;
  width: 100%;
  background: transparent;
}
.dsh-wp-work-entry svg { flex: none; color: var(--board-secondary); }
.dsh-wp-work-entry-copy { display: grid; flex: 1; min-width: 0; gap: 1px; overflow-wrap: anywhere; }
.dsh-wp-work-entry-title {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
}
.dsh-wp-work-entry-badge { margin-inline-start: 0; }
.dsh-wp-work-entry-copy small { color: var(--board-secondary); font-size: 11px; line-height: 16px; }
.dsh-wp-work-empty { margin: 0; padding-block: 4px; color: var(--board-secondary); font-size: 13px; line-height: 18px; }
.dsh-wp-work-lead-sub { padding-left: 23px; font-size: 12px; line-height: 16px; color: var(--board-secondary); }
.dsh-wp-work-pending-check { width: 15px; height: 15px; margin: 0; flex: none; accent-color: var(--dsw-alias-state-business-primary, #4D6BFE); cursor: pointer; }
.dsh-wp-work-lead-slot { flex: 0 0 16px; width: 16px; height: 20px; display: inline-flex; align-items: center; justify-content: center; }
.dsh-wp-work-lead-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--board-state, var(--board-secondary)); }
.dsh-wp-work-pending-title {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  text-align: start;
  overflow-wrap: anywhere;
}
button.dsh-wp-work-pending-title { cursor: pointer; }
.dsh-wp-work-pending-title[data-done="true"] { color: var(--board-secondary); text-decoration: line-through; }
.dsh-wp-work-pending-full {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-wp-work-pending-full[data-done="true"] { color: var(--board-secondary); text-decoration: line-through; }
.dsh-wp-work-pending-list { display: grid; gap: 0; }
.dsh-wp-work-pending-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 8px;
  margin-inline: -8px;
  border-radius: 8px;
  min-width: 0;
}
.dsh-wp-work-pending-item + .dsh-wp-work-pending-item {
  border-top: 1px solid var(--border-card, var(--board-card-border));
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}
.dsh-wp-work-pending-item:hover { background: var(--board-hover); }
.dsh-wp-work-pending-item .dsh-wp-work-pending-check { margin-top: 2.5px; }
.dsh-wp-work-pending-copy { flex: 1; min-width: 0; display: grid; gap: 3px; }
.dsh-wp-work-section-head-actions { display: inline-flex; align-items: center; gap: 2px; flex: none; }
.dsh-wp-work-task-actions { margin-block-start: 4px; }
.dsh-wp-work-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; }
.dsh-wp-work-search {
  flex: 1 1 176px;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-inline: 10px;
  min-height: 32px;
  height: 32px;
  border: 1px solid var(--board-card-border);
  border-radius: 8px;
  background: var(--board-card);
  color: var(--board-secondary);
  font-size: 13px;
}
.dsh-wp-work-search svg { flex: none; }
.dsh-wp-work-search input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; }
.dsh-wp-work-search:focus-within { outline: 2px solid var(--dsw-alias-focus-ring, var(--dsw-alias-state-business-primary)); }
.dsh-wp-work-search input:focus-visible { outline: none; }
.dsh-wp-work-scope { display: flex; flex-wrap: wrap; gap: 4px 16px; }
.dsh-wp-work-scope > button, .dsh-wp-work-quiet {
  min-height: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  cursor: pointer;
}
.dsh-wp-work-quiet {
  font-size: 13px;
  white-space: nowrap;
  padding: 2px 6px;
  margin-inline: -6px;
  border-radius: 6px;
  transition: background 0.12s ease, color 0.12s ease;
}
.dsh-wp-work-scope > button { color: var(--board-secondary); }
.dsh-wp-work-scope > button:hover, .dsh-wp-work-scope > button[aria-pressed="true"] { color: var(--dsw-alias-label-primary); }
.dsh-wp-work-quiet[aria-pressed="true"] { font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsh-wp-work-quiet:hover:not(:disabled) { background: var(--board-well); color: var(--dsw-alias-label-primary); }
.dsh-wp-work-quiet:disabled { opacity: .48; cursor: default; }
.dsh-wp-work-calendar-page { display: grid; gap: 16px; }
.dsh-wp-work-calendar {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0;
  border: 1px solid var(--board-divider);
  border-radius: 12px;
  overflow: hidden;
}
.dsh-wp-work-calendar .dsh-wp-work-weekday {
  padding: 6px 4px;
  border-bottom: 1px solid var(--board-divider);
  text-align: center;
  color: var(--board-secondary);
  font-size: 12px;
}
.dsh-wp-work-calendar > button {
  display: grid;
  align-content: start;
  gap: 4px;
  min-width: 0;
  min-height: 76px;
  padding: 6px 8px;
  border: none;
  border-right: 1px solid var(--board-divider);
  border-bottom: 1px solid var(--board-divider);
  border-radius: 0;
  color: inherit;
  background: transparent;
  font: inherit;
  font-variant-numeric: tabular-nums;
  text-align: start;
  cursor: pointer;
}
.dsh-wp-work-calendar > button:nth-child(7n) { border-right: none; }
.dsh-wp-work-calendar > button:nth-last-child(-n+7) { border-bottom: none; }
.dsh-wp-work-calendar > button:hover { background: var(--board-hover); }
.dsh-wp-work-calendar > button[data-outside] { color: var(--board-secondary); }
.dsh-wp-work-calendar > button[aria-current] { box-shadow: inset 0 0 0 1px var(--board-edge); font-weight: 500; }
.dsh-wp-work-calendar > button[aria-pressed="true"] { background: var(--board-selected); }
.dsh-wp-work-calendar-event, .dsh-wp-work-calendar-count {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 16px;
}
.dsh-wp-work-calendar-event {
  padding-inline: 4px;
  border-radius: 999px;
  background: var(--board-hover);
}
.dsh-wp-work-calendar-count { color: var(--board-secondary); padding-inline: 4px; }
.dsh-wp-work-edit label, .dsh-wp-work-sync label { display: grid; min-width: 0; gap: 4px; }
.dsh-wp-work-date-trigger { display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; }
.dsh-wp-work-date-cell { display: flex; align-items: center; }
.dsh-wp-work-date-cell .dsh-wp-work-date-inline {
  padding: 2px 6px;
  margin-inline: -6px;
  border-radius: 6px;
  border: 0;
  background: none;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease;
}
.dsh-wp-work-date-cell[data-empty="true"] .dsh-wp-work-date-inline { color: var(--board-secondary); }
.dsh-wp-work-date-cell .dsh-wp-work-date-inline:hover:not(:disabled) { background: var(--board-well); color: var(--dsw-alias-label-primary); }
.dsh-wp-work-date-cell .dsh-wp-work-date-inline:disabled { cursor: default; opacity: .5; }
.dsh-wp-work-date-picker {
  z-index: 2147483646;
  width: 248px;
  box-sizing: border-box;
  padding: 8px;
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.12));
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-alias-shadow-m, 0 12px 32px rgba(15, 23, 42, 0.14));
}
.dsh-wp-work-date-picker :is(header, footer) { display: flex; justify-content: space-between; align-items: center; gap: 4px; }
.dsh-wp-work-date-picker header button { width: 28px; min-width: 28px; height: 28px; padding: 0; }
.dsh-wp-work-date-picker footer button { flex: 1; }
.dsh-wp-work-date-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; margin-block: 8px; text-align: center; }
.dsh-wp-work-date-grid span { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-wp-work-date-grid button {
  height: 30px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 12px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.dsh-wp-work-date-grid button[data-outside] { color: var(--dsw-alias-label-secondary); }
.dsh-wp-work-date-grid button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-wp-work-date-grid button[aria-current]:not([aria-pressed="true"]) { border-color: var(--dsw-alias-border-l2); }
.dsh-wp-work-date-grid button[aria-pressed="true"] { background: var(--dsw-alias-interactive-bg-active); }
.dsh-wp-work-date-picker button:focus-visible { outline: 2px solid var(--dsw-alias-focus-ring, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }
.dsh-wp-board-progress {
  display: grid;
  gap: 8px;
  padding-block: 8px 4px;
}
.dsh-wp-board-progress-heading > span { color: var(--board-secondary); font-size: 13px; font-variant-numeric: tabular-nums; }
.dsh-wp-board-progress-heading strong { color: var(--dsw-alias-label-primary); font-weight: 500; }
.dsh-wp-board-progress progress {
  appearance: none;
  display: block;
  width: 100%;
  height: 5px;
  border: 0;
  overflow: hidden;
  border-radius: 999px;
  background: var(--board-well);
}
.dsh-wp-board-progress progress::-webkit-progress-bar { background: var(--board-well); }
.dsh-wp-board-progress progress::-webkit-progress-value { background: var(--dsw-alias-state-success-primary); border-radius: 999px; }
.dsh-wp-board-progress-meta { display: flex; flex-wrap: wrap; gap: 8px 16px; }
.dsh-wp-board [data-task-state="todo"] { --board-state: var(--dsw-alias-state-idle-primary); }
.dsh-wp-board [data-task-state="active"] { --board-state: var(--dsw-alias-state-business-primary); }
.dsh-wp-board [data-task-state="review"] { --board-state: var(--dsw-alias-state-warn-primary); }
.dsh-wp-board [data-task-state="done"] { --board-state: var(--dsw-alias-state-success-primary); }
.dsh-wp-board-project-review, .dsh-wp-board-progress-meta > span { display: inline-flex; align-items: center; gap: 6px; }
.dsh-wp-board-project-review::before, .dsh-wp-board-progress-meta > span::before, .dsh-wp-board-state::before {
  content: '';
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--board-state, var(--board-secondary));
}
.dsh-wp-board-lead, .dsh-wp-board-form {
  border: 1px solid var(--board-divider);
  border-radius: 12px;
  padding: 12px;
}
.dsh-wp-board-lead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 16px;
  background: var(--board-canvas);
}
.dsh-wp-board-lead-copy { display: grid; gap: 4px; flex: 1 1 164px; min-width: 0; }
.dsh-wp-board-lead-copy .dsh-wp-board-meta { word-break: keep-all; overflow-wrap: anywhere; }
.dsh-wp-board-lead-copy button { display: inline-flex; gap: 8px; align-items: center; justify-self: start; }
.dsh-wp-board-lead-copy svg { flex: none; color: var(--board-secondary); }
.dsh-wp-board-unset { color: var(--board-secondary); }
.dsh-wp-board-form { display: grid; gap: 16px; }
.dsh-wp-board-fields { display: grid; gap: 12px; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
.dsh-wp-board-fields > label, .dsh-wp-board-field { display: grid; gap: 4px; min-width: 0; }
.dsh-wp-board-check { display: inline-flex; align-items: center; gap: 8px; width: fit-content; min-height: 32px; }
.dsh-wp-board-check input { width: 16px; height: 16px; margin: 0; }
.dsh-wp-board-roles { display: flex; flex-wrap: wrap; gap: 4px 16px; min-width: 0; margin: 0; padding: 4px 12px; border: 1px solid var(--board-divider); border-radius: 12px; }
.dsh-wp-board-form-actions { justify-content: flex-end; }
.dsh-wp-board-empty {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 8px;
  min-height: 148px;
  padding: 24px 16px;
  color: var(--board-secondary);
  text-align: center;
  overflow-wrap: anywhere;
}
.dsh-wp-board-empty p { margin: 0; }
.dsh-wp-board > .dsh-wp-board-empty { flex: 1; }
.dsh-wp-board-notice { margin: 0; padding: 12px; border: 1px solid var(--board-divider); border-radius: 12px; color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }
.dsh-wp-board-table-scroll { overflow-x: auto; margin-inline: -8px; }
.dsh-wp-board-table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; text-align: start; }
.dsh-wp-board-table :is(th, td) { padding: 8px 8px; overflow-wrap: anywhere; }
.dsh-wp-board-table :is(th, td):first-child { padding-inline-start: 8px; }
.dsh-wp-board-table :is(th, td):last-child { padding-inline-end: 8px; }
.dsh-wp-board-table th { color: var(--board-secondary); font-size: 13px; line-height: 18px; font-weight: 500; text-align: start; border-bottom: 1px solid var(--board-edge); }
.dsh-wp-board-table .dsh-wp-board-model-column { width: 20%; color: var(--board-secondary); }
.dsh-wp-board-table .dsh-wp-board-state-column { width: 120px; }
.dsh-wp-board-table .dsh-wp-board-due-column { width: 112px; font-variant-numeric: tabular-nums; }
.dsh-wp-board-table .dsh-wp-board-sync-column { width: 88px; }
.dsh-wp-work-sync-target { display: block; }
.dsh-wp-board-table td { height: 42px; padding: 6px 8px; font-size: 13px; transition: background 0.12s ease; }
.dsh-wp-board-table tbody td:first-child { border-radius: 8px 0 0 8px; }
.dsh-wp-board-table tbody td:last-child { border-radius: 0 8px 8px 0; }
.dsh-wp-board-table tbody tr:hover > td { background: var(--board-hover); }
.dsh-wp-board-task, .dsh-wp-board-task-name {
  display: inline-block;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 400;
  line-height: 20px;
  text-align: start;
  overflow-wrap: anywhere;
}
.dsh-wp-board-task { border-radius: 4px; cursor: pointer; }
.dsh-wp-board-task-meta { margin-top: 2px; }
.dsh-wp-board-task-error { margin-top: 4px; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; }
.dsh-wp-board-model-inline, .dsh-wp-board-due-inline { display: none; }
.dsh-wp-board-state { position: relative; }
.dsh-wp-board-state::before { position: absolute; inset-inline-start: 12px; top: 50%; transform: translateY(-50%); pointer-events: none; z-index: 1; }
.dsh-wp-board-state-select { padding-left: 26px !important; padding-inline-start: 26px !important; }
.dsh-wp-board-state-label { padding-inline-start: 26px; }
.dsh-wp-board-state-label { display: block; padding-block: 8px; font-size: 13px; }
@container workplace-overview (width < 680px) {
  .dsh-wp-board-layout { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .dsh-wp-board-projects { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 16px; border-inline-end: 0; border-bottom: 1px solid var(--board-divider); }
  .dsh-wp-board-projects-heading { flex: none; padding: 0; }
  .dsh-wp-board-projects > .dsh-wp-board-form { flex: 1 0 100%; margin: 8px 0; }
  .dsh-wp-board-project-list:not(.dsh-wp-board-project-index) { display: none; }
  .dsh-wp-board-project-picker { display: block; flex: 1; min-width: 0; }
  .dsh-wp-board-content { scroll-padding-block-start: 0; }
  .dsh-wp-board-project-header { position: static; }
  .dsh-wp-work-tabs > button { min-height: 40px; }
}
@container workplace-content (width < 560px) {
  .dsh-wp-board-table .dsh-wp-board-model-column { display: none; }
  .dsh-wp-board-model-inline { display: inline; }
}
@container workplace-content (width < 460px) {
  .dsh-wp-board-table .dsh-wp-board-due-column { display: none; }
  .dsh-wp-board-due-inline { display: block; }
  .dsh-wp-board-table .dsh-wp-board-sync-column { width: 64px; }
  .dsh-wp-file-meta { flex-direction: column; align-items: end; gap: 0; }
}
@container workplace-overview (width < 425px) {
  .dsh-wp-board-project-identity { flex-basis: 100%; }
  .dsh-wp-work-calendar > button { padding-inline: 2px; }
  .dsh-wp-board-fields { grid-template-columns: minmax(0, 1fr); }
}
.dsh-wp-split-header {
  box-sizing: border-box;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 60px;
  padding-inline: max(16px, var(--dsh-frame-leading-clearance, 0px)) 16px;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-split-header .dsh-wp-split-back {
  flex: none;
  width: 32px;
  height: 32px;
  padding: 0;
  border-radius: 12px;
}
.dsh-wp-split-header h2 {
  min-width: 0;
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 两个工作区入口共用内容宽度、选择器和页签。 */
.dsh-wp-board .dsh-wp-board-inner { margin-inline: auto; }
.dsh-wp-split-header.dsh-wp-board-header {
  justify-content: space-between;
  background: var(--board-canvas);
  min-height: 40px;
  height: 44px;
  padding: 0 var(--board-gutter);
  border-bottom: 0;
}
.dsh-wp-board :is(.dsh-wp-board-project-drawer, .dsh-wp-board-register-bar) {
  padding-inline: var(--board-gutter);
}
.dsh-wp-board .dsh-wp-board-crumb-ws {
  margin-inline-start: -8px;
  max-width: min(180px, 28cqw);
  font-size: 14px;
  font-weight: 400;
}
.dsh-wp-board .dsh-wp-board-crumb-project-wrap {
  flex-shrink: 0;
  max-width: calc(100% - min(180px, 28cqw) - 14px);
}
.dsh-wp-board .dsh-wp-board-crumb-project {
  height: 32px;
  font-size: 16px;
  line-height: 22px;
}
.dsh-wp-board .dsh-wp-board-crumb-project > svg:last-child {
  width: 14px;
  height: 14px;
  color: var(--board-secondary);
}
.dsh-wp-board .dsh-wp-board-project-menu { width: min(340px, 100cqw - min(180px, 28cqw) - 60px); }
.dsh-wp-board .dsh-wp-board-header-actions { gap: 4px; }
.dsh-wp-board .dsh-wp-board-header-actions .dsh-wp-board-more {
  width: 28px;
  height: 28px;
  min-width: 0;
  padding: 0;
  color: var(--board-secondary);
}
.dsh-wp-board .dsh-wp-board-header-actions svg { width: 16px; height: 16px; }
.dsh-wp-board .dsh-wp-work-tabs {
  gap: 36px;
  box-shadow: inset 0 -1px var(--board-card-border);
}
.dsh-wp-board .dsh-wp-work-tabs > button { min-height: 44px; font-size: 14px; }
.dsh-wp-board-command-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
@container workplace-overview (max-width: 640px) {
  .dsh-wp-board .dsh-wp-work-tabs { gap: 28px; }
}
@container workplace-overview (max-width: 420px) {
  .dsh-wp-board .dsh-wp-work-tabs { gap: 20px; }
}
.dsh-wp-split-header.dsh-wp-board-header h2 {
  flex: 1;
  font-size: 16px;
  line-height: 22px;
  font-weight: 500;
  letter-spacing: -0.01em;
}
.dsh-wp-split-body {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  min-width: 0;
  min-height: 0;
  flex: 1;
}
.dsh-wp-split-pane {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding-inline: 12px;
}
.dsh-wp-split-pane + .dsh-wp-split-pane {
  border-inline-start: 1px solid var(--dsw-alias-border-l2);
}
/* 每栏工具条：会话下拉 + 新对话 + 全屏（可选的交接到对侧）恒为一横排。
   flex:1 + min-width:0 让下拉吃掉剩余宽度，按钮组用 flex:none 不被压扁。 */
.dsh-wp-split-toolbar {
  box-sizing: border-box;
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 4px 8px;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
}
.dsh-wp-split-select {
  box-sizing: border-box;
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-split-action {
  box-sizing: border-box;
  flex: none;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-wp-split-action:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-split-action:disabled {
  cursor: default;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-split-icon-btn {
  box-sizing: border-box;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
}
.dsh-wp-split-icon-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-split-icon-btn:disabled {
  cursor: default;
  opacity: .5;
}
.dsh-wp-split-error {
  flex: none;
  padding: 8px 4px 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-state-error-primary);
}
/* 右栏空白新建态：单会话开双列时的引导，不画卡片不叠阴影。 */
.dsh-wp-split-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 0;
  padding: 24px 16px;
  text-align: center;
}
.dsh-wp-split-empty-title {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-split-empty-note {
  margin: 0;
  max-width: 280px;
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-split-empty-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}
/* 一级入口「双列对话」：与 + 新建会话 同高（28px）并排，图标 14px 留 6px 间隙。 */
.dsh-wp-board-split {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 12px;
  line-height: 18px;
}
/* 「会话」页每行的「右栏对照」：紧凑次级动作，不与主按钮抢视觉重量。 */
.dsh-wp-work-compare,
.dsh-wp-work-handoff {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--board-card-border, var(--dsw-alias-border-l2));
  border-radius: 6px;
  background: var(--board-card, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-wp-work-compare:hover:not(:disabled),
.dsh-wp-work-handoff:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-work-compare:disabled,
.dsh-wp-work-handoff:disabled {
  opacity: 0.48;
  cursor: default;
}
.dsh-wp-split-select:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-split-options [role="option"] {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsh-wp-split-options [role="option"]:hover:not([aria-selected="true"]) {
  background: var(--dsw-alias-interactive-bg-hover) !important;
}
.dsh-wp-split-chat {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}
.dsh-wp-split-chat > [data-conversation-content] {
  height: 100%;
  min-width: 0;
}
.dsh-wp-handoff-modal {
  box-sizing: border-box;
  width: min(440px, calc(100vw - 32px));
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
  box-shadow: var(--dsw-elevation-modal, 0 12px 32px rgba(0, 0, 0, 0.16));
}
.dsh-wp-handoff-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dsh-wp-handoff-title {
  margin: 0;
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-handoff-note {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-handoff-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-handoff-field input[type="text"],
.dsh-wp-handoff-field textarea {
  box-sizing: border-box;
  width: 100%;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-handoff-field input[type="text"]:focus-visible,
.dsh-wp-handoff-field textarea:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}
.dsh-wp-handoff-field textarea {
  min-height: 68px;
  resize: vertical;
}
.dsh-wp-handoff-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 2px;
}
.dsh-wp-handoff-check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: fit-content;
  min-height: 22px;
  margin: 0;
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  user-select: none;
}
.dsh-wp-handoff-check input[type="checkbox"] {
  width: 14px;
  height: 14px;
  margin: 0;
  flex: none;
  accent-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-label-primary));
  cursor: pointer;
}
.dsh-wp-handoff-error {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-state-error-primary, var(--dsw-alias-state-error, #d93025));
}
.dsh-wp-handoff-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 4px;
}
.dsh-wp-dispatch-op-btn {
  height: 26px;
  padding: 0 8px;
  font-size: 12px;
  line-height: 18px;
  border-radius: 6px;
}
/* 文件夹会话：单一标题区分隔线，正文与控件共享 16px 主布局线。 */
[data-dsh-workplace-tab] .dsh-wp-folder-sessions {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
}
.dsh-wp-folder-sessions-header {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-2) var(--page-gutter);
  border-bottom: 1px solid var(--plugin-edge);
}
.dsh-wp-folder-sessions-header > div { min-width: 0; }
.dsh-wp-folder-sessions-header h2 {
  font-size: 16px;
  line-height: 22px;
  font-weight: 500;
  margin: 0;
}
.dsh-wp-folder-sessions-header p {
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-wp-folder-sessions-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-2) var(--page-gutter);
  overflow: auto;
}
.dsh-wp-folder-sessions-tools, .dsh-wp-folder-sessions-form form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
[data-dsh-workplace-tab] .dsh-wp-folder-sessions-tools .dsh-wp-folder-session-create {
  height: 24px;
  min-height: 24px;
  padding: 0 6px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 18px;
}
.dsh-wp-folder-sessions-form {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-folder-sessions-form form { width: 100%; }
.dsh-wp-folder-sessions-form :is(input, select) {
  flex: 1 1 156px;
  min-width: 0;
  max-width: 100%;
  height: 28px;
  padding: 0 var(--space-2);
  border: 1px solid var(--plugin-edge);
  border-radius: 8px;
  background: var(--dsw-alias-bg-primary);
  color: inherit;
  font: inherit;
}
.dsh-wp-folder-sessions-meta {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-wp-folder-sessions-error {
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.dsh-wp-folder-session-list {
  padding: 0;
  margin: 0;
  list-style: none;
}
.dsh-wp-folder-session-list li {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  min-height: var(--object-row);
  margin-inline: calc(-1 * var(--space-2));
  padding-inline: var(--space-2);
  border-radius: 8px;
}
.dsh-wp-folder-session-list li:hover,
.dsh-wp-folder-session-list li:focus-within { background: var(--plugin-interactive-hover); }
.dsh-wp-folder-session-list li[data-current] { background: var(--plugin-interactive-selected); }
.dsh-wp-folder-session-title {
  flex: 1;
  min-width: 0;
  align-self: stretch;
  border: none;
  padding: 0;
  background: transparent;
  color: inherit;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
  cursor: pointer;
}
.dsh-wp-folder-session-list .dsh-wp-tab-icon-btn { flex: none; }
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-files-status {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  padding: var(--space-2) var(--space-3);
  margin: 0 var(--page-gutter) var(--space-3);
  overflow-wrap: anywhere;
}
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-refresh-spinning svg {
  animation: dsh-wp-refresh-spin .5s linear infinite;
}
@keyframes dsh-wp-refresh-spin {to {
  transform: rotate(360deg);
} }
/* 刷新闪烁只改透明度，不动布局与文字坐标（2.0 §2.4）。 */
:where([data-dsh-workplace-tab], [data-dsh-workplace-dialog], [data-dsh-workplace-menu-actions]) .dsh-wp-tree-flash {
  animation: dsh-wp-tree-flash .5s ease-out;
}
@keyframes dsh-wp-tree-flash {from {
  opacity: .55;
} }
@media (prefers-reduced-motion: reduce) {:is(.dsh-wp-refresh-spinning svg, .dsh-wp-tree-flash) {
  animation: none;
} }
/* 宿主 Files 标题栏入口维持宿主尺寸；胶囊图标继承文件图标原色。 */
.dsh-wp-files-entry {
  display: contents;
}
.dsh-wp-files-tool {
  width: 28px;
  height: 28px;
  padding: 4px;
  border: none;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  font: inherit;
}
.dsh-wp-files-tool svg {
  width: 16px;
  height: 16px;
}
.dsh-wp-files-tool:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-files-tool:focus-visible {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
.dsh-wp-orchestration-builtin {
  display: grid;
  gap: 4px;
  padding: 10px 12px;
  border: 0;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
}
/* 主工作台：微灰画布 + 纯白卡片层级 + 语义状态胶囊 + 居中模态弹窗 */
.dsh-wp-board .dsh-wp-board-crumb-project > svg,
.dsh-wp-board .dsh-wp-board-drawer-card svg,
.dsh-wp-board .dsh-wp-board-project-list button > svg,
.dsh-wp-board .dsh-wp-board-project-identity > svg,
.dsh-wp-board .dsh-wp-main-files .dsh-wp-tree-dir > .dsh-wp-tree-icon > svg {
  filter: saturate(0.45) brightness(0.95);
}
.dsh-wp-work-section {
  background: var(--board-card, var(--dsw-alias-bg-layer-1, #ffffff));
  border: 1px solid var(--board-card-border, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08)));
  border-radius: 10px;
  padding: 12px 14px;
  box-shadow: none;
}
.dsh-wp-work-sessions-list {
  margin-top: 10px;
  display: grid;
  gap: 0;
}
.dsh-wp-work-sessions-list .dsh-wp-work-action-row {
  padding: 0 8px;
  margin-inline: -8px;
  gap: 6px;
  border-radius: 8px;
  transition: background 0.12s ease;
}
.dsh-wp-work-sessions-list .dsh-wp-work-action-row + .dsh-wp-work-action-row {
  border-top: 1px solid var(--board-card-border);
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}
.dsh-wp-work-sessions-list .dsh-wp-work-action-row:hover,
.dsh-wp-work-sessions-list .dsh-wp-work-action-row:focus-within {
  background: var(--board-hover);
}
.dsh-wp-work-sessions-list .dsh-wp-work-compare,
.dsh-wp-work-sessions-list .dsh-wp-work-handoff,
.dsh-wp-work-sessions-list .dsh-wp-work-entry-arrow {
  opacity: 0;
  transition: opacity 0.12s ease;
}
.dsh-wp-work-sessions-list .dsh-wp-board-more {
  opacity: 0.45;
  transition: opacity 0.12s ease;
}
.dsh-wp-work-sessions-list :is(.dsh-wp-work-action-row:hover, .dsh-wp-work-action-row:focus-within) :is(.dsh-wp-work-compare, .dsh-wp-work-handoff, .dsh-wp-work-entry-arrow, .dsh-wp-board-more) {
  opacity: 1;
}
@media (hover: none) {
  .dsh-wp-work-sessions-list :is(.dsh-wp-work-compare, .dsh-wp-work-handoff, .dsh-wp-work-entry-arrow, .dsh-wp-board-more) {
    opacity: 1;
  }
}
.dsh-wp-work-lead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #18181b) 4%, var(--dsw-alias-bg-layer-1, #ffffff));
  border: 1px solid transparent;
  border-radius: 10px;
  padding: 10px 14px;
  box-shadow: none;
}
.dsh-wp-work-lead-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-wp-work-lead-control {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex: none;
}
.dsh-wp-mode-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--board-card-border, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1)));
  background: var(--board-well, var(--dsw-alias-bg-layer-2, #f3f4f6));
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background .15s ease, border-color .15s ease, color .15s ease;
}
.dsh-wp-mode-pill:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-mode-pill[data-lead-mode="lead"] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 10%, transparent);
  color: var(--dsw-alias-state-business-primary, #4D6BFE);
}
.dsh-wp-mode-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: currentColor;
}
.dsh-wp-work-dispatches {
  display: grid;
  gap: 0;
}
.dsh-wp-work-dispatch {
  display: grid;
  gap: 5px;
  padding: 9px 8px;
  margin-inline: -8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  transition: background .15s ease;
}
.dsh-wp-work-dispatch + .dsh-wp-work-dispatch {
  border-top: 1px solid var(--board-card-border, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07)));
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}
.dsh-wp-work-dispatch:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.025));
}
.dsh-wp-work-dispatch-row {
  min-height: 26px;
  gap: 6px 10px;
}
.dsh-wp-work-dispatch-title button {
  font-size: 13px;
  line-height: 18px;
}
.dsh-wp-work-carrier {
  font-size: 11px;
  color: var(--board-secondary);
  opacity: 0.85;
}
.dsh-wp-dispatch-accept-btn {
  color: #15803d;
  border-color: rgba(21, 128, 61, 0.28);
  background: rgba(34, 197, 94, 0.09);
}
.dsh-wp-dispatch-accept-btn:hover:not(:disabled) {
  background: rgba(34, 197, 94, 0.16);
  border-color: rgba(21, 128, 61, 0.42);
}
.dsh-wp-state-pill {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
  color: var(--board-secondary);
}
.dsh-wp-state-pill[data-task-state="active"] {
  color: var(--dsw-alias-state-business-primary, #4D6BFE);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 10%, transparent);
  border-color: transparent;
}
.dsh-wp-state-pill[data-task-state="review"] {
  color: #b45309;
  background: rgba(245, 158, 11, 0.14);
  border-color: transparent;
}
.dsh-wp-state-pill[data-task-state="done"] {
  color: #15803d;
  background: rgba(34, 197, 94, 0.13);
  border-color: transparent;
}
/* 待答复是「整条流水线卡在律师身上」的状态，用琥珀色与运行中的蓝区分；色值走警告 Token。 */
.dsh-wp-state-pill[data-task-state="waiting"] {
  color: var(--dsw-alias-state-warning-primary, #b45309);
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 18%, transparent);
  border-color: transparent;
}
.dsh-wp-state-pill[data-task-state="blocked"],
.dsh-wp-state-pill[data-task-state="interrupted"],
.dsh-wp-state-pill[data-task-state="cancelled"] {
  color: var(--board-secondary);
  background: var(--dsw-alias-bg-layer-2, #f2f3f5);
  border-color: transparent;
}
/* 交付版本沿用原批次徽标，批次号移至任务类型提示。 */
.dsh-wp-run-badge {
  flex: none;
  font-size: 11px;
  line-height: 16px;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--board-well);
  color: var(--board-secondary);
  font-family: ui-monospace, monospace;
}
.dsh-wp-work-question {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 26%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 7%, transparent);
}
.dsh-wp-work-question-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-wp-work-question-text {
  margin: 0;
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.dsh-wp-work-question-options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dsh-wp-work-question-options > button {
  min-height: 26px;
  max-width: 100%;
  padding: 2px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 18px;
  white-space: normal;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.dsh-wp-work-question-options > button:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-work-question-reply {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-wp-work-question-reply > input {
  flex: 1 1 180px;
  min-width: 0;
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
}
.dsh-wp-work-file-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-height: 24px;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid var(--board-card-border, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.09)));
  background: var(--board-surface, var(--dsw-alias-bg-layer-1, #ffffff));
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 16px;
  cursor: pointer;
}
.dsh-wp-work-file-chip:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  border-color: var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.16));
}
.dsh-wp-work-file-chip-icon { flex: none; color: var(--board-secondary); }
.dsh-wp-work-schedule-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}
.dsh-wp-work-calendar-card {
  display: grid;
  gap: 10px;
}
.dsh-wp-work-calendar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-wp-work-calendar-nav {
  display: flex;
  align-items: center;
  gap: 10px;
}
.dsh-wp-work-calendar-nav-group {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  padding: 2px;
  border-radius: 7px;
  background: var(--board-well);
}
.dsh-wp-work-calendar-nav-btn {
  height: 24px !important;
  min-height: 24px !important;
  padding: 0 8px !important;
  border-radius: 5px !important;
  font-size: 12px !important;
}
.dsh-wp-work-calendar-day {
  display: grid;
  gap: 6px;
  padding-top: 10px;
  border-top: 1px solid var(--board-card-border, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07)));
}
.dsh-wp-work-calendar-day h5 {
  margin: 0;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-work-calendar {
  border-color: var(--board-card-border);
  border-radius: 8px;
}
.dsh-wp-work-calendar > button {
  min-height: 42px;
  padding: 5px 6px;
  font-size: 12px;
  gap: 3px;
}
.dsh-wp-work-calendar > button[data-outside] {
  opacity: 0.42;
}
.dsh-wp-work-calendar-daynum {
  display: inline-block;
  font-size: 12px;
  line-height: 16px;
}
.dsh-wp-work-calendar > button[aria-current="date"] {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 14%, var(--board-card));
  color: var(--dsw-alias-state-business-primary, #4D6BFE);
  font-weight: 500;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 28%, transparent);
}
.dsh-wp-work-calendar > button[aria-current="date"]:hover {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 19%, var(--board-card));
}
.dsh-wp-work-calendar > button[aria-current="date"][aria-pressed="true"] {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 18%, var(--board-card));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 42%, transparent);
}
.dsh-wp-work-calendar > button[aria-current="date"] .dsh-wp-work-calendar-event {
  color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--board-card) 82%, transparent);
}
.dsh-wp-work-calendar > button[aria-pressed="true"]:not([aria-current="date"]) {
  background: var(--board-well);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-label-primary, #18181b) 18%, transparent);
}
.dsh-wp-work-calendar-event {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--board-well);
  font-size: 11px;
  line-height: 15px;
}
.dsh-wp-board-state-column {
  min-width: 120px;
}
.dsh-wp-board-state-select {
  min-width: 108px;
}
.dsh-wp-work-scope {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 32px;
  padding: 2px;
  border-radius: 8px;
  background: var(--board-well);
}
.dsh-wp-work-scope > button {
  height: 28px;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 18px;
  color: var(--board-secondary);
  text-decoration: none !important;
}
.dsh-wp-work-scope > button[aria-pressed="true"] {
  background: var(--board-card);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}
.dsh-wp-work-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(2px);
}
.dsh-wp-work-modal-backdrop > .dsh-wp-board-form,
.dsh-wp-work-modal-card {
  width: min(500px, 100%);
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 20px 22px;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.16);
}
/* 管理工作区：macOS 设置风（微灰画布 + 纯白分组卡片 + 分段控件 + 品牌蓝 Switch） */
.dsh-wp-dialog-body:not(.dsh-wp-dialog-picking) {
  background: var(--dsw-alias-bg-layer-2, #f4f5f7);
}
.dsh-wp-settings-stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 18px;
}
.dsh-wp-settings-group {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 8px;
}
.dsh-wp-settings-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 2px;
  min-height: 28px;
  min-width: 0;
}
.dsh-wp-settings-group-head h4,
.dsh-wp-dialog-body .dsh-wp-dialog-profile > h4,
.dsh-wp-dialog-body .dsh-wp-dialog-skill-section h4 {
  margin: 0;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-dialog-body .dsh-wp-dialog-profile > h4 {
  padding: 0 2px;
  margin-block-end: 8px;
}
.dsh-wp-dialog-body .dsh-wp-dialog-skill-section h4 {
  padding: 0 2px;
}
/* 方案 B：管理工作区内的 Profile 卡片统一为外置分组标题 + 纯白无横线卡片 */
.dsh-wp-dialog-body .wsp7k_card:has(> .wsp7k_cardHead) {
  background: transparent;
  border: 0;
  padding: 0;
  border-radius: 0;
  display: grid;
  gap: 8px;
}
.dsh-wp-dialog-body .wsp7k_card:has(> .wsp7k_cardHead) > .wsp7k_cardHead {
  padding: 0 2px;
  border-bottom: 0;
  min-height: 20px;
}
.dsh-wp-dialog-body .wsp7k_card:has(> .wsp7k_cardHead) > .wsp7k_cardHead .wsp7k_cardTitle {
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-dialog-body .wsp7k_card:has(> .wsp7k_cardHead) > .wsp7k_cardBody {
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07));
  border-radius: 12px;
  padding: 16px 18px;
}
.dsh-wp-dialog-body .wsp7k_card:not(:has(> .wsp7k_cardHead)) {
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07));
  border-radius: 12px;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.dsh-wp-dialog-body .wsp7k_cardBody {
  min-width: 0;
}
.dsh-wp-settings-card {
  display: grid;
  gap: 12px;
  padding: 16px 18px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
}
.dsh-wp-settings-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.dsh-wp-settings-card-head h4 {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-settings-divider {
  height: 1px;
  background: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.06));
}
.dsh-wp-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 16px;
}
.dsh-wp-settings-row-copy {
  display: grid;
  gap: 2px;
  flex: 1 1 200px;
  min-width: 0;
}
.dsh-wp-settings-row-label {
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-settings-row-desc {
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-settings-control-fit {
  flex: 0 1 260px;
  min-width: 180px;
}
.dsh-wp-settings-group-body {
  display: grid;
  gap: 10px;
}
.dsh-wp-settings-archive {
  display: grid;
  gap: 8px;
  justify-items: start;
}
.dsh-wp-settings-empty-inline {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-wp-settings-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}
.dsh-wp-segmented {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, 0.07));
  border: 0;
}
.dsh-wp-segmented-item {
  height: 28px;
  padding: 0 12px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background .15s ease, color .15s ease, box-shadow .15s ease;
}
.dsh-wp-segmented-item:hover:not(:disabled):not([aria-pressed="true"]) {
  color: var(--dsw-alias-label-primary);
}
.dsh-wp-segmented-item[aria-pressed="true"] {
  background: var(--dsw-alias-label-primary, #18181b);
  color: var(--dsw-alias-bg-layer-1, #ffffff);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.14);
  cursor: default;
}
.dsh-wp-orchestration-rule-list {
  display: grid;
  gap: 0;
}
.dsh-wp-orchestration-rule-card {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 12px 0;
  border: 0;
  background: transparent;
}
.dsh-wp-orchestration-rule-card + .dsh-wp-orchestration-rule-card {
  border-top: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07));
}
.dsh-wp-orchestration-rule-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dsh-wp-orchestration-scenario {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.12));
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
}
.dsh-wp-orchestration-rule-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}
.dsh-wp-orchestration .dsh-wp-board-select {
  height: 34px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.12));
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1, #ffffff);
}
.dsh-wp-dialog-add-compact {
  height: 28px !important;
  min-height: 28px !important;
  padding: 0 10px !important;
  font-size: 12px !important;
  border-radius: 8px !important;
}
.dsh-wp-subagent-add-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.14));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  cursor: pointer;
}
.dsh-wp-subagent-add-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-wp-subagent-add-btn:disabled { opacity: .48; cursor: default; }
.dsh-wp-dialog-body .wsp7k_card:not(:has(> .wsp7k_cardHead)) > .wsp7k_cardBody {
  padding: 4px 18px !important;
  min-width: 0;
}
.dsh-wp-dialog-body .wsp7k_subCard {
  border: 0 !important;
  border-radius: 0 !important;
  padding: 12px 0 !important;
  background: transparent !important;
}
.dsh-wp-dialog-body .wsp7k_subCard + .wsp7k_subCard {
  border-top: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.07)) !important;
}
.dsh-wp-dialog-body .wsp7k_toggleSwitch {
  width: 34px !important;
  height: 20px !important;
  border: 0 !important;
  background: var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.18)) !important;
  transition: background .18s ease !important;
}
.dsh-wp-dialog-body .wsp7k_toggleSwitch[aria-checked="true"] {
  background: var(--dsw-alias-label-primary, #18181b) !important;
}
.dsh-wp-dialog-body .wsp7k_toggleSwitch::after {
  width: 16px !important;
  height: 16px !important;
  background: var(--dsw-alias-bg-layer-1, #ffffff) !important;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2) !important;
  transition: transform .18s ease !important;
}
.dsh-wp-dialog-body .wsp7k_toggleSwitch[aria-checked="true"]::after {
  transform: translateX(14px) !important;
}
.dsh-wp-dialog-tabs {
  position: relative;
}
.dsh-wp-dialog-tabs[data-indicator="ready"] [role="tab"][aria-selected="true"]::after {
  opacity: 0 !important;
}
.dsh-wp-dialog-tab-indicator {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 2px;
  border-radius: 999px;
  background: var(--dsw-alias-label-primary, #18181b);
  pointer-events: none;
}
.dsh-wp-dialog-tab-indicator[data-animated="true"] {
  transition: transform .22s cubic-bezier(.2, .8, .2, 1), width .22s cubic-bezier(.2, .8, .2, 1);
}
@media (prefers-reduced-motion: reduce) {
  .dsh-wp-dialog-tab-indicator { transition: none !important; }
}
/* 会话面板「新建与接续」分栏（方案 2A）：全部类名走 dsh-wp-sp-* 作用域，
   不覆盖宿主 .panel 或 [data-session-panel-row] 全局样式；行本体继承宿主原生行几何。 */
.dsh-wp-sp-root {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.dsh-wp-sp-segment {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px;
  box-sizing: border-box;
  height: 28px;
  padding: 2px;
  margin: 2px 6px 6px;
  border-radius: 8px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.06));
}
.dsh-wp-sp-seg-btn {
  height: 24px;
  min-width: 0;
  border: 0;
  border-radius: 6px;
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.dsh-wp-sp-seg-btn[aria-pressed="true"] {
  background: var(--dsw-alias-label-primary);
  color: var(--dsw-alias-label-primary-foreground, #ffffff);
}
.dsh-wp-sp-seg-btn:disabled { opacity: 0.5; cursor: default; }
.dsh-wp-sp-seg-btn:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color); outline-offset: -2px; }
.dsh-wp-sp-info {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex: none;
  border-radius: 50%;
  font-size: 12px;
  line-height: 14px;
  font-weight: 400;
}
.dsh-wp-sp-group {
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  color: var(--dsw-alias-label-tertiary);
  padding: 6px 8px 2px;
}
.dsh-wp-sp-row { min-width: 0; }
.dsh-wp-sp-body:disabled { cursor: default; }
.dsh-wp-sp-disabled { opacity: 0.45; }
.dsh-wp-sp-trailing {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
  max-width: 96px;
  min-width: 0;
}
.dsh-wp-sp-trailing-text {
  display: block;
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-wp-sp-quota {
  font-size: 11px;
  line-height: 15px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-wp-sp-quota[data-tone="low"] {
  color: var(--dsw-alias-state-warning-primary, #b45309);
}
.dsh-wp-sp-quota[data-tone="critical"] {
  color: var(--dsw-alias-state-error-primary, #dc2626);
}
.dsh-wp-sp-chevron { flex: none; color: var(--dsw-alias-label-tertiary); font-size: 14px; line-height: 14px; }
.dsh-wp-sp-expand {
  position: relative;
  z-index: 1;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-xs);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font-size: 14px;
  line-height: 14px;
  cursor: pointer;
}
.dsh-wp-sp-expand[aria-expanded="true"] { transform: rotate(90deg); }
.dsh-wp-sp-expand:focus-visible { outline-offset: -2px; }
.dsh-wp-sp-expand:disabled { opacity: 0.45; cursor: default; }
.dsh-wp-sp-models {
  display: flex;
  flex-direction: column;
  padding-left: 24px;
  padding-bottom: 2px;
}
.dsh-wp-sp-model {
  display: flex;
  align-items: center;
  height: 26px;
  min-width: 0;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  text-align: start;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-wp-sp-model:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-wp-sp-model:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color); outline-offset: -2px; }
.dsh-wp-sp-model:disabled { opacity: 0.45; cursor: default; }
.dsh-wp-sp-error {
  margin: 4px 8px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-state-error-primary, var(--dsw-alias-state-error, #d93025));
}
.dsh-wp-sp-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 28px;
  margin-top: 6px;
  padding: 6px 8px 0;
  border-top: 1px solid var(--dsw-alias-border-l2);
}
.dsh-wp-sp-footer > button {
  border: 0;
  background: transparent;
  padding: 2px 4px;
  border-radius: 6px;
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dsh-wp-sp-footer > button:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
.dsh-wp-sp-footer > button:disabled { opacity: 0.45; cursor: default; }
.dsh-wp-sp-footer > button:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color); outline-offset: -2px; }
.dsh-wp-sp-note {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 4px 8px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-wp-sp-link {
  border: 0;
  background: transparent;
  padding: 2px 4px;
  border-radius: 6px;
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary);
  text-decoration: underline;
  cursor: pointer;
}
.dsh-wp-sp-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(2px);
}
.dsh-wp-sp-modal-backdrop > .dsh-wp-handoff-modal { position: relative; z-index: 2147483000; }

`;
		/** Inject the styles once; a repeated call is a no-op. */
		function injectStyles() {
			if (typeof document === "undefined") return () => {};
			if (document.querySelector(`style[data-plugin-css="${TAG_ID}"]`) !== null) return () => {};
			const tag = document.createElement("style");
			tag.dataset.plugin = TAG_ID;
			tag.dataset.pluginCss = TAG_ID;
			tag.textContent = CSS;
			document.head.appendChild(tag);
			return () => {
				tag.remove();
			};
		}
		//#endregion
		//#region src/client/folder-sessions.tsx
		const noStatus = /* @__PURE__ */ new Map();
		const statusFallback = {
			getSnapshot: () => noStatus,
			subscribe: () => () => {}
		};
		function FolderSessions({ api, workspaceId, path, isWorkspaceRoot, currentSessionId, navigation, onBack }) {
			const [data, setData] = (0, react.useState)();
			const [error, setError] = (0, react.useState)();
			const [busy, setBusy] = (0, react.useState)(false);
			const [loading, setLoading] = (0, react.useState)(true);
			const [linking, setLinking] = (0, react.useState)(false);
			const [menu, setMenu] = (0, react.useState)(null);
			const [picked, setPicked] = (0, react.useState)("");
			const [handoffFile, setHandoffFile] = (0, react.useState)();
			const [reload, setReload] = (0, react.useState)(0);
			const summaries = navigation.useSessions((state) => state.byId);
			const status = navigation.status ?? statusFallback;
			const statuses = (0, react.useSyncExternalStore)(status.subscribe, status.getSnapshot);
			const workspaceList = navigation.workspaceList;
			const subscribeWorkspaces = (0, react.useCallback)((listener) => workspaceList.subscribe(listener), [workspaceList]);
			const workspaceSnapshot = (0, react.useCallback)(() => workspaceList.getSnapshot(), [workspaceList]);
			const members = (0, react.useSyncExternalStore)(subscribeWorkspaces, workspaceSnapshot).items.find((workspace) => workspace.workspaceId === workspaceId)?.sessionIds ?? [];
			const title = (id) => summaries[id]?.displayTitle ?? id;
			const ids = data?.ids ?? [];
			const choices = [...members].filter((id) => !ids.includes(id) && summaries[id] !== void 0).sort((a, b) => title(a).localeCompare(title(b)));
			(0, react.useEffect)(() => {
				let active = true;
				api.folderSessions(workspaceId, path).then((result) => {
					if (active) {
						setData(result);
						setError(void 0);
						setLoading(false);
					}
				}, (reason) => {
					if (active) {
						setError(reason instanceof Error ? reason.message : String(reason));
						setLoading(false);
					}
				});
				return () => {
					active = false;
				};
			}, [
				api,
				workspaceId,
				path,
				reload
			]);
			const change = async (operation) => {
				if (data === void 0 || busy || loading) return;
				setBusy(true);
				setError(void 0);
				try {
					const result = await api.changeFolderSession(workspaceId, path, operation);
					setData({
						...data,
						ids: result.ids
					});
					if (operation.action === "bind") {
						setPicked("");
						setLinking(false);
					}
					if (operation.action === "create" && result.sessionId !== void 0) {
						if (operation.handoffFile !== void 0) {
							setHandoffFile(void 0);
							if (result.handoffFile === void 0 || navigation.openHandoff === void 0) throw new Error("原生会话已创建，但未能填入交接草稿。可从列表打开该会话。");
							navigation.openHandoff(result.sessionId, result.handoffFile);
						} else navigation.openSession(result.sessionId);
					}
				} catch (reason) {
					setError(reason instanceof Error ? reason.message : String(reason));
				} finally {
					setBusy(false);
				}
			};
			const disabled = busy || loading;
			const canLinkCurrent = members.includes(currentSessionId) && !ids.includes(currentSessionId);
			const canHandoff = data?.canCreate && navigation.openHandoff !== void 0;
			const reloadList = () => {
				setLoading(true);
				setReload((value) => value + 1);
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dsh-wp-folder-sessions",
				"aria-label": "文件夹会话",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
					className: "dsh-wp-folder-sessions-header",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dsh-wp-tab-icon-btn",
						title: "返回文件夹",
						"aria-label": "返回文件夹",
						onClick: onBack,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconChevronLeftOutlineRegular, { size: 16 })
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: "文件夹会话" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						title: path,
						children: isWorkspaceRoot ? "根目录" : basename(path)
					})] })]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-folder-sessions-body",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-folder-sessions-tools",
							role: "group",
							"aria-label": "会话操作",
							children: [
								data?.canCreate && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
									variant: "primary",
									size: "sm",
									className: "dsh-wp-folder-session-create",
									disabled,
									onClick: () => void change({ action: "create" }),
									children: "在此新建会话"
								}),
								data !== void 0 && !data.implicitMembers && (canLinkCurrent || choices.length > 0 || linking) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
									variant: "outline",
									size: "sm",
									disabled,
									"aria-expanded": linking,
									onClick: () => {
										setLinking(!linking);
										setHandoffFile(void 0);
									},
									children: "关联会话"
								}),
								ids.length >= 1 && navigation.openSplit !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dsh-wp-tab-icon-btn",
									title: "双窗查看",
									"aria-label": "双窗查看",
									disabled,
									onClick: () => {
										try {
											navigation.openSplit?.(workspaceId, path, ids.map((id) => ({
												id,
												title: title(id)
											})), currentSessionId);
										} catch (reason) {
											setError(reason instanceof Error ? reason.message : String(reason));
										}
									},
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconCompareSplitOutlineRegular, { size: 16 })
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Menu, {
									open: menu === "toolbar",
									onClose: () => setMenu(null),
									align: "end",
									portal: true,
									dense: true,
									anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "dsh-wp-tab-icon-btn",
										title: "更多操作",
										"aria-label": "更多操作",
										"aria-haspopup": "menu",
										"aria-expanded": menu === "toolbar",
										disabled,
										onClick: () => setMenu(menu === "toolbar" ? null : "toolbar"),
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconEllipsisOutlineRegular, { size: 16 })
									}),
									items: [...canHandoff ? [{
										id: "handoff",
										label: "从交接文件新建"
									}] : [], {
										id: "refresh",
										label: "刷新",
										icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconRefreshOutlineRegular, { size: 14 })
									}],
									onSelect: (item) => {
										setMenu(null);
										if (item === "refresh") reloadList();
										if (item === "handoff") {
											setHandoffFile("");
											setLinking(false);
										}
									}
								})
							]
						}),
						error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							role: "alert",
							className: "dsh-wp-folder-sessions-error",
							children: error
						}),
						loading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							role: "status",
							className: "dsh-wp-folder-sessions-meta",
							children: "正在加载会话…"
						}),
						linking && !data?.implicitMembers && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-folder-sessions-form",
							children: [canLinkCurrent && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
								size: "sm",
								variant: "ghost",
								disabled,
								onClick: () => void change({
									action: "bind",
									sessionId: currentSessionId
								}),
								children: "关联当前会话"
							}), choices.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
								onSubmit: (event) => {
									event.preventDefault();
									if (choices.includes(picked)) change({
										action: "bind",
										sessionId: picked
									});
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
									"aria-label": "选择已有会话",
									disabled,
									value: choices.includes(picked) ? picked : "",
									onChange: (event) => setPicked(event.target.value),
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "",
										children: "选择已有会话"
									}), choices.map((id) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: id,
										children: title(id)
									}, id))]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
									type: "submit",
									variant: "outline",
									size: "sm",
									disabled: disabled || !choices.includes(picked),
									children: "关联"
								})]
							})]
						}),
						handoffFile !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-folder-sessions-form",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
								htmlFor: "dsh-wp-handoff-file",
								children: "交接文件相对路径"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
								onSubmit: (event) => {
									event.preventDefault();
									if (handoffFile.trim() !== "") change({
										action: "create",
										handoffFile: handoffFile.trim()
									});
								},
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										id: "dsh-wp-handoff-file",
										type: "text",
										"aria-label": "交接文件相对路径",
										placeholder: "例如 过程稿/交接.md",
										value: handoffFile,
										disabled,
										onChange: (event) => setHandoffFile(event.target.value)
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
										type: "submit",
										variant: "outline",
										size: "sm",
										disabled: disabled || handoffFile.trim() === "",
										children: "打开交接草稿"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
										size: "sm",
										disabled: busy,
										onClick: () => setHandoffFile(void 0),
										children: "取消"
									})
								]
							})]
						}),
						!loading && data !== void 0 && ids.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-folder-sessions-meta",
							children: "暂无关联会话"
						}),
						ids.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
							className: "dsh-wp-folder-session-list",
							"aria-label": "已关联会话",
							children: ids.map((id) => {
								const state = statuses.get(id);
								const label = state?.pendingInteraction !== void 0 ? "待处理" : state?.running === true ? "运行中" : void 0;
								const rowMenu = "row:" + id;
								return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
									"data-current": id === currentSessionId || void 0,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "dsh-wp-folder-session-title",
											title: title(id),
											"aria-current": id === currentSessionId ? "true" : void 0,
											onClick: () => navigation.openSession(id),
											children: title(id)
										}),
										label !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											role: "status",
											className: "dsh-wp-folder-sessions-meta",
											children: label
										}),
										!data?.implicitMembers && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Menu, {
											open: menu === rowMenu,
											onClose: () => setMenu(null),
											align: "end",
											portal: true,
											dense: true,
											anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-wp-tab-icon-btn",
												title: "会话操作",
												"aria-label": `会话操作：${title(id)}`,
												"aria-haspopup": "menu",
												"aria-expanded": menu === rowMenu,
												disabled,
												onClick: () => setMenu(menu === rowMenu ? null : rowMenu),
												children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconEllipsisOutlineRegular, { size: 16 })
											}),
											items: [{
												id: "unbind",
												label: "解除关联"
											}],
											onSelect: () => {
												setMenu(null);
												change({
													action: "unbind",
													sessionId: id
												});
											}
										})
									]
								}, id);
							})
						})
					]
				})]
			});
		}
		//#endregion
		//#region src/client/project-tab.tsx
		/**
		* 项目文件夹 tab (registered into better-sidebar): a FILE-TREE-ONLY panel of
		* the project anchored at the current session's cwd — the main workspace root
		* plus every shared additional dir (cross-drive). It mirrors the better-sidebar
		* Files-tab explorer look: a toolbar with a file-name SEARCH box + refresh +
		* upload-files + upload-folder, above a lazy directory tree whose folder rows
		* expand in place and whose file rows open their preview in a SEPARATE sidebar
		* tab (the plugin's `codex-project:file` tab, which reads through the plugin's
		* multi-root routes — so cross-drive shared dirs preview fine). No inline
		* preview/editor pane lives in this tab; clicking a file hands it to
		* `openPreview`. The search box runs a debounced recursive file-name search
		* over the project roots and shows a flat result list (each opens the preview
		* tab); uploads write files/folders into the project's main root via the
		* plugin's fenced /upload route.
		*
		* With no shared config the tab falls back to the session's own working
		* directory as a single root, so the tree always has content. The tree is
		* self-contained (the client bundle's purity gate forbids value-importing
		* better-sidebar's FileTree): each directory loads its level lazily through the
		* plugin's own /list route, fenced to the project roots on the host.
		*
		* Metrics follow DSH-PLUGIN-DESIGN-SYSTEM 2.0 (Compact + Object List / Search
		* patterns): toolbar Search 36px, rows are Nav Rows (40px, 14/22), the icon
		* lives in a 20px Leading Rail, and行文字 land on the Content Rail (16px page
		* gutter) while the Hover/Selected surface bleeds 8px outward without moving
		* the text. The stylesheet owns these values; this module only hands it the
		* leading-rail indent per depth.
		*
		* Row interactions: expand/collapse a directory; open a file in the preview
		* tab; right-click a row for a context menu — 引用到对话 (file or directory),
		* a file offers 下载, a directory offers 用文件管理器打开 / 上传到此处 (upload files
		* into that folder), and every row can copy its relative / absolute path. The
		* old hover-revealed `@` button was removed — referencing lives in the context
		* menu now.
		* @module dsh-workplace-pro/client/project-tab
		*/
		/** How long the row's "已复制" label stays after a successful copy. */
		const COPIED_MS = 1200;
		/**
		* The 项目文件夹 tree-only tab body.
		* @param props - the client ctx, the dirs API, the Session identity, and openPreview.
		*/
		function ProjectTab(props) {
			const { ctx, api, sessionId, cwd, openPreview, resolveWorkspaceId, sessionNavigation, openOverview, mainArea } = props;
			const scope = (0, react.useMemo)(() => ({
				sessionId,
				cwd
			}), [sessionId, cwd]);
			const [selectedPath, setSelectedPath] = (0, react.useState)(() => selectedFiles.get(sessionId) ?? null);
			(0, react.useEffect)(() => {
				setSelectedPath(selectedFiles.get(sessionId) ?? null);
			}, [sessionId]);
			const openFile = (path) => {
				selectedFiles.set(sessionId, path);
				setSelectedPath(path);
				openPreview(path);
			};
			const [project, setProject] = (0, react.useState)(void 0);
			const [error, setError] = (0, react.useState)(null);
			const [reloadKey, setReloadKey] = (0, react.useState)(0);
			/** True while a refresh "blink" is animating (button spin + tree flash). */
			const [refreshing, setRefreshing] = (0, react.useState)(false);
			const refreshTimer = (0, react.useRef)(void 0);
			/** The row whose path was just copied ("已复制" replaces its @ button). */
			const [copiedPath, setCopiedPath] = (0, react.useState)(null);
			/** The open context menu: the target row path plus the cursor position. */
			const [rowMenu, setRowMenu] = (0, react.useState)(null);
			const [projectMenu, setProjectMenu] = (0, react.useState)();
			const folderKey = JSON.stringify([sessionId, cwd]);
			const [sessionFolder, setSessionFolder] = (0, react.useState)(() => sessionFolders.get(folderKey) ?? null);
			(0, react.useEffect)(() => {
				setSessionFolder(sessionFolders.get(folderKey) ?? null);
			}, [folderKey]);
			const selectSessionFolder = (path) => {
				if (path === null) sessionFolders.delete(folderKey);
				else sessionFolders.set(folderKey, path);
				setSessionFolder(path);
			};
			const workspaceList = sessionNavigation?.workspaceList;
			const subscribeWorkspaces = (0, react.useCallback)((listener) => workspaceList?.subscribe(listener) ?? (() => {}), [workspaceList]);
			const workspaceSnapshot = (0, react.useCallback)(() => workspaceList?.getSnapshot(), [workspaceList]);
			const workspace = (0, react.useSyncExternalStore)(subscribeWorkspaces, workspaceSnapshot)?.items.find((item) => item.sessionIds?.includes(sessionId));
			const workspaceId = props.workspaceId ?? workspace?.workspaceId ?? project?.workspaceId ?? (cwd === void 0 ? void 0 : resolveWorkspaceId(cwd));
			const workspaceRoot = props.workspaceRoot ?? workspace?.path ?? project?.path ?? cwd;
			const menuWorkspaceFolder = rowMenu !== null && !rowMenu.isFile && workspaceId !== void 0 && workspaceRoot !== void 0 && (samePath(workspaceRoot, rowMenu.path) || isPathInside(workspaceRoot, rowMenu.path)) ? workspaceId : void 0;
			const { projectDirectoryAction, registerProject } = props;
			(0, react.useEffect)(() => {
				if (!rowMenu || !menuWorkspaceFolder || !projectDirectoryAction) return;
				let active = true;
				projectDirectoryAction(menuWorkspaceFolder, rowMenu.path).then((action) => {
					if (active && action) setProjectMenu({
						target: rowMenu,
						action
					});
				}, () => {});
				return () => {
					active = false;
				};
			}, [
				menuWorkspaceFolder,
				projectDirectoryAction,
				rowMenu
			]);
			const projectMenuAction = projectMenu?.target === rowMenu ? projectMenu?.action : void 0;
			const refresh = (0, react.useCallback)(async () => {
				if (cwd === void 0 || cwd === "") {
					setProject(null);
					return;
				}
				try {
					setProject(await api.project(cwd));
					setError(null);
				} catch (reason) {
					setProject(void 0);
					setError(reason instanceof Error ? reason.message : String(reason));
				}
			}, [api, cwd]);
			(0, react.useEffect)(() => {
				refresh();
			}, [refresh, reloadKey]);
			(0, react.useEffect)(() => () => {
				window.clearTimeout(refreshTimer.current);
			}, []);
			(0, react.useEffect)(() => {
				injectStyles();
			}, []);
			const [query, setQuery] = (0, react.useState)("");
			const [showHidden, setShowHidden] = (0, react.useState)(false);
			const hideHidden = mainArea === true && !showHidden;
			const [searchResults, setSearchResults] = (0, react.useState)(null);
			const [searching, setSearching] = (0, react.useState)(false);
			const [uploadStatus, setUploadStatus] = (0, react.useState)(null);
			const [uploading, setUploading] = (0, react.useState)(false);
			const fileInputRef = (0, react.useRef)(null);
			const folderInputRef = (0, react.useRef)(null);
			const searchTimer = (0, react.useRef)(void 0);
			/** The directory the next file/folder picker upload targets (main root by
			*  default; the folder context menu's "上传到此处" sets it to that folder). */
			const uploadTargetDir = (0, react.useRef)(null);
			const needle = query.trim();
			(0, react.useEffect)(() => {
				if (cwd === void 0 || cwd === "") return;
				if (needle === "") {
					setSearchResults(null);
					setSearching(false);
					return;
				}
				let active = true;
				setSearching(true);
				window.clearTimeout(searchTimer.current);
				searchTimer.current = window.setTimeout(() => {
					api.searchProject(cwd, needle, hideHidden).then((results) => {
						if (!active) return;
						setSearchResults(hideHidden ? results.filter((result) => relativePath(cwd, result.path).split(/[/\\]/).every((part) => part === ".." || !part.startsWith("."))) : results);
						setSearching(false);
					}, (reason) => {
						if (!active) return;
						setSearchResults([]);
						setSearching(false);
						setUploadStatus({
							text: reason instanceof Error ? reason.message : String(reason),
							failed: true
						});
					});
				}, 250);
				return () => {
					active = false;
					window.clearTimeout(searchTimer.current);
				};
			}, [
				api,
				cwd,
				needle,
				hideHidden
			]);
			/** Encode one File into the base64 upload shape, walking into subfolders for a
			*  directory selection (browser fills `webkitRelativePath`). */
			const readFileUpload = (file) => new Promise((resolve, reject) => {
				const reader = new FileReader();
				reader.onerror = () => {
					reject(reader.error ?? /* @__PURE__ */ new Error("read failed"));
				};
				reader.onload = () => {
					const base64 = typeof reader.result === "string" ? reader.result.split(",")[1] ?? "" : "";
					resolve({
						path: file.webkitRelativePath && file.webkitRelativePath !== "" ? file.webkitRelativePath : file.name,
						contentBase64: base64
					});
				};
				reader.readAsDataURL(file);
			});
			/** Upload picked files into `dir` (an absolute directory within the project). */
			const startUpload = async (files, dir) => {
				if (files === null || files.length === 0 || dir === null || cwd === void 0) return;
				setUploading(true);
				setUploadStatus(null);
				try {
					const uploads = await Promise.all(Array.from(files).map(readFileUpload));
					const count = await api.upload(cwd, dir, uploads);
					setUploadStatus({
						text: `已上传 ${count} 个文件`,
						failed: false
					});
					setReloadKey((key) => key + 1);
					setQuery("");
				} catch (reason) {
					setUploadStatus({
						text: reason instanceof Error ? reason.message : String(reason),
						failed: true
					});
				} finally {
					setUploading(false);
					uploadTargetDir.current = null;
				}
			};
			/** Open the file picker and upload the chosen files into `dir`. */
			const openUploadPicker = (dir) => {
				uploadTargetDir.current = dir;
				fileInputRef.current?.click();
			};
			/** Open the DIRECTORY picker and upload a whole folder into `dir`
			*  (`webkitdirectory` fills `webkitRelativePath`, so the tree is recreated). */
			const openUploadFolderPicker = (dir) => {
				uploadTargetDir.current = dir;
				folderInputRef.current?.click();
			};
			/** Download a file through the host route (raw bytes, binary-safe). */
			const downloadFile = (path) => {
				if (cwd === void 0) return;
				const anchor = document.createElement("a");
				anchor.href = api.downloadUrl(cwd, path);
				anchor.style.display = "none";
				document.body.appendChild(anchor);
				anchor.click();
				anchor.remove();
			};
			/** Refresh the tree with a visible blink: spin the refresh icon and flash the
			*  tree body briefly, while reloading every open level (reloadKey bump). */
			const doRefresh = () => {
				window.clearTimeout(refreshTimer.current);
				setRefreshing(true);
				setReloadKey((key) => key + 1);
				refreshTimer.current = window.setTimeout(() => {
					setRefreshing(false);
				}, 500);
			};
			/** Hand a row's path to the OS: a file opens in its default application,
			*  一个目录在系统文件管理器里打开（同一条宿主路由，按路径类型分流）。 */
			const openWithSystem = (0, react.useCallback)((path, action) => {
				if (cwd === void 0) return;
				setUploadStatus(null);
				api.openPath(path, cwd, action).catch((reason) => {
					setUploadStatus({
						failed: true,
						text: reason instanceof Error ? reason.message : String(reason)
					});
				});
			}, [api, cwd]);
			/** Copy `text`; on success flip the row's copied label for a moment. */
			const copyPath = (0, react.useCallback)((text, path) => {
				(0, _deepseek_ai_dsh_client_ui_primitives_client.writeClipboard)(text).then((ok) => {
					if (!ok) return;
					setCopiedPath(path);
					window.setTimeout(() => {
						setCopiedPath((current) => current === path ? null : current);
					}, COPIED_MS);
				});
			}, []);
			const reference = (0, react.useCallback)((path, isDirectory = false) => {
				insertFileReference(ctx, scope, path, { isDirectory });
			}, [ctx, scope]);
			/** The row's trailing feedback: a transient "已复制" label right after a copy
			*  (the old hover-revealed `@` button is removed — referencing now lives in the
			*  row's right-click menu, see {@link reference}). */
			const rowAction = (path) => {
				if (copiedPath !== path) return null;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "dsh-wp-row-copied",
					children: "已复制"
				});
			};
			const openRowMenu = (event, path, isFile) => {
				event.preventDefault();
				event.stopPropagation();
				setRowMenu({
					path,
					isFile,
					x: event.clientX,
					y: event.clientY
				});
			};
			const rowMore = mainArea ? (path, isFile) => {
				const label = `${basename(path)}的文件操作`;
				const expanded = rowMenu?.path === path && rowMenu.trigger !== void 0;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dsh-wp-tab-icon-btn dsh-wp-file-more",
					"aria-label": label,
					title: label,
					"aria-haspopup": "menu",
					"aria-expanded": expanded,
					onClick: (event) => {
						const trigger = event.currentTarget;
						const rect = trigger.getBoundingClientRect();
						setRowMenu(expanded ? null : {
							path,
							isFile,
							x: rect.right,
							y: rect.bottom,
							trigger
						});
					},
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconEllipsisOutlineRegular, { size: 16 })
				});
			} : void 0;
			const toolbar = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-files-toolbar",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-files-search",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconSearchOutlineRegular, { size: 16 }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: "dsh-wp-files-search-input",
								value: query,
								placeholder: "搜索文件名…",
								"aria-label": "搜索项目文件",
								spellCheck: false,
								onChange: (event) => {
									setQuery(event.target.value);
								}
							}),
							searching && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								role: "status",
								className: "dsh-wp-files-search-spin",
								children: "搜索中…"
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-files-tools",
						children: [mainArea && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsh-wp-work-quiet",
							"aria-pressed": showHidden,
							onClick: () => {
								setSearchResults(null);
								setRowMenu(null);
								setShowHidden((value) => !value);
							},
							children: "显示隐藏文件"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: `dsh-wp-tab-icon-btn${refreshing ? " dsh-wp-refresh-spinning" : ""}`,
							title: refreshing ? "正在刷新…" : "刷新",
							"aria-label": refreshing ? "正在刷新…" : "刷新",
							"aria-busy": refreshing,
							disabled: uploading,
							onClick: doRefresh,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconRefreshOutlineRegular, { size: 16 })
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						ref: fileInputRef,
						type: "file",
						multiple: true,
						style: { display: "none" },
						onChange: (e) => {
							startUpload(e.target.files, uploadTargetDir.current);
							e.target.value = "";
						}
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						ref: folderInputRef,
						type: "file",
						multiple: true,
						webkitdirectory: "",
						style: { display: "none" },
						onChange: (e) => {
							startUpload(e.target.files, uploadTargetDir.current);
							e.target.value = "";
						}
					})
				]
			});
			let body;
			if (sessionFolder !== null && workspaceId !== void 0 && sessionNavigation !== void 0) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FolderSessions, {
				api,
				workspaceId,
				path: sessionFolder,
				isWorkspaceRoot: workspaceRoot !== void 0 && samePath(workspaceRoot, sessionFolder),
				currentSessionId: sessionId,
				navigation: sessionNavigation,
				onBack: () => {
					selectSessionFolder(null);
				}
			}, JSON.stringify([workspaceId, sessionFolder]));
			else if (error !== null) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-tab-note dsh-wp-tab-error",
				children: error
			});
			else if (project === void 0) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-tab-note",
				children: "加载中…"
			});
			else if (needle !== "") {
				const results = searchResults;
				body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-files-search-results",
					children: results === null || searching ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-tab-note",
						children: "搜索中…"
					}) : results.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-tab-note",
						children: "无匹配文件"
					}) : results.map((result) => {
						const isDirectory = mainArea && result.isDir === true;
						const row = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "dsh-wp-files-search-row",
							title: result.path,
							"aria-pressed": selectedPath === result.path,
							onContextMenu: mainArea ? (event) => openRowMenu(event, result.path, !isDirectory) : void 0,
							onClick: () => isDirectory ? openWithSystem(result.path, "directory") : openFile(result.path),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-leading",
									children: isDirectory ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectFolderIcon, {}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.FileTypeIcon, {
										path: result.path,
										size: 16
									})
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "dsh-wp-files-search-name",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-files-search-title",
										children: basename(result.path)
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dsh-wp-files-search-path",
										children: relativePath(cwd ?? "", result.path)
									})]
								}),
								mainArea && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileMetadata, { entry: result })
							]
						}, result.path);
						return rowMore ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-file-line",
							children: [row, rowMore(result.path, !isDirectory)]
						}, result.path) : row;
					})
				});
			} else {
				const roots = project === null ? cwd === void 0 || cwd === "" ? [] : [{
					path: cwd,
					kind: "main"
				}] : [
					{
						path: project.path,
						kind: "main"
					},
					...project.dirs.map((path) => ({
						path,
						kind: "shared"
					})),
					...project.missingDirs.map((path) => ({
						path,
						kind: "missing"
					}))
				];
				body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: `dsh-wp-tab-tree${refreshing ? " dsh-wp-tree-flash" : ""}`,
					children: roots.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-tab-note",
						children: "等待工作区…"
					}) : roots.map((root) => {
						if (root.kind === "missing") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MissingRow, { path: root.path }, root.path);
						const name = root.kind === "main" && project !== null ? `${basename(root.path)} (主)` : basename(root.path);
						return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DirNode, {
							api,
							sessionId,
							cwd,
							path: root.path,
							name,
							depth: 0,
							defaultOpen: mainArea === true,
							refreshTick: reloadKey,
							onOpenFile: openFile,
							selectedPath,
							rowAction,
							rowMore,
							hideHidden,
							openRowMenu
						}, root.path);
					})
				});
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: `dsh-wp-tab${mainArea ? " dsh-wp-main-files" : ""}`,
				"data-dsh-workplace-tab": true,
				children: [
					sessionFolder === null && toolbar,
					uploadStatus !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						role: uploadStatus.failed ? "alert" : "status",
						className: uploadStatus.failed ? "dsh-wp-files-status dsh-wp-files-status-fail" : "dsh-wp-files-status",
						title: uploadStatus.text,
						children: uploadStatus.text
					}),
					body,
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Menu, {
						open: rowMenu !== null,
						onClose: () => {
							rowMenu?.trigger?.focus();
							setRowMenu(null);
						},
						items: [
							...menuWorkspaceFolder !== void 0 && sessionNavigation !== void 0 ? [{
								id: "folder-sessions",
								label: "文件夹会话",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconLinkOutlineRegular, { size: 14 })
							}] : [],
							...menuWorkspaceFolder !== void 0 && openOverview !== void 0 && (!projectDirectoryAction || projectMenuAction === "open") ? [{
								id: "project-overview",
								label: "在总览中查看",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconWorkspaceTreeOutlineRegular, { size: 14 })
							}] : [],
							...projectMenuAction === "register" && registerProject ? [{
								id: "register-project",
								label: "设为项目",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconWorkspaceTreeOutlineRegular, { size: 14 })
							}] : [],
							...mainArea && rowMenu?.isFile ? [{
								id: "preview",
								label: "预览",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconRightUpOutlineRegular, { size: 14 })
							}] : [],
							...rowMenu !== null && rowMenu.isFile ? [{
								id: "open-file",
								label: "用默认程序打开",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconRightUpOutlineRegular, { size: 14 })
							}, {
								id: "reveal-file",
								label: "在访达中显示",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFolderOpenOutlineRegular, { size: 14 })
							}] : [],
							...rowMenu !== null && !rowMenu.isFile ? [{
								id: "open-dir",
								label: "在访达中打开",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFolderOpenOutlineRegular, { size: 14 })
							}] : [],
							...rowMenu !== null && !rowMenu.isFile ? [{
								id: "upload-files-here",
								label: "上传文件到此处",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UploadArrowIcon, { size: 14 })
							}, {
								id: "upload-folder-here",
								label: "上传文件夹到此处",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFolderOpenRegular, { size: 14 })
							}] : [],
							...rowMenu !== null && rowMenu.isFile ? [{
								id: "download",
								label: "下载",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconDownloadOutlineRegular, { size: 14 })
							}] : [],
							...!mainArea ? [{
								id: "reference",
								label: "引用到对话",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AtGlyph, { size: 14 })
							}] : [],
							{
								id: "relative",
								label: "复制相对路径",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconCopyOutlineRegular, { size: 14 })
							},
							{
								id: "absolute",
								label: "复制绝对路径",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconCopyOutlineRegular, { size: 14 })
							}
						],
						onSelect: (id) => {
							const target = rowMenu;
							if (target === null) return;
							setRowMenu(null);
							target.trigger?.focus();
							if (id === "preview") {
								openFile(target.path);
								return;
							}
							if (id === "folder-sessions") {
								selectSessionFolder(target.path);
								return;
							}
							if (id === "project-overview") {
								if (menuWorkspaceFolder !== void 0) openOverview?.(menuWorkspaceFolder, target.path);
								return;
							}
							if (id === "register-project" && menuWorkspaceFolder && registerProject) {
								registerProject(menuWorkspaceFolder, target.path).catch((reason) => setUploadStatus({
									failed: true,
									text: reason instanceof Error ? reason.message : String(reason)
								}));
								return;
							}
							if (id === "open-file" || id === "open-dir" || id === "reveal-file") {
								openWithSystem(target.path, id === "open-file" ? "file" : id === "open-dir" ? "directory" : "reveal");
								return;
							}
							if (id === "reference") {
								reference(target.path, !target.isFile);
								return;
							}
							if (id === "download") {
								downloadFile(target.path);
								return;
							}
							if (id === "upload-files-here") {
								openUploadPicker(target.path);
								return;
							}
							if (id === "upload-folder-here") {
								openUploadFolderPicker(target.path);
								return;
							}
							copyPath(id === "relative" ? relativePath(cwd ?? "", target.path) : target.path, target.path);
						},
						portal: true,
						align: "end",
						...rowMenu === null ? {} : { anchorPoint: {
							x: rowMenu.x,
							y: rowMenu.y
						} },
						anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {})
					})
				]
			});
		}
		/** A stale (missing) root row: flagged, never expandable. */
		function MissingRow(props) {
			const { path } = props;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-tree-row dsh-wp-tree-missing",
				"data-is-missing": true,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "dsh-wp-tree-icon",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconWarningOutlineRegular, {})
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "dsh-wp-tree-name",
					children: [basename(path), " （目录不存在）"]
				})]
			});
		}
		/**
		* Which directories the tree has open, bucketed by Session.
		*
		* The product UNMOUNTS a tab's body while its tab is not the active one, so a
		* component-held expansion state dies every time the user looks at another tab
		* and comes back — a file tree that forgets where you were. The set therefore
		* lives outside the component, keyed by the Session it belongs to (two Sessions
		* can show the same directory). It is page-lifetime state, like the product's
		* own tab records, and bounded by the directories the user actually opened.
		*
		* Only EXPANSIONS are recorded: every row starts collapsed, and a level that is
		* open when the body unmounts re-fetches on the way back, so the tree can never
		* show a listing older than the remount.
		*/
		const openDirs = /* @__PURE__ */ new Map();
		/** 按会话记住最近打开的文件，返回树时保留 Selected 状态。 */
		const selectedFiles = /* @__PURE__ */ new Map();
		const sessionFolders = /* @__PURE__ */ new Map();
		/** Whether this Session has this directory open. */
		function isDirOpen(sessionId, path) {
			return openDirs.get(sessionId)?.has(path) === true;
		}
		/** Record that this Session has this directory open (or no longer open). */
		function rememberDirOpen(sessionId, path, open) {
			let set = openDirs.get(sessionId);
			if (set === void 0) {
				if (!open) return;
				set = /* @__PURE__ */ new Set();
				openDirs.set(sessionId, set);
			}
			if (open) set.add(path);
			else set.delete(path);
		}
		/** A directory row: expands on click to load its children lazily. */
		function DirNode(props) {
			const { api, sessionId, cwd, path, name, depth, defaultOpen, refreshTick, selectedPath, onOpenFile, rowAction, rowMore, openRowMenu, hideHidden, entry } = props;
			const [expanded, setExpanded] = (0, react.useState)(() => defaultOpen || isDirOpen(sessionId, path));
			const [listing, setListing] = (0, react.useState)(null);
			const [loading, setLoading] = (0, react.useState)(false);
			const [loadError, setLoadError] = (0, react.useState)(null);
			const lastFetchedTick = (0, react.useRef)(null);
			(0, react.useEffect)(() => {
				if (!expanded) return;
				if (lastFetchedTick.current === refreshTick) return;
				lastFetchedTick.current = refreshTick;
				let cancelled = false;
				setLoading(true);
				setLoadError(null);
				api.listDir(cwd, path).then((result) => {
					if (cancelled) return;
					setListing(result);
					setLoading(false);
				}).catch((reason) => {
					if (cancelled) return;
					setLoadError(reason instanceof Error ? reason.message : String(reason));
					setLoading(false);
				});
				return () => {
					cancelled = true;
				};
			}, [
				expanded,
				refreshTick,
				api,
				cwd,
				path
			]);
			const row = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				role: "button",
				tabIndex: 0,
				className: "dsh-wp-tree-row dsh-wp-tree-dir",
				"data-is-dir": true,
				"aria-expanded": expanded,
				style: { paddingLeft: Math.min(depth, 6) * 16 + 8 },
				onClick: () => {
					setExpanded((prev) => {
						rememberDirOpen(sessionId, path, !prev);
						return !prev;
					});
				},
				onKeyDown: (event) => {
					if (event.key === "Enter" || event.key === " ") {
						event.preventDefault();
						setExpanded((prev) => {
							rememberDirOpen(sessionId, path, !prev);
							return !prev;
						});
					}
				},
				onContextMenu: (event) => {
					openRowMenu(event, path, false);
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dsh-wp-tree-icon",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProjectFolderIcon, { expanded })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dsh-wp-tree-name",
						children: name
					}),
					rowMore && entry && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileMetadata, { entry }),
					rowAction(path)
				]
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [rowMore ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-file-line",
				children: [row, rowMore(path, false)]
			}) : row, expanded && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
				loading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-tree-note",
					style: { paddingLeft: Math.min(depth + 1, 6) * 16 },
					children: "加载中…"
				}),
				loadError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-tree-note dsh-wp-tab-error",
					style: { paddingLeft: Math.min(depth + 1, 6) * 16 },
					children: loadError
				}),
				listing !== null && listing.entries.filter((entry) => !hideHidden || !entry.hidden && !entry.name.startsWith(".")).map((entry) => entry.isDir ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DirNode, {
					api,
					sessionId,
					cwd,
					path: entry.path,
					name: entry.name,
					depth: depth + 1,
					defaultOpen: false,
					hideHidden,
					entry,
					refreshTick,
					selectedPath,
					onOpenFile,
					rowAction,
					rowMore,
					openRowMenu
				}, entry.path) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileRow, {
					entry,
					depth: depth + 1,
					selectedPath,
					onOpenFile,
					rowAction,
					rowMore,
					openRowMenu
				}, entry.path))
			] })] });
		}
		/** An upload arrow-into-tray glyph (mirrors dsh-better-sidebar's IconUploadOutline16,
		*  which the shared primitives do not provide). Used for the 上传文件 action and
		*  the folder context menu's 上传到此处. */
		function UploadArrowIcon({ size = 16, className }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: size,
				height: size,
				className,
				viewBox: "0 0 16 16",
				fill: "none",
				xmlns: "http://www.w3.org/2000/svg",
				"aria-hidden": "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M8 10V2.75M4.75 5.5 8 2.25 11.25 5.5",
					stroke: "currentColor",
					strokeWidth: "1.5",
					strokeLinecap: "round",
					strokeLinejoin: "round"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M2.75 10.5v2.25A1.25 1.25 0 0 0 4 14h8a1.25 1.25 0 0 0 1.25-1.25V10.5",
					stroke: "currentColor",
					strokeWidth: "1.5",
					strokeLinecap: "round"
				})]
			});
		}
		/** An `@`-at glyph for the 引用到对话 menu row. */
		function AtGlyph({ size = 14 }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 16 16",
				fill: "none",
				xmlns: "http://www.w3.org/2000/svg",
				"aria-hidden": "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M8 2a6 6 0 1 0 0 12v-1.5A4.5 4.5 0 0 1 8 3.5 4.5 4.5 0 0 1 12.5 8v1.75a1.75 1.75 0 0 0 3.5 0V8A8 8 0 0 0 8 0a8 8 0 0 0 0 16v-2",
					fill: "none",
					stroke: "currentColor",
					strokeWidth: "1.3",
					strokeLinecap: "round"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "8",
					cy: "8",
					r: "2.2",
					fill: "none",
					stroke: "currentColor",
					strokeWidth: "1.3"
				})]
			});
		}
		/** A compact document/file glyph (mirrors better-sidebar's VscFile). The dsh
		*  code icon (`IconCodeOutline16`, now `IconCodeOutlineRegular`) is a `#`-shaped
		*  hashtag, so file rows used it directly would each show a `#`; a proper file
		*  icon is drawn inline here. */
		/** A file row: opens its preview in a separate tab on click. */
		function FileRow(props) {
			const { entry, depth, selectedPath, onOpenFile, rowAction, rowMore, openRowMenu } = props;
			const row = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				role: "button",
				tabIndex: 0,
				className: "dsh-wp-tree-row dsh-wp-tree-file",
				"data-is-file": true,
				"aria-pressed": selectedPath === entry.path,
				style: { paddingLeft: Math.min(depth, 6) * 16 + 8 },
				title: entry.broken ? `${entry.path}（符号链接已失效）` : entry.path,
				onClick: () => {
					onOpenFile(entry.path);
				},
				onKeyDown: (event) => {
					if (event.key === "Enter" || event.key === " ") {
						event.preventDefault();
						onOpenFile(entry.path);
					}
				},
				onContextMenu: (event) => {
					openRowMenu(event, entry.path, true);
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dsh-wp-tree-icon",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.FileTypeIcon, {
							kind: (0, _deepseek_ai_dsh_client_ui_primitives_client.classifyFileType)(entry.name),
							size: 16
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dsh-wp-tree-name",
						children: entry.name
					}),
					entry.isSymlink && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconLinkOutlineRegular, {
						size: 16,
						className: "dsh-wp-tree-symlink"
					}),
					rowMore && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileMetadata, { entry }),
					rowAction(entry.path)
				]
			});
			return rowMore ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-file-line",
				children: [row, rowMore(entry.path, true)]
			}) : row;
		}
		function formatFileTime(value) {
			const date = new Date(value);
			if (Number.isNaN(date.getTime())) return activityTime(value);
			const pad = (n) => String(n).padStart(2, "0");
			return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
		}
		function FileMetadata({ entry }) {
			if (entry.size === void 0 && !entry.modifiedAt) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "dsh-wp-file-meta",
				children: [entry.size !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "dsh-wp-file-size",
					children: (0, _deepseek_ai_dsh_client_ui_primitives_client.fileSizeText)(entry.size)
				}), entry.modifiedAt && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
					dateTime: entry.modifiedAt,
					title: entry.modifiedAt,
					children: formatFileTime(entry.modifiedAt)
				})]
			});
		}
		//#endregion
		//#region package.json
		var version = "0.3.1-dev.1";
		//#endregion
		//#region src/client/module-settings.tsx
		const MODULES = [{
			key: "profile",
			title: "工作区规则与角色",
			description: "工作区类型（Profile）、立场视角、预设提示词、技能目录与专家角色模板"
		}, {
			key: "multiProject",
			title: "项目工作台与编排",
			description: "工作区总览（指挥台/会话/文件/日程与任务）、主会话 /lead 编排与自动回流、项目文件夹与会话归属"
		}];
		/** 插件详情页的模块开关，保存与 revision 围栏均由宿主表单负责。 */
		function ModuleSettings({ form, embedded = false }) {
			const state = (0, react.useSyncExternalStore)((callback) => form.subscribe(callback), () => form.getSnapshot());
			const [busy, setBusy] = (0, react.useState)(false);
			const [notice, setNotice] = (0, react.useState)("");
			(0, react.useEffect)(() => {
				if (!notice) return;
				const timer = setTimeout(() => setNotice(""), 2500);
				return () => clearTimeout(timer);
			}, [notice]);
			const save = async (key, value) => {
				if (busy || !state.writable) return;
				setBusy(true);
				setNotice("");
				try {
					if (!await form.mutate([{
						op: "set",
						path: ["features", key],
						value
					}], state.revision)) throw new Error("保存未成功，请核对当前状态后重试。");
					window.dispatchEvent(new Event("dsh-workplace-pro:features"));
					setNotice("已保存。已保存的工作区和目录配置会保留。");
				} catch (error) {
					setNotice(error instanceof Error ? error.message : String(error));
				} finally {
					setBusy(false);
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dsh-wp-module-settings",
				"aria-label": "模块设置",
				"data-embedded": embedded ? "true" : void 0,
				children: [
					!embedded && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: "模块设置" }),
					MODULES.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-module-settings-row",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: item.title }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: item.description })] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Switch, {
							checked: state.value?.features?.[item.key] !== false,
							disabled: busy || !state.writable,
							label: `启用${item.title}`,
							onChange: (value) => {
								save(item.key, value);
							}
						})]
					}, item.key)),
					notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "status",
						children: notice
					})
				]
			});
		}
		//#endregion
		//#region src/client/plugin-settings.tsx
		const MODEL_GUIDANCE = "请先在 DSH「设置 → 模型」添加至少一个原生模型";
		const BLOCKED = "需要完成基础配置后才能使用";
		const REFRESH_ERROR = "暂时无法读取运行环境状态，不影响模块开关保存。";
		const FIRST_LOAD_ERROR = "无法读取本机运行环境，接口可能暂时不可达。";
		const PLATFORM_NAMES = {
			darwin: "macOS",
			win32: "Windows",
			linux: "Linux"
		};
		/** 骨架与真实内容同构：宿主能力 2 行、外部 CLI 3 行、日程与任务集成 2 行。 */
		const HOST_SKELETON_ROWS = 2;
		const CLI_SKELETON_ROWS = 3;
		const INTEGRATION_SKELETON_ROWS = 2;
		/**
		* 外部安装指引链接统一收口处。
		* `runtimeBridge` 待 dsh-runtime-bridge 公开建仓后填入真实仓库/Releases URL；留空时自动降级为纯文字步骤。
		*/
		const GUIDE_LINKS = {
			codex: "https://github.com/openai/codex",
			agy: "",
			workbuddy: "",
			runtimeBridge: "https://github.com/vansonffff/dsh-runtime-bridge",
			didaMcp: "https://dida365.com"
		};
		const SETTINGS_TABS = [
			{
				id: "general",
				label: "通用"
			},
			{
				id: "environment",
				label: "运行环境"
			},
			{
				id: "about",
				label: "关于"
			}
		];
		function WarnIcon() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				className: "dsh-wp-ps-warn",
				viewBox: "0 0 16 16",
				role: "img",
				"aria-label": "注意",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.2",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M8 2.4 14.2 13H1.8L8 2.4Z",
					strokeLinejoin: "round"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M8 6.4v3.2M8 11.2v.4",
					strokeLinecap: "round"
				})]
			});
		}
		/** 状态徽标：实心点 = 就绪，空心环 = 待补齐/待验证，纯文字 = 无需关注，警示图标 = 失败。 */
		function Badge({ tone, children }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "dsh-wp-ps-badge",
				"data-tone": tone,
				children: [
					(tone === "ready" || tone === "pending") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", { "aria-hidden": "true" }),
					tone === "warn" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WarnIcon, {}),
					children
				]
			});
		}
		function SetupGuide({ spec }) {
			const [copied, setCopied] = (0, react.useState)("");
			(0, react.useEffect)(() => {
				if (!copied) return;
				const timer = setTimeout(() => setCopied(""), 2500);
				return () => clearTimeout(timer);
			}, [copied]);
			const copyPrompt = async () => {
				if (!spec.prompt) return;
				try {
					if (!globalThis.navigator?.clipboard?.writeText) throw new Error("unavailable");
					await globalThis.navigator.clipboard.writeText(spec.prompt);
					setCopied("已复制");
				} catch {
					setCopied("无法自动复制，请手动选中上方提示词。");
				}
			};
			const validLinks = (spec.links ?? []).filter((link) => link.href.trim().length > 0);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
				className: "dsh-wp-ps-guide",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: spec.summary }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-ps-guide-body",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ol", {
							className: "dsh-wp-ps-guide-steps",
							children: spec.steps.map((step, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: step }, index))
						}),
						spec.prompt && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-ps-guide-prompt",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", { children: spec.prompt }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-wp-ps-guide-actions",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dsh-wp-ps-action",
									onClick: () => {
										copyPrompt();
									},
									children: copied === "已复制" ? "已复制" : "复制给 AI 配置"
								}), copied && copied !== "已复制" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-ps-meta",
									children: copied
								})]
							})]
						}),
						validLinks.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-ps-guide-links",
							children: validLinks.map((link) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
								href: link.href,
								target: "_blank",
								rel: "noopener noreferrer",
								children: [link.label, " ↗"]
							}, link.href))
						})
					]
				})]
			});
		}
		function modelBlockReason(host) {
			if (host.modelStatus === "missing") return "宿主未提供模型服务。";
			if (host.modelStatus === "error") return "读取宿主模型目录失败，请重新检测。";
			return `尚未检测到可用模型，${MODEL_GUIDANCE}。`;
		}
		function modelRowState(host) {
			if (host.modelStatus === "missing") return {
				tone: "warn",
				label: "未挂载",
				copy: "宿主未提供模型服务。"
			};
			if (!host.modelsAvailable && host.modelStatus === "error") return {
				tone: "warn",
				label: "读取失败",
				copy: "读取宿主模型目录失败，请重新检测。"
			};
			if (!host.modelsAvailable) return {
				tone: "warn",
				label: "未配置",
				copy: MODEL_GUIDANCE,
				guide: {
					summary: "如何配置模型？",
					steps: ["打开 DSH「设置 → 模型」，添加至少一个原生模型提供方（如 DeepSeek、OpenAI、Anthropic 等）。", "填入 API Key 并确认至少一个模型处于启用状态，完成后回到此处点击「重新检测」。"]
				}
			};
			const providerList = host.providers.filter((provider) => provider.modelCount > 0).map((provider) => provider.name).join("、");
			return {
				tone: host.modelStatus === "error" ? "pending" : "ready",
				label: host.modelStatus === "error" ? "部分可用" : "可用",
				copy: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					title: providerList,
					children: [
						host.providerCount,
						" 个提供方，共 ",
						host.modelCount,
						" 个模型"
					]
				}), host.modelStatus === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: " · 部分目录读取失败，请重新检测" })] })
			};
		}
		function subagentRowState(host) {
			if (host.subagentStatus === "error") return {
				tone: "warn",
				label: "读取失败",
				copy: "读取子代理服务状态失败，请重新检测。"
			};
			if (!host.subagentsAvailable) return {
				tone: "muted",
				label: "未挂载",
				copy: "宿主未挂载子代理服务（不影响独立会话派发）。"
			};
			const providers = host.subagentProviders.join("、");
			return {
				tone: host.spawnProvider ? "ready" : "pending",
				label: host.spawnProvider ? "可用" : "未启用原生",
				copy: providers ? `已注册：${providers}` : "当前尚未注册子代理执行器。"
			};
		}
		function cliReady(cli) {
			return cli.localStatus === "found" && cli.bridgeStatus === "registered" && cli.bridgeModelCount > 0;
		}
		/** 一眼可读的状态；具体原因写在辅行，避免一列长句。 */
		function cliState(cli) {
			const detected = !!cli.executablePath;
			const bridge = cli.bridgeStatus === "registered";
			if (cliReady(cli)) return {
				tone: "ready",
				label: "已就绪",
				note: `DSH 已注册 ${cli.bridgeModelCount} 个模型`
			};
			if (cli.localStatus === "timeout") return {
				tone: "warn",
				label: "版本检测超时",
				note: detected ? "已找到命令，请稍后重新检测。" : "请稍后重新检测。",
				guide: {
					summary: "排查建议",
					steps: [`在终端手动运行 ${cli.binaryNames[0]} --version，确认命令可在 2 秒内正常返回。`, "若为首次启动慢的包装脚本或代理环境阻塞，待初始化完成后点击同行「重试」。"]
				}
			};
			if (cli.localStatus === "error") return {
				tone: "warn",
				label: "无法执行",
				note: cli.localError ?? "命令执行失败，请检查权限或包装脚本。",
				guide: {
					summary: "排查建议",
					steps: [`检查 ${cli.binaryNames[0]} 可执行权限与路径指向是否正确。`, "在终端直接执行该命令确认无缺失动态库或脚本报错，修复后点击「重试」。"]
				}
			};
			if (detected && !bridge) return {
				tone: "pending",
				label: "已安装，未桥接",
				note: "需在 DSH 安装并启用 CLI 桥接插件后才能由工作台派发。",
				guide: {
					summary: "如何接入 DSH 桥接？",
					steps: ["在 DSH「设置 → 插件」中安装并启用 dsh-runtime-bridge 桥接插件。", "重启或刷新 DSH 后，回到此处点击「重新检测」确认桥接模型数与子代理就绪。"],
					prompt: `本机已安装 ${cli.displayName}（命令 ${cli.binaryNames[0]}），请指导我在 DSH 中安装并启用 dsh-runtime-bridge 桥接插件，让项目工作台可以直接派发 ${cli.displayName}。`,
					links: GUIDE_LINKS.runtimeBridge ? [{
						label: "dsh-runtime-bridge 安装指引",
						href: GUIDE_LINKS.runtimeBridge
					}] : []
				}
			};
			if (detected) return {
				tone: "pending",
				label: "已桥接",
				note: "DSH 已注册提供方，模型目录当前没有可用模型。",
				guide: {
					summary: "排查建议",
					steps: [`检查 ${cli.displayName} 登录态或账号额度是否正常。`, "确认桥接插件已正确拉取模型列表后，点击「重新检测」。"]
				}
			};
			if (bridge) return {
				tone: "pending",
				label: "已桥接（自定义路径）",
				note: "DSH 已注册该执行器，但未在 PATH 或补充目录检出命令。"
			};
			const installHref = GUIDE_LINKS[cli.id];
			return {
				tone: "muted",
				label: "未安装（可选）",
				note: `未检出 ${cli.binaryNames.join(" / ")} 命令，不影响 DSH 原生模型编排。`,
				guide: {
					summary: `如何安装 ${cli.displayName}？`,
					steps: [`按 ${cli.displayName} 官方文档安装命令行工具，并确保 ${cli.binaryNames[0]} 在系统 PATH 中可用。`, "安装完成后，在 DSH 安装并启用 dsh-runtime-bridge 桥接插件即可在工作台派发。"],
					prompt: `请帮我检查当前系统环境，并指导我安装 ${cli.displayName} CLI（命令 ${cli.binaryNames[0]}），验证 --version 正常后告诉我如何接入 DSH。`,
					links: [...installHref ? [{
						label: `${cli.displayName} 官方文档`,
						href: installHref
					}] : [], ...GUIDE_LINKS.runtimeBridge ? [{
						label: "dsh-runtime-bridge 安装指引",
						href: GUIDE_LINKS.runtimeBridge
					}] : []]
				}
			};
		}
		/** 文件名过长时截中段、保扩展名，尾部可见。 */
		function clipName(name, max = 26) {
			if (name.length <= max) return name;
			const dot = name.lastIndexOf(".");
			const suffix = dot > 0 && name.length - dot <= 8 ? name.slice(dot) : "";
			return `${name.slice(0, Math.max(8, max - suffix.length - 1))}…${suffix}`;
		}
		/** 路径中段截断：保留家目录缩写/盘符前缀与末尾两段；完整路径走 title 与键盘聚焦展开。 */
		function shortPath(path) {
			const home = /^(\/Users\/[^/]+|\/home\/[^/]+|[A-Za-z]:\\Users\\[^\\]+)[\\/]/.exec(path);
			const parts = (home ? path.slice(home[0].length) : path).split(/[\\/]/).filter(Boolean);
			const windows = !home && /^[A-Za-z]:\\/.test(path);
			const sep = windows ? "\\" : "/";
			const prefix = home ? "~/" : windows ? path.slice(0, 3) : path.startsWith("/") ? "/" : "";
			if (parts.length === 0) return prefix;
			if (parts.length <= 2) return `${prefix}${parts.map((part) => clipName(part)).join(sep)}`;
			const tail = [parts[parts.length - 1] ?? ""];
			if (parts.length > 1) tail.unshift(clipName(parts[parts.length - 2] ?? "", 18));
			return `${prefix}…${sep}${tail.map((part, index) => index === tail.length - 1 ? clipName(part) : part).join(sep)}`;
		}
		function StatusRow({ title, tone, badge, copy, action, extra, guide }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-ps-status-row",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-ps-status-top",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-ps-status-main",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsh-wp-ps-status-title",
								children: title
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsh-wp-ps-status-copy",
								children: copy
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-ps-status-aside",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
								tone,
								children: badge
							}), action]
						})]
					}),
					extra,
					guide && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SetupGuide, { spec: guide })
				]
			});
		}
		function CliRow({ cli, onRetry }) {
			const state = cliState(cli);
			const path = cli.executablePath;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-ps-cli-row",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-ps-cli-main",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "dsh-wp-ps-cli-name",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RuntimeIcon, { provider: cli.providerId }),
								cli.displayName,
								cli.version && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("em", { children: cli.version })
							]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "dsh-wp-ps-cli-state",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
								tone: state.tone,
								children: state.label
							}), state.tone === "warn" && onRetry && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsh-wp-ps-action",
								onClick: onRetry,
								children: "重试"
							})]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-ps-row-copy",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "dsh-wp-ps-cli-note",
							children: [state.note, cli.subagentRegistered && " · 已注册子代理"]
						}), path && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "dsh-wp-ps-pathline",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", {
								className: "dsh-wp-ps-path",
								tabIndex: 0,
								title: path,
								"aria-label": `完整路径：${path}`,
								children: shortPath(path)
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("em", {
								className: "dsh-wp-ps-source",
								children: ["来自", cli.pathSource === "PATH" ? " PATH" : "补充目录"]
							})]
						})]
					}),
					state.guide && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SetupGuide, { spec: state.guide })
				]
			});
		}
		function didaRowState(dida) {
			const notes = [];
			if (dida.status === "direct") {
				const via = dida.server ? `直连 MCP（${dida.server}）` : "直连模式";
				notes.push(`${via} · ${dida.directToolsPresent}/${dida.directToolsRequired} 工具就绪，以宿主全局工具表为准，受限会话可能不可用。`);
			} else if (dida.status === "gateway-unverified") notes.push("已检测到 Magpie 网关，dida365 连通性及授权将在测试连接或实际同步时验证。");
			else if (dida.status === "missing-mcp") {
				if (dida.hasGatewayCallTool && !dida.gatewayEnabled) notes.push("已检测到 Magpie 网关，但下方「Magpie MCP 网关通道」开关已关闭；当前未检测到直连滴答 MCP。");
				else notes.push("已挂载其他 MCP，但未检测到滴答清单工具。");
			} else if (dida.status === "none") notes.push("可选集成，接入后可在项目工作台同步任务至滴答清单。");
			else if (dida.status === "no-runtime") notes.push("宿主未挂载工具运行时。");
			else notes.push("读取滴答工具注册状态失败，请重新检测。");
			if (dida.guidance && !dida.route) notes.push(`${dida.guidance}。`);
			const badges = {
				direct: {
					tone: "ready",
					label: "已连接"
				},
				"gateway-unverified": {
					tone: "ready",
					label: "已接入网关"
				},
				"missing-mcp": {
					tone: "pending",
					label: "未检测到工具"
				},
				none: {
					tone: "muted",
					label: "未配置（可选）"
				},
				"no-runtime": {
					tone: "warn",
					label: "运行时不可用"
				},
				error: {
					tone: "warn",
					label: "读取失败"
				}
			};
			const guide = dida.route ? void 0 : {
				summary: "如何接入滴答清单？",
				steps: ["方式一（推荐直连）：在 DSH「设置 → MCP」添加滴答清单 MCP Server（需包含 list_projects、create_task、update_task、get_project_with_undone_tasks 四个工具），保存后会自动识别。", "方式二（经网关转发）：若使用 Magpie 等 MCP 网关统一托管 dida365，请确保下方「Magpie MCP 网关通道」保持开启。"],
				prompt: "请指导我在 DSH「设置 → MCP」中接入滴答清单（dida365）MCP 服务并完成账号授权，配置完成后告诉我如何验证连通性。",
				links: GUIDE_LINKS.didaMcp ? [{
					label: "滴答清单官网",
					href: GUIDE_LINKS.didaMcp
				}] : []
			};
			return {
				...badges[dida.status],
				copy: notes.join(" "),
				testable: !!dida.route,
				guide
			};
		}
		/** 桥接生命周期只有四种取值，界面不回显原始英文枚举。 */
		const BRIDGE_STATES = {
			ready: "运行中",
			starting: "启动中",
			stopped: "未启动",
			failed: "启动失败"
		};
		function calendarRowState(calendar) {
			const bridge = calendar.bridgeState ? BRIDGE_STATES[calendar.bridgeState] : void 0;
			if (calendar.status === "unsupported-os") {
				const extra = calendar.mcpServer ? `已检测到日历 MCP（${calendar.mcpServer}），项目工作台同时支持导出 .ics 日历文件。` : "当前系统不支持 macOS 原生桥接，项目工作台已默认支持导出 .ics 日历文件（双击导入任意系统日历）。";
				return {
					tone: calendar.mcpServer ? "pending" : "muted",
					label: calendar.mcpServer ? "已检出 MCP" : "支持 .ics 导出",
					copy: extra,
					testable: false,
					guide: {
						summary: "如何在非 macOS 上使用日历同步？",
						steps: ["在项目工作台「日程与任务」点击「同步 → 导出 .ics 日历文件」，双击即可导入 Outlook、Google Calendar 或系统日历。", "也可以在 DSH「设置 → MCP」接入标准日历 MCP 服务，或改用滴答清单进行跨端同步。"]
					}
				};
			}
			if (calendar.status === "not-installed") return {
				tone: "muted",
				label: "支持 .ics 导出",
				copy: `${calendar.mcpServer ? `已检测到日历 MCP（${calendar.mcpServer}）；` : ""}未安装 macOS 日历扩展插件。项目工作台默认支持导出 .ics 日历文件，双击即可导入 Apple 日历。`,
				testable: false,
				guide: {
					summary: "如何开启直连日历同步？",
					steps: ["零配置方式：直接在项目工作台点击「同步 → 导出 .ics 日历文件」，双击即可导入 Apple 日历。", "直连方式：在 DSH 安装并启用 macOS Apple 日历扩展插件，或在 DSH「设置 → MCP」接入日历 MCP 服务。"],
					prompt: "请指导我为 DSH 配置外部日历同步（macOS Apple 日历扩展或标准日历 MCP），并说明需要授予的系统权限。"
				}
			};
			if (calendar.status === "incomplete") return {
				tone: "warn",
				label: "接口不完整",
				copy: "日历服务接口不完整，请检查 macOS Apple 日历扩展插件版本；期间仍可导出 .ics 文件。",
				testable: false
			};
			if (calendar.status === "error") return {
				tone: "warn",
				label: "读取失败",
				copy: "读取日历服务状态失败，请重新检测。",
				testable: false
			};
			const running = bridge === "运行中";
			return {
				tone: "ready",
				label: running ? "已就绪" : "插件已安装",
				copy: bridge && !running ? `桥接${bridge} · 首次同步或点击「测试连接」时自动启动，同时支持导出 .ics 文件。` : `${bridge ? `桥接${bridge} · ` : ""}可点击「测试连接」验证 macOS 日历权限。`,
				testable: true
			};
		}
		/** 生成不含任何本机路径、用户名或敏感信息的脱敏诊断摘要。 */
		function formatDiagnosticSummary(snapshot, flags) {
			const version$1 = snapshot?.pluginVersion ?? version;
			const os = snapshot ? `${PLATFORM_NAMES[snapshot.platform.os] ?? snapshot.platform.os} (${snapshot.platform.arch})` : "未知";
			const node = snapshot?.platform.nodeVersion ?? "未知";
			const tz = snapshot?.platform.timeZone ?? "未知";
			const lines = [
				`dsh-workplace-pro v${version$1}`,
				`平台：${os} · Node ${node} · 时区 ${tz}`,
				`模块开关：规则与角色=${flags.profile ? "开" : "关"}，项目工作台=${flags.multiProject ? "开" : "关"}，Magpie网关=${flags.magpieGateway ? "开" : "关"}`
			];
			if (snapshot) {
				lines.push(`宿主模型：${snapshot.host.modelsAvailable ? `${snapshot.host.providerCount} 提供方 / ${snapshot.host.modelCount} 模型` : snapshot.host.modelStatus}`);
				lines.push(`子代理通道：${snapshot.host.subagentsAvailable ? snapshot.host.subagentProviders.join(", ") || "无" : snapshot.host.subagentStatus}`);
				lines.push(`外部 CLI：${snapshot.clis.map((cli) => `${cli.displayName}=${cliReady(cli) ? "就绪" : cli.localStatus}/${cli.bridgeStatus}${cli.version ? `(${cli.version})` : ""}`).join("；")}`);
				lines.push(`滴答清单：${snapshot.integrations.dida.status}${snapshot.integrations.dida.route ? `(${snapshot.integrations.dida.route})` : ""}`);
				lines.push(`外部日历：${snapshot.integrations.appleCalendar.status}${snapshot.integrations.appleCalendar.activeBackend ? `(${snapshot.integrations.appleCalendar.activeBackend})` : ""}`);
			} else lines.push("运行环境快照：未获取到");
			return lines.join("\n");
		}
		function overview(snapshot, profile, multiProject, failed) {
			const bothOff = !profile && !multiProject;
			if (failed || bothOff || snapshot && !snapshot.host.modelsAvailable) return {
				status: "blocked",
				title: BLOCKED,
				detail: bothOff ? "全部功能模块已停用，请在下方重新开启。" : failed || !snapshot ? "" : modelBlockReason(snapshot.host)
			};
			if (!snapshot) return {
				status: "loading",
				title: "正在检测运行环境…",
				detail: ""
			};
			const cliCount = snapshot.clis.filter(cliReady).length;
			const didaAvailable = snapshot.integrations.dida.status === "direct" || snapshot.integrations.dida.status === "gateway-unverified";
			const calendar = snapshot.integrations.appleCalendar;
			const calendarAvailable = calendar.status === "ready" || !calendar.supportedPlatform;
			const missing = snapshot.clis.length - cliCount + Number(!didaAvailable) + Number(!calendarAvailable);
			if (profile && multiProject && snapshot.host.nativeModelCount > 0 && cliCount > 0 && didaAvailable && calendarAvailable) return {
				status: "ready",
				title: `运行环境已就绪 · ${snapshot.host.providerCount} 个模型提供方 · ${cliCount} 路外部 CLI`,
				detail: ""
			};
			if (snapshot.host.nativeModelCount === 0) return {
				status: "partial",
				title: "已检测到外部执行器模型",
				detail: `${MODEL_GUIDANCE}，以使用原生模型编排。`
			};
			return {
				status: "partial",
				title: missing ? `核心功能已就绪 · ${missing} 项可选能力未启用` : "核心功能已就绪",
				detail: !profile || !multiProject ? "可在下方启用其余功能模块。" : "可在「运行环境」查看安装指引与连通状态。"
			};
		}
		/** 概览三态：A 阻断提示面、B 轻卡、C 单行摘要。 */
		function Overview({ summary, busy, failed, checkedAt, onRefresh, onInspect }) {
			const refreshBtn = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "dsh-wp-ps-action dsh-wp-ps-refresh",
				disabled: busy,
				onClick: onRefresh,
				children: busy ? "检测中…" : failed ? "重试" : "重新检测"
			});
			if (summary.status === "ready") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-ps-meta-bar",
				"data-status": "ready",
				role: "status",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "dsh-wp-ps-meta-bar-main",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {
						className: "dsh-wp-ps-dot",
						"data-tone": "ready",
						"aria-hidden": "true"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: summary.title })]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "dsh-wp-ps-meta-bar-actions",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-wp-ps-meta",
							children: checkedAt
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsh-wp-ps-link",
							onClick: onInspect,
							children: "查看环境"
						}),
						refreshBtn
					]
				})]
			});
			const loading = summary.status === "loading";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: summary.status === "blocked" ? "dsh-wp-ps-banner-blocked" : "dsh-wp-ps-banner",
				"data-status": summary.status,
				role: "status",
				"aria-busy": busy || loading,
				children: [
					loading ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-ps-skeleton",
						"aria-hidden": "true",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { width: "42%" } }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { width: "64%" } })]
					}) : summary.status === "blocked" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WarnIcon, {}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {
						className: "dsh-wp-ps-dot",
						"data-tone": "pending",
						"aria-hidden": "true"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-wp-ps-summary",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: summary.title }),
							summary.detail && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: summary.detail }),
							summary.status !== "blocked" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-wp-ps-meta",
								children: checkedAt
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "dsh-wp-ps-banner-actions",
						children: [!loading && summary.status !== "blocked" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsh-wp-ps-link",
							onClick: onInspect,
							children: "查看环境"
						}), refreshBtn]
					})
				]
			});
		}
		function Group({ title, aside, children }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dsh-wp-ps-group",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-wp-ps-group-head",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: title }), aside && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-wp-ps-group-aside",
						children: aside
					})]
				}), children]
			});
		}
		function SettingRow({ title, children }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-ps-row",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: title }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-ps-row-value",
					children
				})]
			});
		}
		/** 骨架条与真实行同高，数量与真实内容一致，数据到达直接替换。 */
		function SkeletonRows({ lines }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-wp-ps-skeleton",
				"aria-hidden": "true",
				"data-lines": lines,
				children: Array.from({ length: lines }, (_, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-wp-ps-skeleton-row",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", { style: { width: index % 2 === 0 ? "84%" : "60%" } })
				}, index))
			});
		}
		/** 首次读取失败与「真实空态」分开：失败给线框警示 + 就地重试。 */
		function FailureRow({ onRetry }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-ps-fail",
				role: "alert",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(WarnIcon, {}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: FIRST_LOAD_ERROR }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dsh-wp-ps-action",
						onClick: onRetry,
						children: "重试"
					})
				]
			});
		}
		/** 宿主模块表单与诊断独立，接口失败时仍可保存开关。 */
		function PluginSettingsPage({ form, api = fetchEnvironment, testApi = testEnvironmentIntegration }) {
			const formState = (0, react.useSyncExternalStore)((callback) => form.subscribe(callback), () => form.getSnapshot());
			const { value } = formState;
			const [activeTab, setActiveTab] = (0, react.useState)("general");
			const [snapshot, setSnapshot] = (0, react.useState)();
			const [busy, setBusy] = (0, react.useState)(true);
			const [failed, setFailed] = (0, react.useState)(false);
			const [gatewaySaving, setGatewaySaving] = (0, react.useState)(false);
			const [gatewayNotice, setGatewayNotice] = (0, react.useState)("");
			const [testing, setTesting] = (0, react.useState)({});
			const [testResults, setTestResults] = (0, react.useState)({});
			const [diagCopied, setDiagCopied] = (0, react.useState)("");
			const generation = (0, react.useRef)(0);
			const load = (0, react.useCallback)(async (refresh) => {
				const request = ++generation.current;
				setBusy(true);
				setFailed(false);
				try {
					const result = await api(refresh);
					if (request === generation.current) setSnapshot(result);
				} catch {
					if (request === generation.current) setFailed(true);
				} finally {
					if (request === generation.current) setBusy(false);
				}
			}, [api]);
			(0, react.useEffect)(() => {
				load(false);
				return () => {
					generation.current++;
				};
			}, [load]);
			(0, react.useEffect)(() => {
				if (!gatewayNotice) return;
				const timer = setTimeout(() => setGatewayNotice(""), 2500);
				return () => clearTimeout(timer);
			}, [gatewayNotice]);
			(0, react.useEffect)(() => {
				if (!diagCopied) return;
				const timer = setTimeout(() => setDiagCopied(""), 2500);
				return () => clearTimeout(timer);
			}, [diagCopied]);
			const onTabKeyDown = (event, index) => {
				const next = event.key === "Home" ? 0 : event.key === "End" ? SETTINGS_TABS.length - 1 : event.key === "ArrowRight" ? (index + 1) % SETTINGS_TABS.length : event.key === "ArrowLeft" ? (index + SETTINGS_TABS.length - 1) % SETTINGS_TABS.length : void 0;
				if (next === void 0) return;
				event.preventDefault();
				setActiveTab(SETTINGS_TABS[next].id);
				(event.currentTarget.parentElement?.querySelectorAll("[role=\"tab\"]"))?.[next]?.focus();
			};
			const profile = value?.features?.profile !== false;
			const multiProject = value?.features?.multiProject !== false;
			const magpieGateway = value?.features?.magpieGateway !== false;
			const toggleMagpieGateway = async (next) => {
				if (gatewaySaving || !formState.writable) return;
				setGatewaySaving(true);
				setGatewayNotice("");
				try {
					if (!await form.mutate([{
						op: "set",
						path: ["features", "magpieGateway"],
						value: next
					}], formState.revision)) throw new Error("保存未成功，请重试。");
					setGatewayNotice(next ? "已开启 Magpie 网关检测。" : "已关闭 Magpie 网关检测，仅使用直连滴答 MCP。");
					load(true);
				} catch (error) {
					setGatewayNotice(error instanceof Error ? error.message : String(error));
				} finally {
					setGatewaySaving(false);
				}
			};
			const runTest = async (target) => {
				if (testing[target]) return;
				setTesting((prev) => ({
					...prev,
					[target]: true
				}));
				try {
					const result = await testApi(target);
					setTestResults((prev) => ({
						...prev,
						[target]: result
					}));
				} catch (error) {
					setTestResults((prev) => ({
						...prev,
						[target]: {
							ok: false,
							target,
							message: error instanceof Error ? error.message : "连接测试失败，请稍后重试。"
						}
					}));
				} finally {
					setTesting((prev) => ({
						...prev,
						[target]: false
					}));
				}
			};
			const copyDiagnostic = async () => {
				const text = formatDiagnosticSummary(snapshot, {
					profile,
					multiProject,
					magpieGateway
				});
				try {
					if (!globalThis.navigator?.clipboard?.writeText) throw new Error("unavailable");
					await globalThis.navigator.clipboard.writeText(text);
					setDiagCopied("已复制");
				} catch {
					setDiagCopied("复制失败");
				}
			};
			const summary = overview(snapshot, profile, multiProject, failed && !snapshot);
			const checkedAt = snapshot ? `检测于 ${new Date(snapshot.checkedAt).toLocaleTimeString("zh-CN", { hour12: false })}` : "—";
			const platform = snapshot?.platform;
			const version$2 = snapshot?.pluginVersion ?? version;
			const retry = () => {
				load(true);
			};
			const modelState = snapshot ? modelRowState(snapshot.host) : void 0;
			const subagentState = snapshot ? subagentRowState(snapshot.host) : void 0;
			const didaState = snapshot ? didaRowState(snapshot.integrations.dida) : void 0;
			const calendarState = snapshot ? calendarRowState(snapshot.integrations.appleCalendar) : void 0;
			const renderTestFeedback = (target) => {
				const result = testResults[target];
				if (!result) return null;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "dsh-wp-ps-test-result",
					"data-ok": result.ok ? "true" : "false",
					role: "status",
					children: result.message
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-wp-plugin-settings",
				"data-ps-settings-page": "true",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
						className: "dsh-wp-ps-header",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-wp-ps-title-group",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h1", { children: "插件设置" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: "配置工作区规则、项目工作台与运行环境" })]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-wp-ps-tabs",
							role: "tablist",
							"aria-label": "插件设置分区",
							children: SETTINGS_TABS.map((tab, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								id: `dsh-wp-ps-tab-${tab.id}`,
								type: "button",
								role: "tab",
								"aria-selected": activeTab === tab.id,
								"aria-controls": `dsh-wp-ps-panel-${tab.id}`,
								tabIndex: activeTab === tab.id ? 0 : -1,
								onClick: () => setActiveTab(tab.id),
								onKeyDown: (event) => onTabKeyDown(event, index),
								children: tab.label
							}, tab.id))
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						id: "dsh-wp-ps-panel-general",
						role: "tabpanel",
						"aria-labelledby": "dsh-wp-ps-tab-general",
						className: "dsh-wp-ps-panel",
						hidden: activeTab !== "general",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Overview, {
								summary,
								busy,
								failed,
								checkedAt,
								onRefresh: retry,
								onInspect: () => setActiveTab("environment")
							}),
							failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dsh-wp-ps-notice",
								role: "alert",
								children: REFRESH_ERROR
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Group, {
								title: "功能模块",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModuleSettings, {
									form,
									embedded: true
								}), !profile && !multiProject && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "dsh-wp-ps-hint",
									children: "重新开启模块即可恢复工作区入口。"
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Group, {
								title: "配置入口",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsh-wp-ps-card",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SettingRow, {
										title: "工作区管理",
										children: "在左栏工作区「… → 管理工作区」配置项目模式、规则与编排。附加目录由 DSH 的“编辑工作区”管理。"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SettingRow, {
										title: "项目工作台",
										children: "从左栏「工作区总览」打开指挥台、会话、文件与日程任务。停用模块会保留已保存数据。"
									})]
								})
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						id: "dsh-wp-ps-panel-environment",
						role: "tabpanel",
						"aria-labelledby": "dsh-wp-ps-tab-environment",
						className: "dsh-wp-ps-panel",
						hidden: activeTab !== "environment",
						children: [
							failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dsh-wp-ps-notice",
								role: "alert",
								children: REFRESH_ERROR
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Group, {
								title: "宿主能力",
								aside: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-ps-meta",
									children: checkedAt
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dsh-wp-ps-action",
									disabled: busy,
									onClick: retry,
									children: busy ? "检测中…" : failed ? "重试" : "重新检测"
								})] }),
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "dsh-wp-ps-card",
									"aria-busy": busy,
									children: !snapshot ? busy ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SkeletonRows, { lines: HOST_SKELETON_ROWS }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FailureRow, { onRetry: retry }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(StatusRow, {
										title: "DSH 宿主模型目录",
										tone: modelState.tone,
										badge: modelState.label,
										copy: modelState.copy,
										guide: modelState.guide
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StatusRow, {
										title: "子代理调度通道",
										tone: subagentState.tone,
										badge: subagentState.label,
										copy: subagentState.copy
									})] })
								})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Group, {
								title: "外部 CLI 执行器",
								aside: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-ps-meta",
									children: "可选"
								}),
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "dsh-wp-ps-card",
									"aria-busy": busy,
									children: !snapshot ? busy ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SkeletonRows, { lines: CLI_SKELETON_ROWS }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FailureRow, { onRetry: retry }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsh-wp-ps-cli",
										role: "group",
										"aria-label": "本机 CLI Runtime",
										children: snapshot.clis.map((cli) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CliRow, {
											cli,
											onRetry: retry
										}, cli.id))
									})
								})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Group, {
								title: "日程与任务集成",
								aside: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dsh-wp-ps-meta",
									children: "可选"
								}),
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "dsh-wp-ps-card",
									"aria-busy": busy,
									children: !snapshot ? busy ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SkeletonRows, { lines: INTEGRATION_SKELETON_ROWS }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FailureRow, { onRetry: retry }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(StatusRow, {
											title: "滴答清单（MCP）",
											tone: didaState.tone,
											badge: didaState.label,
											copy: didaState.copy,
											action: didaState.testable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-wp-ps-action",
												disabled: !!testing.dida,
												onClick: () => {
													runTest("dida");
												},
												children: testing.dida ? "测试中…" : "测试连接"
											}),
											extra: renderTestFeedback("dida"),
											guide: didaState.guide
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-wp-ps-status-row",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												className: "dsh-wp-ps-status-top",
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-wp-ps-status-main",
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														className: "dsh-wp-ps-status-title",
														children: "Magpie MCP 网关通道"
													}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														className: "dsh-wp-ps-status-copy",
														children: "未检测到直连滴答 MCP 时，自动检测并经 Magpie 网关转发。"
													})]
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													className: "dsh-wp-ps-status-aside",
													children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Switch, {
														checked: magpieGateway,
														disabled: gatewaySaving || !formState.writable,
														label: "启用 Magpie MCP 网关通道",
														onChange: (checked) => {
															toggleMagpieGateway(checked);
														}
													})
												})]
											}), gatewayNotice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
												className: "dsh-wp-ps-test-result",
												"data-ok": "true",
												role: "status",
												children: gatewayNotice
											})]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(StatusRow, {
											title: "外部日历同步",
											tone: calendarState.tone,
											badge: calendarState.label,
											copy: calendarState.copy,
											action: calendarState.testable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-wp-ps-action",
												disabled: !!testing.calendar,
												onClick: () => {
													runTest("calendar");
												},
												children: testing.calendar ? "测试中…" : "测试连接"
											}),
											extra: renderTestFeedback("calendar"),
											guide: calendarState.guide
										})
									] })
								})
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						id: "dsh-wp-ps-panel-about",
						role: "tabpanel",
						"aria-labelledby": "dsh-wp-ps-tab-about",
						className: "dsh-wp-ps-panel",
						hidden: activeTab !== "about",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Group, {
							title: "版本与运行平台",
							aside: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsh-wp-ps-action",
								onClick: () => {
									copyDiagnostic();
								},
								children: diagCopied || "复制诊断摘要"
							}),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-wp-ps-card",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(SettingRow, {
										title: "插件版本",
										children: ["v", version$2]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SettingRow, {
										title: "运行平台",
										children: platform ? `${PLATFORM_NAMES[platform.os] ?? platform.os} (${platform.arch}) · Node ${platform.nodeVersion}` : "—"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SettingRow, {
										title: "系统时区",
										children: platform?.timeZone ?? "—"
									})
								]
							})
						})
					})
				]
			});
		}
		//#endregion
		//#region src/client/index.tsx
		/**
		* dsh-workplace-pro client half (merged 2026-10).
		*
		* Always-on:
		* - the profile client runtime (the `workspaceProfile` Remote namespace +
		*   locale dictionaries) — the manage dialog reads feature flags and stored
		*   configuration through it even with a feature off;
		* - the 管理工作区 / 打开本地目录 entries in the native workspace 「…」 menu
		*   (DOM-level injection, self-healing) — also available from 工作区总览;
		* - the manage dialog itself: four tabs (目录 | 配置 | 技能 | 子智能体) plus
		*   module switches live on the native plugin settings page.
		*
		* Gated live by the volatile `features` row config:
		* - **profile on**: the `@子代理` mention source;
		* - **multiProject on**: the 项目文件夹 right-sidebar tab type + guide capsule,
		*   the Files header `⋯` entry, and the `@` project file source.
		*
		* The right sidebar is the product's: this plugin registers ONE **tab type**
		* (`ctx.sidebarRightTabs`) plus the body that type dispatches to (a keyed
		* `sidebar.right.pane.tab` slot), and navigates through the controller
		* (`ctx.sidebarRight`). Files are not previewed here — a row opens the file at
		* the product's own address and the product's preview tab owns the reading.
		*
		* Failure policy: mounting problems are logged, never thrown — an external
		* plugin must not take the GUI down. Slot bodies are wrapped in an error
		* boundary (`guarded`) because the slot runtime swallows render exceptions.
		* @module dsh-workplace-pro/client
		*/
		/** Probe for an optional cordis service without going through the proxy. */
		function probeService(ctx, name) {
			try {
				return ctx.reflect.get(name);
			} catch {
				return;
			}
		}
		/**
		* Services required before mounting. `slots` / `sidebarRightTabs` /
		* `sidebarRight` are the product's composition and right-sidebar services;
		* `remote` / `locale` are what the profile half's runtime and panels read.
		*/
		const inject = [
			"workspaces",
			"inputTriggers",
			"slots",
			"sidebarRightTabs",
			"sidebarRight",
			"remote",
			"locale",
			"layout",
			"sessions",
			"uiSession",
			"uiSession.sessionStatus",
			"uiWorkspace"
		];
		/** Apply claim: a duplicated client injection must not mount a second entry. */
		let claimed = false;
		/** The project tree's tab type id — also the key its body registers under. */
		const PROJECT_TYPE_ID = "dsh-workplace-pro/project";
		/**
		* Client plugin body.
		* @param ctx - the client cordis context (workspaces, slots, right sidebar, remote, locale).
		*/
		function apply(ctx) {
			if (claimed) return;
			claimed = true;
			ctx.effect(() => () => {
				claimed = false;
			}, "dsh-workplace-pro: apply claim");
			const api = createSpacesApi();
			const projectApi = createProjectBoardApi();
			const disposers = [];
			const mount = (name, install) => {
				try {
					const dispose = install();
					if (dispose !== void 0) disposers.push(dispose);
				} catch (error) {
					console.error(`[dsh-workplace-pro] ${name} mount failed:`, error);
				}
			};
			mount("styles", () => injectStyles());
			mount("profile runtime", () => {
				mountProfileRuntime(ctx);
			});
			ctx.inject(["configForms"], (scoped) => {
				scoped.effect(() => scoped.slots.inject("plugins.bundle.config", () => scoped.slots.register({
					name: "plugins.bundle.config",
					key: "dsh-workplace-pro"
				}, () => guarded("插件设置", (0, react.createElement)(PluginSettingsPage, { form: scoped.configForms.get("workplace-pro") })))), "dsh-workplace-pro: plugin settings");
			});
			let profileRemote;
			ctx.inject(["remote.workspaceProfile"], (scoped) => {
				profileRemote = scoped.remote.workspaceProfile;
			});
			let management;
			mount("workspace … menu entry", () => {
				management = mountWorkspaceMenuManageEntry({
					workspaces: ctx.workspaces,
					api,
					projectApi,
					profile: {
						getRemote: () => profileRemote,
						locale: ctx.locale
					}
				});
				return management.dispose;
			});
			let alive = true;
			let request = 0;
			let previous = {
				profile: false,
				multiProject: false
			};
			const gatedDisposers = [];
			let mentionDispose;
			const permanentMount = mount;
			const gatedMount = (name, install) => {
				try {
					const dispose = install();
					if (dispose) gatedDisposers.push(dispose);
				} catch (error) {
					console.error(`[dsh-workplace-pro] ${name} mount failed:`, error);
				}
			};
			ctx.inject(["remote.workspaceProfile"], (scoped) => {
				let reading = false;
				const refresh = async () => {
					if (!alive || reading || document.visibilityState === "hidden") return;
					reading = true;
					const ticket = ++request;
					let flags;
					try {
						flags = unwrap(await scoped.remote.workspaceProfile.features());
					} catch (error) {
						console.error("[dsh-workplace-pro] feature flags read failed:", error);
						return;
					} finally {
						reading = false;
					}
					if (!alive || ticket !== request) return;
					const profileOn = flags?.profile !== false;
					const multiOn = flags?.multiProject !== false;
					if (profileOn !== previous.profile) {
						mentionDispose?.();
						mentionDispose = void 0;
						try {
							if (profileOn) mentionDispose = mountProfileMentions(ctx);
						} catch (error) {
							console.error("[dsh-workplace-pro] profile mentions mount failed:", error);
						}
					}
					if (multiOn === previous.multiProject) {
						previous.profile = profileOn;
						return;
					}
					previous = {
						profile: profileOn,
						multiProject: multiOn
					};
					for (const dispose of gatedDisposers.splice(0)) dispose();
					const mount = gatedMount;
					if (!multiOn) return;
					if (ctx.inputTriggers !== void 0) {
						const cwdFor = (sessionId) => {
							try {
								return probeService(ctx, "sessions")?.list?.getSnapshot().byId[sessionId]?.cwd;
							} catch {
								return;
							}
						};
						mount("file-reference source", () => ctx.inputTriggers.registerSource(createFileReferenceSource(api, { cwdFor })));
					}
					const tabs = ctx.sidebarRightTabs;
					const sidebar = ctx.sidebarRight;
					const slots = ctx.slots;
					let overview;
					const projectDirectoryAction = async (workspaceId, path) => {
						const board = await projectApi.read(workspaceId, "", false);
						if (projectForPath(board.folders, path)) return "open";
						if (board.settings?.mode === "multiple" && board.settings.candidates.some((candidate) => samePath(candidate.path, path))) return "register";
						if (board.settings?.mode === null) return "open";
					};
					const registerProject = async (workspaceId, path) => {
						await projectApi.change(workspaceId, path, { action: "register-project" });
						overview?.show(workspaceId, path);
					};
					if (slots !== void 0) mount("主会话侧栏图标", () => mountLeadSessionMark(slots, projectApi));
					const layoutService = probeService(ctx, "layout");
					const uiWorkspace = probeService(ctx, "uiWorkspace");
					const sessionIndex = probeService(ctx, "sessions");
					const sessionTitle = (id) => sessionIndex?.list?.getSnapshot().byId[id]?.displayTitle?.trim() || "新对话";
					/**
					* 把一段提示预填进某个原生会话的草稿：宿主的 composer 只认「会话绑定」，
					* 所以先 `retain` 这个会话、写入后再释放。宿主缺任一能力时安全跳过。
					* @returns 草稿是否真的写进去了（缺失能力或宿主拒绝时为 false）。
					*/
					let conversationInput;
					mount("会话草稿服务", () => {
						const binding = scoped.inject(["conversation"], (owner) => {
							conversationInput = owner.conversation.input;
							return () => {
								conversationInput = void 0;
							};
						});
						return () => {
							binding.dispose();
						};
					});
					const fillDraftPrompt = (sessionId, prompt) => {
						const sessionService = probeService(ctx, "sessions");
						const input = conversationInput ?? probeService(ctx, "conversation")?.input;
						if (typeof sessionService?.retain !== "function" || typeof input?.requestDraftInitialization !== "function") return false;
						const reference = sessionService.retain(sessionId, { source: "workplaceFolderHandoff" });
						try {
							reference.ready.catch(() => {});
							return input.requestDraftInitialization(reference.binding, {
								prompt,
								whenDraftExists: "keep"
							}) === "applied";
						} finally {
							reference.release();
						}
					};
					/** 预填草稿并切到该会话：交接弹窗不「立即发送」时的落点。 */
					const openDraftPrompt = (sessionId, prompt) => {
						fillDraftPrompt(sessionId, prompt);
						uiWorkspace?.openSession(sessionId);
					};
					/** 工作区自己的会话（工作区右键「双列会话」的候选）。 */
					const workspaceSessions = (workspaceId) => (ctx.workspaces.list.getSnapshot().items.find((item) => item.workspaceId === workspaceId)?.sessionIds ?? []).map((id) => ({
						id,
						title: sessionTitle(id)
					}));
					let split;
					if (slots !== void 0) mount("文件夹会话双列", () => {
						const sessionService = probeService(ctx, "sessions");
						if (typeof layoutService?.selectPanel !== "function" || typeof sessionService?.retain !== "function") return;
						split = mountFolderSplit(slots, layoutService, sessionService, {
							async createSession(workspaceId, path) {
								const id = (await projectApi.change(workspaceId, path, { action: "new-session" })).sessionId;
								if (id === void 0) throw new Error("原生会话已创建，但项目关联尚未完成");
								return {
									id,
									title: sessionTitle(id)
								};
							},
							openSingle: uiWorkspace === void 0 ? void 0 : (id) => uiWorkspace.openSession(id),
							async handoffToPane(sourceSessionId, workspaceId, path) {
								const created = await api.changeFolderSession(workspaceId, path, {
									action: "handoff-session",
									sourceSessionId,
									saveFile: false,
									autoSend: false
								});
								if (created.sessionId === void 0) throw new Error("原生会话已创建，但未能返回会话标识");
								if (created.draftPrompt) fillDraftPrompt(created.sessionId, created.draftPrompt);
								return {
									id: created.sessionId,
									title: created.title ?? sessionTitle(created.sessionId)
								};
							}
						});
						return () => {
							split?.dispose();
							split = void 0;
						};
					});
					if (slots !== void 0) mount("工作区总览", () => {
						const layout = layoutService;
						const sessions = sessionIndex;
						const uiSession = probeService(ctx, "uiSession");
						if (typeof layout?.selectPanel !== "function" || typeof uiWorkspace?.openSession !== "function") return;
						let pending;
						const cancelPreview = () => pending?.abort();
						const cases = caseViews();
						overview = mountProjectBoard(slots, layout, {
							cases,
							insertCaseDraft: fillDraftPrompt,
							api: projectApi,
							workspaces: ctx.workspaces.list,
							sessions: sessions?.list,
							status: uiSession?.sessionStatus,
							openSession: (id) => {
								cancelPreview();
								uiWorkspace.openSession(id);
							},
							openChild: (child) => {
								cancelPreview();
								uiWorkspace.openSession(child);
							},
							async unlinkSession(workspaceId, path, sessionId) {
								await api.changeFolderSession(workspaceId, path, {
									action: "unbind",
									sessionId
								});
							},
							async handoffSession(workspaceId, path, input) {
								const created = await api.changeFolderSession(workspaceId, path, {
									action: "handoff-session",
									...input
								});
								if (created.sessionId === void 0) throw new Error("原生会话已创建，但未能返回会话标识");
								cancelPreview();
								if (!input.autoSend && created.draftPrompt) openDraftPrompt(created.sessionId, created.draftPrompt);
								else uiWorkspace.openSession(created.sessionId);
								return {
									sessionId: created.sessionId,
									title: created.title,
									draftPrompt: created.draftPrompt,
									handoffFile: created.handoffFile
								};
							},
							cancelPreview,
							renderFiles: (workspace, project, openPath) => project.projectId && (0, react.createElement)(WorkbenchFiles, {
								key: project.projectId,
								ctx,
								scope: {
									workspaceId: workspace.workspaceId,
									projectId: project.projectId
								},
								root: project.path,
								workspaceRoot: workspace.path,
								openPath
							}),
							async openFile(workspace, project, path, request) {
								if (!project.projectId) return;
								cancelPreview();
								const controller = new AbortController();
								pending = controller;
								const signal = AbortSignal.any([controller.signal, request]);
								const scope = {
									workspaceId: workspace.workspaceId,
									projectId: project.projectId
								};
								const fromPanel = layout.panelInfo.getSnapshot().activePanelId;
								const systemOpen = (file) => createSpacesApi(void 0, scope).openPath(file, project.path, "file");
								try {
									const verified = await projectApi.preview(scope, path, project.path);
									signal.throwIfAborted();
									if (layout.panelInfo.getSnapshot().activePanelId !== fromPanel) return;
									if (/\.(docx?|md|markdown)$/i.test(verified.path) && sidebar?.mounted) {
										const sessionId = project.lead && verified.members.includes(project.lead) ? project.lead : verified.members[0];
										if (sessionId) {
											const ready = waitForProjectSidebar(sidebar.mounted, sessionId, signal);
											uiWorkspace.openSession(sessionId);
											if (await ready && !signal.aborted && sidebar.mounted.getSnapshot() === sessionId) sidebar.openResource(productFileAddress(sessionId, verified.path));
											else if (!signal.aborted && sidebar.mounted.getSnapshot() === void 0 && layout.panelInfo.getSnapshot().activePanelId === null) await systemOpen(verified.path);
											return;
										}
									}
									if (!signal.aborted) await systemOpen(verified.path);
								} catch (error) {
									if (!signal.aborted) throw error;
								} finally {
									if (pending === controller) pending = void 0;
								}
							},
							manageWorkspace: management?.openDialog,
							openSplit: split === void 0 ? void 0 : (workspaceId, path, records, currentId, options) => split?.show(workspaceId, path, records, currentId, options)
						});
						const publisher = scoped.inject([], (owner) => {
							owner.provide("workplaceCaseViews", cases);
						});
						return () => {
							publisher.dispose();
							overview?.dispose();
							overview = void 0;
						};
					});
					if (overview && slots !== void 0) mount("工作区总览右键图标", () => slots.inject?.("contextMenu.icon", () => slots.register({
						name: "contextMenu.icon",
						key: "dsh-workplace-pro.overview"
					}, () => (0, react.createElement)(OverviewIcon))) ?? slots.register({
						name: "contextMenu.icon",
						key: "dsh-workplace-pro.overview"
					}, () => (0, react.createElement)(OverviewIcon)));
					if (split && slots !== void 0) mount("双列会话右键图标", () => slots.inject?.("contextMenu.icon", () => slots.register({
						name: "contextMenu.icon",
						key: "dsh-workplace-pro.split"
					}, () => (0, react.createElement)(SplitViewIcon))) ?? slots.register({
						name: "contextMenu.icon",
						key: "dsh-workplace-pro.split"
					}, () => (0, react.createElement)(SplitViewIcon)));
					if (slots !== void 0 && typeof uiWorkspace?.openSession === "function") mount("会话面板「新建与接续」", () => {
						const runtimeQuotaListeners = /* @__PURE__ */ new Set();
						let runtimeQuotaRemote;
						const setRuntimeQuotaRemote = (next) => {
							if (runtimeQuotaRemote === next) return;
							runtimeQuotaRemote = next;
							for (const listener of runtimeQuotaListeners) listener();
						};
						const runtimeQuota = {
							getSnapshot: () => runtimeQuotaRemote,
							subscribe: (listener) => {
								runtimeQuotaListeners.add(listener);
								return () => {
									runtimeQuotaListeners.delete(listener);
								};
							}
						};
						const quotaHandle = typeof ctx.inject === "function" ? ctx.inject(["remote", "remote.runtimeBridge"], (scoped) => {
							scoped.effect(() => {
								const bridge = scoped.remote?.runtimeBridge;
								if (typeof bridge?.quota !== "function") return void 0;
								setRuntimeQuotaRemote(bridge);
								return () => {
									if (runtimeQuotaRemote === bridge) setRuntimeQuotaRemote(void 0);
								};
							}, "dsh-workplace-pro: optional runtimeBridge quota");
						}) : void 0;
						const offSection = mountSessionPanelHandoff(slots, {
							api: projectApi,
							changeFolderSession: api.changeFolderSession,
							workspaces: ctx.workspaces.list,
							sessions: sessionIndex?.list,
							openSession: (id) => uiWorkspace?.openSession(id),
							fillDraftPrompt,
							openSplit: split === void 0 ? void 0 : (workspaceId, path, records, currentId) => split?.show(workspaceId, path, records, currentId),
							openWorkspace: (sessionId) => {
								const items = ctx.workspaces.list.getSnapshot().items;
								const ws = items.find((item) => item.sessionIds?.includes(sessionId)) ?? items[0];
								if (ws) management?.openDialog(ws);
							},
							runtimeQuota
						});
						return () => {
							offSection();
							quotaHandle?.dispose?.();
						};
					});
					if (overview) mount("原生工作区总览菜单", () => {
						const menus = probeService(ctx, "contextMenus");
						if (menus === void 0) return;
						const offOverview = menus.register({
							id: "dsh-workplace-pro:workspace-overview",
							target: "workspace",
							order: 30,
							resolve(value) {
								const { workspaceId, path } = value;
								if (!workspaceId || !path) return [];
								return [{
									id: "workspace-overview",
									label: "工作区总览",
									icon: { key: "dsh-workplace-pro.overview" },
									run: () => overview?.show(workspaceId, path)
								}];
							}
						});
						const offSplit = split === void 0 ? void 0 : menus.register({
							id: "dsh-workplace-pro:workspace-split",
							target: "workspace",
							order: 35,
							resolve(value) {
								const { workspaceId, path } = value;
								if (!workspaceId || !path) return [];
								const records = workspaceSessions(workspaceId);
								const [first] = records;
								if (first === void 0) return [];
								return [{
									id: "workspace-split",
									label: "双列会话",
									icon: { key: "dsh-workplace-pro.split" },
									run: () => split?.show(workspaceId, path, records, first.id)
								}];
							}
						});
						return () => {
							offOverview();
							offSplit?.();
						};
					});
					if (tabs === void 0 || sidebar === void 0 || slots === void 0) {
						console.warn("[dsh-workplace-pro] right sidebar services unavailable; 项目文件夹 tab not registered");
						return;
					}
					mount("项目文件夹 tab type", () => tabs.register({
						id: PROJECT_TYPE_ID,
						kind: PROJECT_KIND_PROJECT,
						title: () => "项目文件夹",
						guide: [{
							order: 20,
							title: () => "项目文件夹",
							description: () => "主工作区与共享目录的文件树",
							icon: ProjectFolderIcon
						}]
					}));
					mount("项目文件夹 tab body", () => slots.register({
						name: "sidebar.right.pane.tab",
						key: PROJECT_TYPE_ID
					}, (props) => {
						const { useSessions, sessionId } = props;
						const cwd = useSessions((sessions) => sessions.byId[sessionId]?.cwd);
						const uiWorkspace = probeService(ctx, "uiWorkspace");
						const uiSession = probeService(ctx, "uiSession");
						const sessions = probeService(ctx, "sessions");
						const draftInput = probeService(ctx, "conversation")?.input;
						const sessionNavigation = typeof uiWorkspace?.openSession !== "function" ? void 0 : {
							openSession: (id) => uiWorkspace.openSession(id),
							workspaceList: ctx.workspaces.list,
							useSessions,
							openSplit: split?.show,
							openHandoff: typeof sessions?.retain === "function" && typeof draftInput?.requestDraftInitialization === "function" ? (id, file) => {
								const reference = sessions.retain(id, { source: "workplaceFolderHandoff" });
								try {
									reference.ready.catch(() => {});
									if (draftInput.requestDraftInitialization(reference.binding, {
										prompt: `请先阅读当前目录下的交接文件 ${JSON.stringify(file)}，据此继续任务。遇到事实、决定或下一步不明确的地方，请先核对文件或向我确认。`,
										whenDraftExists: "keep"
									}) !== "applied") throw new Error("原生会话已创建，但未能填入交接草稿。可从列表打开该会话。");
									uiWorkspace.openSession(id);
								} finally {
									reference.release();
								}
							} : void 0,
							status: uiSession?.sessionStatus
						};
						return guarded("项目文件夹", (0, react.createElement)(ProjectTab, {
							ctx: runtimeContextFor(ctx),
							api,
							sessionId,
							cwd,
							sessionNavigation,
							openOverview: overview?.show,
							projectDirectoryAction,
							registerProject,
							resolveWorkspaceId: (at) => ctx.workspaces.list.getSnapshot().items.find((item) => samePath(item.path, at))?.workspaceId,
							openPreview: (path) => {
								sidebar.openResource(productFileAddress(sessionId, path));
							}
						}));
					}));
					mount("Files header entry", () => mountFilesHeaderEntry({ openProjectTab: () => {
						sidebar.openTab(PROJECT_KIND_PROJECT);
					} }));
				};
				refresh();
				const onFeatures = () => {
					refresh();
				};
				document.addEventListener("visibilitychange", onFeatures);
				window.addEventListener("dsh-workplace-pro:features", onFeatures);
				const timer = window.setInterval(onFeatures, 2e3);
				permanentMount("feature observer", () => () => {
					window.clearInterval(timer);
					document.removeEventListener("visibilitychange", onFeatures);
					window.removeEventListener("dsh-workplace-pro:features", onFeatures);
				});
			});
			ctx.effect(() => () => {
				alive = false;
				request += 1;
				mentionDispose?.();
				for (const dispose of gatedDisposers.splice(0)) dispose();
				for (const dispose of disposers.splice(0)) dispose();
			}, "dsh-workplace-pro: ui mounts");
		}
		function WorkbenchFiles({ ctx, scope, root, workspaceRoot, openPath }) {
			const { workspaceId, projectId } = scope;
			const api = (0, react.useMemo)(() => createSpacesApi(void 0, {
				workspaceId,
				projectId
			}), [workspaceId, projectId]);
			return (0, react.createElement)(ProjectTab, {
				ctx: runtimeContextFor(ctx),
				api,
				sessionId: `workbench:${projectId}`,
				cwd: root,
				mainArea: true,
				workspaceId,
				workspaceRoot,
				resolveWorkspaceId: () => workspaceId,
				openPreview: openPath
			});
		}
		function waitForProjectSidebar(store, sessionId, signal) {
			return new Promise((resolve) => {
				let frame = 0;
				let secondFrame = 0;
				let timer = 0;
				let unsubscribe = () => {};
				const finish = (ready) => {
					window.clearTimeout(timer);
					window.cancelAnimationFrame(frame);
					window.cancelAnimationFrame(secondFrame);
					signal.removeEventListener("abort", cancel);
					unsubscribe();
					resolve(ready);
				};
				const cancel = () => finish(false);
				const check = () => {
					const mounted = store.getSnapshot();
					if (mounted !== void 0 && mounted !== sessionId) {
						finish(false);
						return;
					}
					if (mounted !== sessionId || frame !== 0) return;
					frame = window.requestAnimationFrame(() => {
						secondFrame = window.requestAnimationFrame(() => finish(store.getSnapshot() === sessionId));
					});
				};
				if (signal.aborted) {
					resolve(false);
					return;
				}
				unsubscribe = store.subscribe(check);
				signal.addEventListener("abort", cancel, { once: true });
				timer = window.setTimeout(cancel, 5e3);
				check();
			});
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		exports.waitForProjectSidebar = waitForProjectSidebar;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map