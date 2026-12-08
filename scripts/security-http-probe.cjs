/**
 * 用桌面应用自己的 Electron 执行：
 * ELECTRON_RUN_AS_NODE=1 <桌面应用可执行文件> scripts/security-http-probe.cjs
 * 只使用本进程新生成的内存认证夹具，不读取用户凭据，也不重启桌面实例。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createServer, request} = require('node:http');
if (!process.resourcesPath) throw new Error('请使用桌面应用自己的 Electron 执行本探针');
const base = path.join(process.resourcesPath, 'app.asar/dsh/node_modules/@deepseek-ai/');
const {Context} = require(path.join(base, 'cordis'));
const core = require(path.join(base, 'dsh-client-connection'));
const plugin = require(path.resolve(__dirname, '../lib/index.js'));
(async () => {
  const directory = fs.realpathSync(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'workplace-runtime-probe-')));
  process.env.DSH_CODEX_PROJECT_CONFIG = path.join(directory, 'dirs.db');
  const root = new Context();
  let fixtureRecord;
  root.provide('credentials', {modifyRecord: async (_key, mutate) => {
    const next = await mutate(fixtureRecord); if (next !== undefined) fixtureRecord = next; return fixtureRecord;
  }});
  await core.apply(root, core.Config({}));
  const connection = root.connection;
  const routes = new Map();
  const effects = [];
  const ctx = {logger: {info(){},warn(){},error(){}}, connection,
    workspaceRegistry: {list: () => [{id:'fixture',path:directory}]}, sessions:{list:()=>[]},
    get:()=>undefined,provide(){},on:()=>()=>{},
    effect(fn){const release=fn();if(typeof release==='function') effects.push(release);return release;},
    inject(deps,fn){if(deps.length===0||deps.every(name=>name==='connection'))fn(ctx);return {dispose(){}};},
    webServer:{register(route){routes.set(route.path,route);return ()=>routes.delete(route.path);}},
  };
  plugin.apply(ctx,{features:{profile:false,multiProject:true}});
  fs.writeFileSync(path.join(directory,'fixture.txt'),'runtime fixture');
  const server = createServer((req,res)=>{
    const url = new URL(req.url,'http://localhost');
    if(url.pathname==='/'){connection.authorizeIndex(req,res);return;}
    const route=routes.get(url.pathname);
    if(!route){res.writeHead(404);res.end();return;}
    route.handler(req,res).catch(()=>{res.writeHead(500);res.end();});
  });
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const port=server.address().port, authority='127.0.0.1:'+port;
    const call=(url,headers={},method='GET',body)=>new Promise((resolve,reject)=>{
      const req=request({host:'127.0.0.1',port,path:url,method,headers:{host:authority,...headers}},res=>{
        let body='';res.on('data',chunk=>body+=chunk);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
      });req.on('error',reject);req.end(body===undefined?undefined:JSON.stringify(body));
    });
    const api='/workplace-pro/api/project/read?'+new URLSearchParams({cwd:directory,path:path.join(directory,'fixture.txt')});
    const anonymous=await call(api);
    const loginUrl=new URL(connection.authenticatedUrl('http://'+authority+'/'));
    const login=await call(loginUrl.pathname+loginUrl.search);
    const cookie=login.headers['set-cookie'][0].split(';')[0];
    const normal=await call(api,{cookie});
    const foreign=await call(api,{cookie,origin:'https://outside.example'});
    const tampered=await call(api,{cookie:cookie.slice(0,-1)+(cookie.endsWith('a')?'b':'a')});
    assert.equal(anonymous.status,401);assert.equal(normal.status,200);assert.equal(foreign.status,403);assert.equal(tampered.status,401);
    assert.equal(JSON.parse(normal.body).content,'runtime fixture');
    const invalidHost=await call(api,{cookie,host:'127.0.0.1.evil.example'});
    const crossSite=await call(api,{cookie,'sec-fetch-site':'cross-site'});
    const openHeaders={cookie,'content-type':'application/json'};
    const openUrl='/workplace-pro/api/project/open-directory';
    const outside=fs.realpathSync(require('node:os').tmpdir());
    fs.symlinkSync(outside,path.join(directory,'escape'),'dir');
    const outsideOpen=await call(openUrl,openHeaders,'POST',{cwd:directory,path:outside});
    const symlinkOpen=await call(openUrl,openHeaders,'POST',{cwd:directory,path:path.join(directory,'escape')});
    const forgedCwd=await call(openUrl,openHeaders,'POST',{cwd:outside,path:outside});
    const missingCwd=await call(openUrl,openHeaders,'POST',{path:directory});
    const allowedMissing=await call(openUrl,openHeaders,'POST',{cwd:directory,path:path.join(directory,'missing.txt')});
    assert.equal(invalidHost.status,403);assert.equal(crossSite.status,403);
    assert.equal(outsideOpen.status,403);assert.equal(symlinkOpen.status,403);assert.equal(forgedCwd.status,403);
    assert.equal(missingCwd.status,400);assert.equal(allowedMissing.status,404);
    console.log(JSON.stringify({runtime:require(path.join(process.resourcesPath, 'app.asar/package.json')).version,artifact:'lib/index.js',anonymous:anonymous.status,authenticated:normal.status,foreignOrigin:foreign.status,tamperedCookie:tampered.status,invalidHost:invalidHost.status,crossSite:crossSite.status,outsideOpen:outsideOpen.status,symlinkOpen:symlinkOpen.status,forgedCwd:forgedCwd.status,missingCwd:missingCwd.status,allowedMissing:allowedMissing.status,routes:routes.size}));
  } finally {await new Promise(resolve=>server.close(resolve));fs.rmSync(directory,{recursive:true,force:true});}
})().catch(error=>{console.error(error.message);process.exitCode=1});
