import { it, expect } from 'vitest'
import { EnvironmentDirs, type NativeRegistry, projectRegistry } from '../src/dirs-store.ts'
import { closeDirsDb, saveWorkspaceProjectMode } from '../src/dirs-config.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
it('does not merge additional roots or reinterpret project folders after a reorder', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'wp-env-'))
  const prev = process.env.DSH_WORKPLACE_PRO_CONFIG
  process.env.DSH_WORKPLACE_PRO_CONFIG = join(tmp,'dirs.db')
  try {
    const paths = new Map([['a','/shared'],['b','/shared']])
    const native: NativeRegistry = {
      list: () => Array.from(paths.keys(), id => ({ id, defaultEnvironmentId:id, sessionIds:[id] })),
      environments: {
        mainDirectory: id => paths.get(id)!,
        require: id => ({resources:[{kind:'dir', path:paths.get(id)!},{kind:'dir',path:'/private/'+id}]}),
      },
    }
    const dirs = new EnvironmentDirs(native)
    expect(Object.values(await dirs.load()).flatMap(row => row.dirs)).toEqual([])
    saveWorkspaceProjectMode('a','multiple')
    expect(projectRegistry(native).list()).toHaveLength(2)
    paths.set('a','/other')
    expect(projectRegistry(native).list().map(row => row.id)).toEqual(['b'])
    paths.set('a','/shared')
    expect(projectRegistry(native).list()).toHaveLength(2)
  } finally {
    closeDirsDb()
    if (prev === undefined) delete process.env.DSH_WORKPLACE_PRO_CONFIG
    else process.env.DSH_WORKPLACE_PRO_CONFIG = prev
    rmSync(tmp,{recursive:true,force:true})
  }
})

it('原生主目录从旧别名切到实际目录时保留项目，切到同名不同目录仍拒绝', async () => {
  const { mkdirSync, symlinkSync, realpathSync } = await import('node:fs')
  const { projectIdentity, registeredProjects } = await import('../src/dirs-config.ts')
  const root = realpathSync(mkdtempSync(join(tmpdir(),'wp-alias-')))
  const prev = process.env.DSH_WORKPLACE_PRO_CONFIG
  process.env.DSH_WORKPLACE_PRO_CONFIG = join(root,'dirs.db')
  try {
    const target = join(root,'new','team')
    const other = join(root,'other','team')
    for (const path of [target,other]) mkdirSync(join(path,'project'),{recursive:true})
    symlinkSync(join(root,'new'),join(root,'old'),'dir')
    let path = join(root,'old','team')
    const native: NativeRegistry = {
      list:()=>[{id:'a',defaultEnvironmentId:'env',sessionIds:['s']}],
      environments:{mainDirectory:()=>path,require:()=>({resources:[{kind:'dir',path}]})},
    }
    saveWorkspaceProjectMode('a','multiple')
    const id=projectIdentity('a','project')
    const registry=projectRegistry(native)
    expect(registry.list()).toHaveLength(1)
    path=target
    expect(registry.list()[0]?.path).toBe(target)
    expect(registeredProjects('a')).toEqual([{id,folder:'project'}])
    rmSync(join(root,'old'))
    closeDirsDb()
    expect(projectRegistry(native).list()[0]?.path).toBe(target)
    path=other
    expect(registry.list()).toHaveLength(0)
  } finally {
    closeDirsDb()
    if(prev===undefined) delete process.env.DSH_WORKPLACE_PRO_CONFIG
    else process.env.DSH_WORKPLACE_PRO_CONFIG=prev
    rmSync(root,{recursive:true,force:true})
  }
})
