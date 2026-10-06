window.__ModuleLoader__.load({
	id: "dsh-workplace-pro",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		let react_dom = require("react-dom");
		let react_dom_client = require("react-dom/client");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region src/client/api.ts
		/**
		* Client-side spaces API: the fetch face over the host's
		* `/codex-project/api` routes (same-origin GUI, loopback-fenced host side).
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
		async function request(base, method, path, body) {
			let response;
			try {
				response = await fetch(`${base}${path}`, {
					method,
					headers: body === void 0 ? void 0 : { "content-type": "application/json" },
					body: body === void 0 ? void 0 : JSON.stringify(body)
				});
			} catch (error) {
				throw new SpacesApiError(0, `网络请求失败：${error instanceof Error ? error.message : String(error)}`);
			}
			if (!response.ok) {
				let message = `HTTP ${response.status}`;
				try {
					const parsed = await response.json();
					if (typeof parsed.error === "string") message = parsed.error;
				} catch {}
				throw new SpacesApiError(response.status, message);
			}
			return await response.json();
		}
		/** Create the dirs API client against one base path. */
		function createSpacesApi(base = "/codex-project/api") {
			const enc = encodeURIComponent;
			return {
				getDirs: async (workspaceId) => {
					return (await request(base, "GET", `/dirs?workspaceId=${enc(workspaceId)}`)).dirs;
				},
				setDirs: async (workspaceId, dirs) => {
					return (await request(base, "PUT", "/dirs", {
						workspaceId,
						dirs
					})).dirs;
				},
				openPath: async (path) => {
					await request(base, "POST", "/open-directory", { path });
				},
				pickList: async (path) => {
					return await request(base, "GET", `/pick-list?path=${enc(path)}`);
				},
				project: async (cwd) => {
					return (await request(base, "GET", `/project?cwd=${enc(cwd)}`)).project;
				},
				listDir: async (cwd, path) => {
					return await request(base, "GET", `/list?cwd=${enc(cwd)}&path=${enc(path)}`);
				},
				searchProject: async (cwd, query) => {
					return (await request(base, "GET", `/search?cwd=${enc(cwd)}&query=${enc(query)}`)).results;
				},
				upload: async (cwd, dir, files) => {
					return (await request(base, "POST", "/upload", {
						cwd,
						dir,
						files
					})).count;
				},
				downloadUrl: (cwd, path) => `${base}/file?cwd=${enc(cwd)}&path=${enc(path)}&download=1`
			};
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
		/**
		* The in-page directory browser body.
		* @param props - the api, the initial path, and the pick/cancel callbacks.
		*/
		function FolderPicker(props) {
			const { api, initialPath, onPick, onCancel } = props;
			const inputId = (0, react.useId)();
			const [path, setPath] = (0, react.useState)(initialPath);
			const [draft, setDraft] = (0, react.useState)("");
			const [level, setLevel] = (0, react.useState)(null);
			const [error, setError] = (0, react.useState)(null);
			const [busy, setBusy] = (0, react.useState)(false);
			/** Browse `target` (any accepted form); on success adopt its canonical path
			*  (the host resolves Git-Bash `/c`-style input to a native drive path). */
			const go = async (target) => {
				setError(null);
				setBusy(true);
				setDraft("");
				try {
					const next = await api.pickList(target);
					setLevel(next);
					setPath(next.path);
				} catch (reason) {
					setLevel(null);
					setError(reason instanceof Error ? reason.message : String(reason));
				} finally {
					setBusy(false);
				}
			};
			(0, react.useEffect)(() => {
				go(initialPath);
			}, [api, initialPath]);
			const submitDraft = () => {
				const typed = draft.trim();
				if (typed !== "" && typed !== path) go(typed);
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-cxp-folder-picker",
				"data-dsh-codex-project-folder-picker": true,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-cxp-folder-picker-path",
						title: path,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconFolderOpenOutlineRegular, { size: 16 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-cxp-folder-picker-crumb",
							children: path
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-cxp-folder-picker-field",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
							className: "dsh-cxp-folder-picker-label",
							htmlFor: inputId,
							children: "目录路径"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsh-cxp-folder-picker-jump",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								id: inputId,
								className: "dsh-cxp-folder-picker-input",
								type: "text",
								value: draft,
								placeholder: "输入目录路径，回车跳转",
								spellCheck: false,
								onKeyDown: (event) => {
									if (event.key === "Enter") submitDraft();
								},
								onChange: (event) => setDraft(event.target.value)
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "outline",
								disabled: busy || draft.trim() === "",
								onClick: submitDraft,
								children: "跳转"
							})]
						})]
					}),
					error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-cxp-panel-error",
						role: "alert",
						children: ["无法读取目录：", error]
					}),
					level !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-cxp-folder-picker-actions",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "ghost",
								disabled: busy || level.parent === null,
								onClick: () => {
									if (level.parent !== null) go(level.parent);
								},
								children: "↑ 上级"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "ghost",
								disabled: busy || level.home === path,
								onClick: () => {
									go(level.home);
								},
								children: "主页"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } })
						]
					}),
					busy && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						role: "status",
						className: "dsh-cxp-folder-picker-busy",
						children: "加载中…"
					}),
					level !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-cxp-folder-picker-list",
						"aria-busy": busy,
						children: [level.dirs.length === 0 && !busy && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsh-cxp-dialog-empty",
							children: "（无子目录）"
						}), level.dirs.map((dir) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "dsh-cxp-folder-picker-row",
							disabled: busy,
							onClick: () => {
								go(dir.path);
							},
							title: dir.path,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconFolderOpenOutlineRegular, { size: 16 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-cxp-folder-picker-name",
								children: dir.name
							})]
						}, dir.path))]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-cxp-folder-picker-footer",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-cxp-folder-picker-hint",
								children: "选择当前所在目录作为附加可写目录"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "ghost",
								onClick: onCancel,
								children: "取消"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								className: "dsh-cxp-folder-picker-confirm",
								variant: "primary",
								disabled: level === null || busy,
								onClick: () => {
									if (level !== null) onPick(level.path);
								},
								children: "选择当前目录"
							})
						]
					})
				]
			});
		}
		//#endregion
		//#region src/client/workspace-dialog.tsx
		/**
		* The 管理工作区 dialog: the plugin's own small popup (rendered into
		* `document.body`, closed by Escape / outside click / the close button) that
		* manages one workspace's ADDITIONAL writable directories.
		*
		* Face: shows the workspace's own path (read-only) plus its additional-dir
		* list (each removable) and an 添加 button that opens an IN-PAGE folder picker
		* (`FolderPicker`). The picker replaces any OS-native folder dialog: native
		* dialogs spawned by the background dsh web process never grab the foreground
		* (they open behind the browser), so the selection is rendered in-page, where
		* it is always on top of the GUI and focused.
		* @module dsh-workplace-pro/client/workspace-dialog
		*/
		/**
		* The manage-dialog body.
		* @param props - the workspace, the dirs API, the workspaces service, and the close callback.
		*/
		function WorkspaceDialog(props) {
			const { workspace, api, workspaces, onClose } = props;
			const [dirs, setDirs] = (0, react.useState)(null);
			const [error, setError] = (0, react.useState)(null);
			const [busy, setBusy] = (0, react.useState)(false);
			const [picking, setPicking] = (0, react.useState)(false);
			const refresh = async () => {
				try {
					setDirs(await api.getDirs(workspace.workspaceId));
					setError(null);
				} catch (reason) {
					setError(reason instanceof Error ? reason.message : String(reason));
				}
			};
			(0, react.useEffect)(() => {
				refresh();
			}, [api, workspace.workspaceId]);
			(0, react.useEffect)(() => {
				const onKeyDown = (event) => {
					if (event.key !== "Escape") return;
					if (picking) setPicking(false);
					else onClose();
				};
				document.addEventListener("keydown", onKeyDown);
				return () => {
					document.removeEventListener("keydown", onKeyDown);
				};
			}, [picking, onClose]);
			const run = async (operation) => {
				setBusy(true);
				setError(null);
				try {
					await operation();
					await refresh();
				} catch (reason) {
					setError(reason instanceof Error ? reason.message : String(reason));
				} finally {
					setBusy(false);
				}
			};
			const addPickedDirectory = (picked) => run(async () => {
				setPicking(false);
				const current = dirs ?? [];
				if (current.some((candidate) => samePath(candidate, picked))) return;
				await api.setDirs(workspace.workspaceId, [...current, picked]);
			});
			const removeDirectory = (root) => run(async () => {
				const current = dirs ?? [];
				await api.setDirs(workspace.workspaceId, current.filter((candidate) => !samePath(candidate, root)));
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-cxp-dialog-overlay",
				"data-dsh-codex-project-dialog": true,
				onClick: (event) => {
					if (event.target === event.currentTarget) {
						if (picking) setPicking(false);
						else onClose();
					}
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsh-cxp-dialog",
					role: "dialog",
					"aria-modal": "true",
					"aria-label": `管理工作区：${workspace.title}`,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-cxp-dialog-header",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-cxp-dialog-title",
								children: picking ? "选择附加可写目录" : `管理工作区「${workspace.title}」`
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "ghost",
								onClick: () => {
									if (picking) setPicking(false);
									else onClose();
								},
								"aria-label": picking ? "返回" : "关闭",
								title: picking ? "返回" : "关闭",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconCloseOutlineRegular, {})
							})
						]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: `dsh-cxp-dialog-body${picking ? " dsh-cxp-dialog-picking" : ""}`,
						children: picking ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FolderPicker, {
							api,
							initialPath: workspace.path,
							onPick: (picked) => {
								addPickedDirectory(picked);
							},
							onCancel: () => setPicking(false)
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
							error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-cxp-panel-error",
								role: "alert",
								children: ["操作失败：", error]
							}),
							dirs === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dsh-cxp-dialog-empty",
								children: "加载中…"
							}),
							dirs !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsh-cxp-dialog-content",
								"aria-busy": busy,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsh-cxp-dialog-section",
										children: "工作区"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsh-cxp-primary-directory",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-cxp-root-info",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
												className: "dsh-cxp-root-label",
												children: [workspace.title, " · 主目录"]
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "dsh-cxp-root-path",
												children: workspace.path
											})]
										})
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsh-cxp-dialog-section",
										children: "附加可写目录"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsh-cxp-dialog-hint",
										children: "当前工作区内的会话可读写这些目录。"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsh-cxp-dialog-rows",
										children: dirs.map((root) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-cxp-dialog-row",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												className: "dsh-cxp-root-info",
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-cxp-root-label",
													children: basename(root)
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-cxp-root-path",
													children: root
												})]
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-cxp-icon-btn",
												title: "移除附加目录",
												"aria-label": `移除附加目录 ${basename(root)}`,
												disabled: busy,
												onClick: () => {
													removeDirectory(root);
												},
												children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconTrashOutlineRegular, {})
											})]
										}, root))
									}),
									busy && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										role: "status",
										className: "dsh-cxp-dialog-hint",
										children: "正在更新目录…"
									}),
									dirs.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsh-cxp-dialog-empty",
										children: "还没有附加可写目录。"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										variant: "primary",
										className: "dsh-cxp-dialog-add",
										disabled: busy,
										onClick: () => setPicking(true),
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconPlusOutlineRegular, {}), " 添加附加目录"]
									})
								]
							})
						] })
					})]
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
		* @param deps - the workspaces service (identity) and the spaces API.
		* @returns the disposer.
		*/
		function mountWorkspaceMenuManageEntry(deps) {
			const { workspaces, api } = deps;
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
			const openDialog = (workspace) => {
				closeDialog();
				dialogHost = document.createElement("div");
				dialogHost.dataset.dshCodexProjectDialog = "";
				document.body.appendChild(dialogHost);
				dialogRoot = (0, react_dom_client.createRoot)(dialogHost);
				dialogRoot.render((0, react.createElement)(WorkspaceDialog, {
					workspace,
					api,
					workspaces,
					onClose: closeDialog
				}));
			};
			/** One native-cell menu row: icon + label, self-bound click. */
			const menuRow = (idAttribute, label, icon, onClick) => (0, react.createElement)("button", {
				type: "button",
				role: "menuitem",
				[idAttribute]: "",
				className: "dsh-cxp-menu-item",
				onClick: (event) => {
					event.stopPropagation();
					onClick();
				}
			}, (0, react.createElement)(react.Fragment, null, (0, react.createElement)("span", { className: "dsh-cxp-menu-icon" }, icon), (0, react.createElement)("span", { className: "dsh-cxp-menu-label" }, label)));
			const ensure = () => {
				if (typeof document === "undefined") return;
				const row = openWorkspaceRow();
				if (row === null) return;
				const menu = workspaceMenuPopup(row);
				if (menu === null) return;
				if (menu.querySelector("[data-dsh-codex-project-menu-actions]") !== null) return;
				const viewport = menu.querySelector("[role=\"presentation\"]") ?? menu;
				const wrapper = row.querySelector("button")?.parentElement ?? void 0;
				const host = document.createElement("div");
				host.dataset.dshCodexProjectMenuActions = "";
				const root = (0, react_dom_client.createRoot)(host);
				itemRoots.add(root);
				(0, react_dom.flushSync)(() => {
					root.render((0, react.createElement)(react.Fragment, null, menuRow("data-dsh-codex-project-menu-open-directory", MENU_OPEN_DIRECTORY_LABEL, (0, react.createElement)(_deepseek_ai_dsh_client_ui_primitives.IconFolderOpenOutlineRegular, { size: 14 }), () => {
						const workspace = workspaceOfRow(row, workspaces);
						if (workspace === void 0) return;
						closeNativeMenu();
						api.openPath(workspace.path).catch((error) => {
							console.error("[dsh-workplace-pro] open path failed:", error);
						});
					}), menuRow("data-dsh-codex-project-menu-manage", MENU_MANAGE_LABEL, (0, react.createElement)(_deepseek_ai_dsh_client_ui_primitives.IconSettingsOutlineRegular, { size: 14 }), () => {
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
			const observer = new MutationObserver(() => {
				ensure();
			});
			startWaitObserver();
			return () => {
				observer.disconnect();
				document.removeEventListener("pointerout", stopLeaveArm, true);
				closeDialog();
				for (const root of itemRoots) root.unmount();
				itemRoots.clear();
				for (const timer of pendingCloses) clearTimeout(timer);
				pendingCloses.clear();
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
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
				open,
				anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dsh-cxp-files-tool",
					"data-dsh-codex-project-files-entry": true,
					title: "项目",
					"aria-label": "项目",
					"aria-haspopup": "menu",
					"aria-expanded": open,
					onClick: () => {
						setOpen((value) => !value);
					},
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconEllipsisOutlineRegular, {})
				}),
				items: [{
					id: OPEN_PROJECT_ID,
					label: "项目文件夹",
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconFolderOpenOutlineRegular, { size: 14 })
				}],
				onSelect: select,
				onClose: () => {
					setOpen(false);
				},
				align: "end",
				side: "bottom",
				portal: true,
				dense: true,
				className: "dsh-cxp-files-menu"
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
				if (header.querySelector("[data-dsh-codex-project-files-entry]") !== null) return;
				retire();
				host = document.createElement("div");
				host.className = "dsh-cxp-files-entry";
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
			const observer = new MutationObserver(() => {
				ensure();
			});
			startWaitObserver();
			return () => {
				observer.disconnect();
				retire();
			};
		}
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
					className: "dsh-cxp-tab-note",
					"data-dsh-codex-project-crash": this.props.label,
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
/* 按 DSH-PLUGIN-DESIGN-SYSTEM 2.0 统一语义，Canvas 交由宿主。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) {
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
  --radius-lg: 20px;
  --radius-md: 12px;
  --radius-sm: 8px;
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) *,
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) *::before {
  box-sizing: border-box;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(button, input) {
  font: inherit;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(button, input, [role="button"]):focus-visible {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) button:disabled {
  opacity: .4;
  cursor: default;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog]) :is(.dsh-cxp-tab-error, .dsh-cxp-panel-error, .dsh-cxp-files-status-fail) {
  color: var(--dsw-alias-state-error-primary);
  border: 1px solid var(--plugin-edge);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
/* 注入宿主工作区菜单的行：取值逐条对齐宿主 Menu.item，插进去与原生行等高。 */
[data-dsh-codex-project-menu-actions] .dsh-cxp-menu-item {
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
[data-dsh-codex-project-menu-actions] .dsh-cxp-menu-item:hover:not(:disabled),
[data-dsh-codex-project-menu-actions] .dsh-cxp-menu-item:focus-visible:not(:disabled) {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-menu-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-menu-icon, var(--dsw-alias-label-tertiary));
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-menu-icon svg {
  width: 14px;
  height: 14px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-menu-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 管理工作区：主目录一个 Surface，附加目录采用连续 ObjectRow。 */
[data-dsh-codex-project-dialog].dsh-cxp-dialog-overlay {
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
[data-dsh-codex-project-dialog] .dsh-cxp-dialog {
  width: min(100%, 600px);
  max-height: calc(100dvh - 48px);
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-lg);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, var(--plugin-surface-control)));
  box-shadow: var(--dsw-elevation-prominent, none);
  overflow: hidden;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-4) var(--page-gutter) var(--space-3);
  flex: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-title {
  font-size: 16px;
  line-height: 24px;
  font-weight: 500;
  min-width: 0;
  overflow-wrap: anywhere;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0 var(--page-gutter) var(--page-gutter);
}
[data-dsh-codex-project-dialog] .dsh-cxp-dialog-picking {
  display: flex;
}
[data-dsh-codex-project-dialog] .dsh-cxp-dialog-picking .dsh-cxp-folder-picker-list {
  flex: 1 1 160px;
  min-height: 80px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-section {
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
  margin: var(--space-1) 0 0;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-primary-directory {
  background: var(--plugin-surface-subtle);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
}
/* ObjectRow 序列：行内文字落 Content Rail，Surface 只向外扩。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-rows {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-row {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-row:hover {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-root-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-root-label {
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-root-path {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-dialog-empty, .dsh-cxp-dialog-hint, .dsh-cxp-folder-picker-hint, .dsh-cxp-tab-hint) {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-empty {
  padding: var(--space-4) 0;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-dialog-add {
  align-self: flex-start;
  min-height: 40px;
  border-radius: var(--radius-md);
}
/* Icon Button（2.0 §12.5）：28px，与宿主 Modal 的关闭键同尺寸。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-icon-btn, .dsh-cxp-tab-icon-btn) {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-icon-btn, .dsh-cxp-tab-icon-btn) svg {
  width: 16px;
  height: 16px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-icon-btn, .dsh-cxp-tab-icon-btn):hover:not(:disabled) {
  background: var(--plugin-interactive-hover);
  color: var(--dsw-alias-label-primary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-icon-btn, .dsh-cxp-tab-icon-btn):active:not(:disabled) {
  background: var(--plugin-interactive-active);
}
/* 目录选择器共用于弹窗与侧栏。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-height: 0;
  flex: 1;
}
[data-dsh-codex-project-tab] > .dsh-cxp-folder-picker {
  overflow-y: auto;
  overflow-x: hidden;
  padding: var(--space-4) var(--page-gutter);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-path {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--plugin-surface-subtle);
  min-width: 0;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-path svg {
  flex: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-crumb {
  min-width: 0;
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-label {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-jump {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
/* Standard Control（2.0 §12.1）：36px / 14px / 12px radius。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-input {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-busy {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-list {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-row {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-row > svg {
  flex: none;
  width: var(--leading-size);
  height: 16px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-row:hover:not(:disabled) {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-row:active:not(:disabled) {
  background: var(--plugin-interactive-active);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--plugin-edge);
  flex: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-hint {
  flex-basis: 100%;
}
/* Primary Action（2.0 §12.2）：40px，与弹窗内的主操作同高。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-folder-picker-confirm {
  min-height: 40px;
  border-radius: var(--radius-md);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog]) .dsh-cxp-folder-picker-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
/* Object List：搜索独占一行，QuietAction 独立排列，320px 不挤压输入。 */
[data-dsh-codex-project-tab] {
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
.dsh-cxp-files-toolbar {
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
.dsh-cxp-files-tools {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search:focus-within {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
/* 窄面板（≤300px）：只收搜索框自己的内部留白（省 12px），把宽度让给四个操作键，
   仍不换行、不动 Page Rail。 */
@container (max-width: 300px) {
  .dsh-cxp-files-search {
    gap: var(--space-1);
    padding: 0 var(--space-2);
  }
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search > svg {
  flex: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-input {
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
[data-dsh-codex-project-tab] .dsh-cxp-files-search-input:focus-visible {
  outline: none;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-spin {
  flex: none;
  font-size: 12px;
  line-height: 18px;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tab-tree, .dsh-cxp-files-search-results) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-gutter: stable;
  padding: var(--space-1) var(--page-gutter) var(--space-4);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-results {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
/* Nav Row：30px（贴齐宿主 Files 面板），Surface 向外扩 8px，文字仍落 Content Rail。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-row, .dsh-cxp-files-search-row) {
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
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-row {
  flex: none;
  min-height: var(--object-row);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-row, .dsh-cxp-files-search-row):hover {
  background: var(--plugin-interactive-hover);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-row, .dsh-cxp-files-search-row):active {
  background: var(--plugin-interactive-active);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-row, .dsh-cxp-files-search-row)[aria-pressed="true"] {
  background: var(--plugin-interactive-selected);
  font-weight: 500;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-tree-missing {
  cursor: default;
  color: var(--dsw-alias-label-secondary);
}
/* Leading Rail（2.0 §4.6）：固定 20px 前导列 + 12px 间距。树行与搜索结果行共用。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-icon, .dsh-cxp-leading) {
  flex: none;
  width: var(--leading-size);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-label-tertiary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-name, .dsh-cxp-files-search-name) {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-name {
  display: flex;
  flex-direction: column;
  text-align: left;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-title {
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-search-path {
  font-size: 12px;
  line-height: 18px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-tree-symlink {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-row-copied {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) :is(.dsh-cxp-tree-note, .dsh-cxp-tab-note) {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  padding: var(--space-3) 0;
  overflow-wrap: anywhere;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-files-status {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  padding: var(--space-2) var(--space-3);
  margin: 0 var(--page-gutter) var(--space-3);
  overflow-wrap: anywhere;
}
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-refresh-spinning svg {
  animation: dsh-cxp-refresh-spin .5s linear infinite;
}
@keyframes dsh-cxp-refresh-spin {to {
  transform: rotate(360deg);
} }
/* 刷新闪烁只改透明度，不动布局与文字坐标（2.0 §2.4）。 */
:where([data-dsh-codex-project-tab], [data-dsh-codex-project-dialog], [data-dsh-codex-project-menu-actions]) .dsh-cxp-tree-flash {
  animation: dsh-cxp-tree-flash .5s ease-out;
}
@keyframes dsh-cxp-tree-flash {from {
  opacity: .55;
} }
@media (prefers-reduced-motion: reduce) {:is(.dsh-cxp-refresh-spinning svg, .dsh-cxp-tree-flash) {
  animation: none;
} }
/* 宿主 Files 标题栏入口维持宿主尺寸；胶囊图标继承文件图标原色。 */
.dsh-cxp-files-entry {
  display: contents;
}
.dsh-cxp-files-tool {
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
.dsh-cxp-files-tool svg {
  width: 16px;
  height: 16px;
}
.dsh-cxp-files-tool:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-cxp-files-tool:focus-visible {
  outline: 2px solid var(--dsw-alias-focus-ring, #1c80ff);
  outline-offset: 3px;
}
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
			const { ctx, api, sessionId, cwd, openPreview, resolveWorkspaceId } = props;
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
			/** The in-page folder picker is replacing the tree body (添加目录). */
			const [picking, setPicking] = (0, react.useState)(false);
			/** A failed 添加目录, shown like a failed fetch. */
			const [pickError, setPickError] = (0, react.useState)(null);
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
			/**
			* Add the picked directory to this Session's workspace.
			*
			* The record's own id is used when there is one; on a first-time add there is
			* no record yet, so the id comes from the client workspace registry — the same
			* resolution the host performs for `/adddir`. The tree is then re-read rather
			* than patched locally, because the server canonicalizes the path it stores
			* (the picker may have walked through a symlink) and the row must show that.
			*/
			const addPickedDirectory = (0, react.useCallback)(async (picked) => {
				setPicking(false);
				setPickError(null);
				const workspaceId = project?.workspaceId ?? (cwd === void 0 ? void 0 : resolveWorkspaceId(cwd));
				if (workspaceId === void 0) {
					setPickError("找不到这个会话所属的工作区，无法添加目录");
					return;
				}
				try {
					await api.setDirs(workspaceId, [...project?.dirs ?? [], picked]);
					setReloadKey((key) => key + 1);
				} catch (reason) {
					setPickError(reason instanceof Error ? reason.message : String(reason));
				}
			}, [
				api,
				cwd,
				project,
				resolveWorkspaceId
			]);
			(0, react.useEffect)(() => () => {
				window.clearTimeout(refreshTimer.current);
			}, []);
			(0, react.useEffect)(() => {
				injectStyles();
			}, []);
			const [query, setQuery] = (0, react.useState)("");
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
				setSearching(true);
				window.clearTimeout(searchTimer.current);
				searchTimer.current = window.setTimeout(() => {
					api.searchProject(cwd, needle).then((results) => {
						setSearchResults(results);
						setSearching(false);
					}, (reason) => {
						setSearchResults([]);
						setSearching(false);
						setUploadStatus({
							text: reason instanceof Error ? reason.message : String(reason),
							failed: true
						});
					});
				}, 250);
				return () => {
					window.clearTimeout(searchTimer.current);
				};
			}, [
				api,
				cwd,
				needle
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
			const openWithSystem = (0, react.useCallback)((path) => {
				api.openPath(path).catch((reason) => {
					console.error("[dsh-workplace-pro] open path failed:", reason);
				});
			}, [api]);
			/** Copy `text`; on success flip the row's copied label for a moment. */
			const copyPath = (0, react.useCallback)((text, path) => {
				(0, _deepseek_ai_dsh_client_ui_primitives.writeClipboard)(text).then((ok) => {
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
					className: "dsh-cxp-row-copied",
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
			const toolbar = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-cxp-files-toolbar",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-cxp-files-search",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconSearchOutlineRegular, { size: 16 }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: "dsh-cxp-files-search-input",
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
								className: "dsh-cxp-files-search-spin",
								children: "搜索中…"
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-cxp-files-tools",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: `dsh-cxp-tab-icon-btn${refreshing ? " dsh-cxp-refresh-spinning" : ""}`,
							title: refreshing ? "正在刷新…" : "刷新",
							"aria-label": refreshing ? "正在刷新…" : "刷新",
							"aria-busy": refreshing,
							disabled: uploading,
							onClick: doRefresh,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRefreshOutlineRegular, { size: 16 })
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsh-cxp-tab-icon-btn",
							title: "添加附加目录",
							"aria-label": "添加附加目录",
							"data-dsh-codex-project-add-dir": true,
							disabled: uploading || picking || cwd === void 0 || cwd === "",
							onClick: () => {
								setPickError(null);
								setPicking(true);
							},
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconPlusOutlineRegular, { size: 16 })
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
			if (picking) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FolderPicker, {
				api,
				initialPath: project?.path ?? cwd ?? "",
				onPick: (picked) => {
					addPickedDirectory(picked);
				},
				onCancel: () => {
					setPicking(false);
				}
			});
			else if (error !== null) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-cxp-tab-note dsh-cxp-tab-error",
				children: error
			});
			else if (project === void 0) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsh-cxp-tab-note",
				children: "加载中…"
			});
			else if (needle !== "") {
				const results = searchResults;
				body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-cxp-files-search-results",
					children: results === null || searching ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-cxp-tab-note",
						children: "搜索中…"
					}) : results.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-cxp-tab-note",
						children: "无匹配文件"
					}) : results.map((result) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: "dsh-cxp-files-search-row",
						title: result.path,
						"aria-pressed": selectedPath === result.path,
						onClick: () => {
							openFile(result.path);
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dsh-cxp-leading",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.FileTypeIcon, {
								path: result.path,
								size: 16
							})
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "dsh-cxp-files-search-name",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-cxp-files-search-title",
								children: basename(result.path)
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dsh-cxp-files-search-path",
								children: relativePath(cwd ?? "", result.path)
							})]
						})]
					}, result.path))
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
					className: `dsh-cxp-tab-tree${refreshing ? " dsh-cxp-tree-flash" : ""}`,
					children: roots.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-cxp-tab-note",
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
							defaultOpen: false,
							refreshTick: reloadKey,
							onOpenFile: openFile,
							selectedPath,
							rowAction,
							openRowMenu
						}, root.path);
					})
				});
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-cxp-tab",
				"data-dsh-codex-project-tab": true,
				children: [
					toolbar,
					pickError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						role: "alert",
						className: "dsh-cxp-files-status dsh-cxp-files-status-fail",
						title: pickError,
						children: ["目录添加失败：", pickError]
					}),
					uploadStatus !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						role: uploadStatus.failed ? "alert" : "status",
						className: uploadStatus.failed ? "dsh-cxp-files-status dsh-cxp-files-status-fail" : "dsh-cxp-files-status",
						title: uploadStatus.text,
						children: uploadStatus.text
					}),
					body,
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
						open: rowMenu !== null,
						onClose: () => {
							setRowMenu(null);
						},
						items: [
							...rowMenu !== null && rowMenu.isFile ? [{
								id: "open-file",
								label: "用默认程序打开",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRightUpOutlineRegular, { size: 14 })
							}] : [],
							...rowMenu !== null && !rowMenu.isFile ? [{
								id: "open-dir",
								label: "用文件管理器打开",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconFolderOpenOutlineRegular, { size: 14 })
							}] : [],
							...rowMenu !== null && !rowMenu.isFile ? [{
								id: "upload-files-here",
								label: "上传文件到此处",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UploadArrowIcon, { size: 14 })
							}, {
								id: "upload-folder-here",
								label: "上传文件夹到此处",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconFolderOpenRegular, { size: 14 })
							}] : [],
							...rowMenu !== null && rowMenu.isFile ? [{
								id: "download",
								label: "下载",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconDownloadOutlineRegular, { size: 14 })
							}] : [],
							{
								id: "reference",
								label: "引用到对话",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AtGlyph, { size: 14 })
							},
							{
								id: "relative",
								label: "复制相对路径",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconCopyOutlineRegular, { size: 14 })
							},
							{
								id: "absolute",
								label: "复制绝对路径",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconCopyOutlineRegular, { size: 14 })
							}
						],
						onSelect: (id) => {
							const target = rowMenu;
							if (target === null) return;
							setRowMenu(null);
							if (id === "open-file" || id === "open-dir") {
								openWithSystem(target.path);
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
						align: "start",
						getAnchorRect: () => rowMenu === null ? null : new DOMRect(rowMenu.x, rowMenu.y, 0, 0),
						anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {})
					})
				]
			});
		}
		/** A stale (missing) root row: flagged, never expandable. */
		function MissingRow(props) {
			const { path } = props;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-cxp-tree-row dsh-cxp-tree-missing",
				"data-is-missing": true,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "dsh-cxp-tree-icon",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconWarningOutlineRegular, {})
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "dsh-cxp-tree-name",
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
			const { api, sessionId, cwd, path, name, depth, defaultOpen, refreshTick, selectedPath, onOpenFile, rowAction, openRowMenu } = props;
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
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				role: "button",
				tabIndex: 0,
				className: "dsh-cxp-tree-row dsh-cxp-tree-dir",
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
						className: "dsh-cxp-tree-icon",
						children: expanded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconFolderOpenRegular, {}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconFolderCloseRegular, {})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dsh-cxp-tree-name",
						children: name
					}),
					rowAction(path)
				]
			}), expanded && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
				loading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-cxp-tree-note",
					style: { paddingLeft: Math.min(depth + 1, 6) * 16 },
					children: "加载中…"
				}),
				loadError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dsh-cxp-tree-note dsh-cxp-tab-error",
					style: { paddingLeft: Math.min(depth + 1, 6) * 16 },
					children: loadError
				}),
				listing !== null && listing.entries.map((entry) => entry.isDir ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DirNode, {
					api,
					sessionId,
					cwd,
					path: entry.path,
					name: entry.name,
					depth: depth + 1,
					defaultOpen: false,
					refreshTick,
					selectedPath,
					onOpenFile,
					rowAction,
					openRowMenu
				}, entry.path) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileRow, {
					entry,
					depth: depth + 1,
					selectedPath,
					onOpenFile,
					rowAction,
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
			const { entry, depth, selectedPath, onOpenFile, rowAction, openRowMenu } = props;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				role: "button",
				tabIndex: 0,
				className: "dsh-cxp-tree-row dsh-cxp-tree-file",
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
						className: "dsh-cxp-tree-icon",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.FileTypeIcon, {
							kind: (0, _deepseek_ai_dsh_client_ui_primitives.classifyFileType)(entry.name),
							size: 16
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dsh-cxp-tree-name",
						children: entry.name
					}),
					entry.isSymlink && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconLinkOutlineRegular, {
						size: 16,
						className: "dsh-cxp-tree-symlink"
					}),
					rowAction(entry.path)
				]
			});
		}
		//#endregion
		//#region src/client/index.tsx
		/**
		* dsh-workplace-pro client half: injects the 管理工作区 entry into the native
		* workspace 「…」 menu (DOM-level, self-healing), mounts the manage dialog it
		* opens, and contributes the 项目文件夹 file tree to the product's own right
		* sidebar.
		*
		* The right sidebar is the product's: this plugin registers ONE **tab type**
		* (`ctx.sidebarRightTabs`) plus the body that type dispatches to (a keyed
		* `sidebar.right.pane.tab` slot), and navigates through the controller
		* (`ctx.sidebarRight`). Nothing about the column — its chips, panes, docking,
		* persistence or lifetime — belongs to this plugin, which is exactly what the
		* earlier better-sidebar integration had to fake.
		*
		* **Files are not previewed here.** A row opens the file at the product's own
		* `dsh-resource://file/session/<sessionId>/<path>` address, so the product's
		* preview tab owns the reading and dispatches to whichever renderer registered
		* for the extension (dsh-office-preview for .docx, dsh-markdown-editor for .md,
		* the shipped image/PDF/HTML/code viewers for the rest). This plugin's only
		* stake in a file is where it lives and whether it may be written.
		*
		* The type contributes ONE guide capsule, so 项目文件夹 is reachable directly from
		* the column's start page instead of only from inside the native Files tab. This
		* does not move the landing page: the product opens a sole guide entry directly
		* and falls back to the guide chooser for zero or several, and this machine's
		* composition already carries five entries from other plugins. The `⋯` control
		* injected into the Files header stays as the in-context entry point.
		*
		* Failure policy: mounting problems are logged, never thrown — an external
		* plugin must not take the GUI down. Slot bodies are wrapped in an error
		* boundary (`guarded`) because the slot runtime swallows render exceptions.
		* @module dsh-workplace-pro/client
		*/
		/** 胶囊沿用宿主文件夹图标和颜色，避免另设装饰色。 */
		function ProjectFolderGlyph({ size, className }) {
			return (0, react.createElement)(_deepseek_ai_dsh_client_ui_primitives.FileTypeIcon, {
				kind: "folder",
				size,
				className
			});
		}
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
		* `sidebarRight` are the product's composition and right-sidebar services: the
		* project tree is delivered through them, so a composition without them has
		* nowhere to put the tree. Each mount is individually guarded anyway — the
		* plugin degrades (and logs) rather than taking the client down.
		*/
		const inject = [
			"workspaces",
			"inputTriggers",
			"slots",
			"sidebarRightTabs",
			"sidebarRight"
		];
		/** Apply claim: a duplicated client injection must not mount a second entry. */
		let claimed = false;
		/** The project tree's tab type id — also the key its body registers under. */
		const PROJECT_TYPE_ID = "dsh-workplace-pro/project";
		/**
		* Client plugin body.
		* @param ctx - the client cordis context (workspaces, slots, right sidebar).
		*/
		function apply(ctx) {
			if (claimed) return;
			claimed = true;
			ctx.effect(() => () => {
				claimed = false;
			}, "dsh-workplace-pro: apply claim");
			const api = createSpacesApi();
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
			mount("workspace … menu entry", () => mountWorkspaceMenuManageEntry({
				workspaces: ctx.workspaces,
				api
			}));
			const tabs = ctx.sidebarRightTabs;
			const sidebar = ctx.sidebarRight;
			const slots = ctx.slots;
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
					icon: ProjectFolderGlyph
				}]
			}));
			mount("项目文件夹 tab body", () => slots.register({
				name: "sidebar.right.pane.tab",
				key: PROJECT_TYPE_ID
			}, (props) => {
				const { useSessions, sessionId } = props;
				const cwd = useSessions((sessions) => sessions.byId[sessionId]?.cwd);
				return guarded("项目文件夹", (0, react.createElement)(ProjectTab, {
					ctx: runtimeContextFor(ctx),
					api,
					sessionId,
					cwd,
					resolveWorkspaceId: (at) => ctx.workspaces.list.getSnapshot().items.find((item) => samePath(item.path, at))?.workspaceId,
					openPreview: (path) => {
						sidebar.openResource(productFileAddress(sessionId, path));
					}
				}));
			}));
			mount("Files header entry", () => mountFilesHeaderEntry({ openProjectTab: () => {
				sidebar.openTab(PROJECT_KIND_PROJECT);
			} }));
			ctx.effect(() => () => {
				for (const dispose of disposers.splice(0)) dispose();
			}, "dsh-workplace-pro: ui mounts");
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map