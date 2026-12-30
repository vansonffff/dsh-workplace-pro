import { it, expect } from 'vitest'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { closeDirsDb, projectIdentity, saveWorkspaceProjectMode, registerProjectFolder, reattachProject } from '../src/dirs-config.ts'
import { caseProjects } from '../src/project-case-links.ts'

it('跨目录关联、并发替换、撤销、错区与重挂保护', async () => {
  const path = mkdtempSync(join(tmpdir(),'case-link-'))
  const old = process.env.DSH_WORKPLACE_PRO_CONFIG
  process.env.DSH_WORKPLACE_PRO_CONFIG = join(path,'dirs.db')
  try {
    const service = caseProjects({list:()=>[{id:'w',path,sessionIds:['s']}]})
    saveWorkspaceProjectMode('w','single')
    const scope = {workspaceId:'w',projectId:projectIdentity('w','.'),sessionId:'s'}
    const target = {matterId:'m',path:'/independent/m',source:'registry'}
    const bind = () => service.run(scope,p=>p.replace(null,target))
    const results = await Promise.allSettled([bind(),bind()])
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1)
    const current = await service.run(scope,p=>p.binding)
    expect(current?.matterId).toBe('m')
    await expect(service.run({...scope,workspaceId:'other'},p=>p.binding)).rejects.toThrow()
    expect(await service.run({...scope,sessionId:'other'},p=>p.sessionId)).toBeUndefined()
    await service.run(scope,p=>p.replace(current!.id,null))
    await expect(service.run(scope,p=>p.replace(current!.id,target))).rejects.toThrow()
    saveWorkspaceProjectMode('w','multiple')
    await expect(bind()).rejects.toThrow()
    for(const name of ['a','b']) {mkdirSync(join(path,name)); registerProjectFolder('w',name)}
    const id=projectIdentity('w','a')
    await service.run({...scope,projectId:id},p=>p.replace(null,target))
    expect(reattachProject('w',projectIdentity('w','b'),'b','a')).toBe(false)
  } finally {
    closeDirsDb()
    if(old===undefined) delete process.env.DSH_WORKPLACE_PRO_CONFIG
    else process.env.DSH_WORKPLACE_PRO_CONFIG=old
  }
})
