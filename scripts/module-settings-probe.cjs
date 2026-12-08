/** 使用桌面 Electron 的真实 Settings/Loader 验证模块启停；配置编辑存于内存，不读取用户 profile 或凭据。 */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
if (!process.resourcesPath) throw new Error('请使用桌面应用自己的 Electron 执行');
const base=path.join(process.resourcesPath,'app.asar/dsh/node_modules/@deepseek-ai/');
const {Context}=require(base+'cordis');const {ToolRuntime}=require(base+'dsh-tools');const {SystemPrompt}=require(base+'dsh-system-prompt');const {SettingsForms}=require(base+'dsh-settings');const {Entry}=require(base+'cordis-plugin-loader');
const temporary=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'workplace-settings-probe-'));
process.env.DSH_CODEX_PROJECT_CONFIG=path.join(temporary,'dirs.db');
const plugin=require(path.resolve(__dirname,'../lib/index.js'));
(async()=>{
 const root=new Context();const routes=new Set();new SystemPrompt(root,{});const tools=new ToolRuntime(root);root.provide('webServer',{register(row){routes.add(row.path);return()=>routes.delete(row.path)}});root.provide('sessions',{list:()=>[]});root.provide('workspaceRegistry',{list:()=>[]});root.provide('approval',{request:async()=>({outcome:'allowed-once'})});root.provide('connection',{requestRejection:()=>undefined});
 let entry;let raw={features:{profile:true,multiProject:true},document:{schemaVersion:1,initializedAt:'2026-10-07T00:00:00.000Z',workspaces:{}}};
 const editor={entries:()=>[entry],configuration:()=>[{entry,inherited:{features:{profile:true,multiProject:true}},override:raw}],async edit(row,change){raw=change(raw,{features:{profile:true,multiProject:true}});row.options.config=raw;assert.equal(Entry.prototype._commitVolatile.call(row),true)}};
 root.provide('configEditor',editor);root.provide('profileContext',{home:'/tmp/workplace-settings-no-user-profile'});root.provide('loader',{await:async()=>{}});
 const fiber=root.plugin(plugin,raw);entry={id:'workplace-pro',options:{id:'workplace-pro',config:raw},fiber,ctx:root};
 root.plugin(SettingsForms);await new Promise(resolve=>setTimeout(resolve,80));
 const form=()=>root.settings.describe().find(row=>row.ns==='workplace-pro');
 assert.ok(form());assert.equal(form().autoGenerate,true);const schema=form().schema;const fields=schema.refs[schema.uid].dict;assert.equal(schema.refs[fields.document].meta.hidden,true);
 assert.ok(routes.has('/workplace-pro/api/project/ping'));
 const savedDocument=JSON.stringify(raw.document);
 await root.settings.mutate('workplace-pro',[{op:'set',path:['features','multiProject'],value:false}],form().revision);
 assert.equal(form().value.features.multiProject,false);await new Promise(resolve=>setTimeout(resolve,30)); assert.equal(routes.has('/workplace-pro/api/project/ping'),false);
 await root.settings.mutate('workplace-pro',[{op:'set',path:['features','profile'],value:false}],form().revision);
 await new Promise(resolve=>setTimeout(resolve,30));
 assert.deepEqual(form().value.features,{profile:false,multiProject:false});assert.equal((tools.get('workspace_subagent') !== undefined),false);assert.equal((tools.get('add_dir') !== undefined),false);

 await root.settings.mutate('workplace-pro',[{op:'set',path:['features','multiProject'],value:true},{op:'set',path:['features','profile'],value:true}],form().revision);
 await new Promise(resolve=>setTimeout(resolve,30)); assert.ok(routes.has('/workplace-pro/api/project/ping'));assert.ok((tools.get('workspace_subagent') !== undefined));assert.ok((tools.get('add_dir') !== undefined));assert.equal(JSON.stringify(raw.document),savedDocument);
 console.log(JSON.stringify({runtime:require(path.join(process.resourcesPath,'app.asar/package.json')).version,nativeForm:true,documentHidden:true,disableRoutes:true,reenableRoutes:true,toolsWithdrawnAndRestored:true,documentPreserved:true}));
 await root.fiber.dispose();fs.rmSync(temporary,{recursive:true,force:true});
})().catch(e=>{console.error(e);process.exitCode=1});
