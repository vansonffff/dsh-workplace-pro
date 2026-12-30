import test from 'node:test'
import assert from 'node:assert/strict'
import { WorkspaceResolver } from '../src/profile/workspace-resolution.js'
test('same cwd never supplies identity or a fallback policy', () => {
  let id = 'a'
  const resolver = new WorkspaceResolver({ getRegistry: () => ({
    resolveBySession: sid => sid === 's' ? { id } : undefined,
  }) })
  const agent = { session: { id:'s', header:{cwd:'/shared'} } }
  assert.equal(resolver.workspaceIdForAgent(agent),'a')
  id = 'b'
  assert.equal(resolver.workspaceIdForAgent(agent),'b')
  agent.session.id = 'orphan'
  assert.equal(resolver.workspaceIdForAgent(agent),undefined)
})
