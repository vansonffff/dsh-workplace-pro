import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { ProjectDidaSync } from '../src/project-dida-sync.ts'

const agent = { session: { id: 'lead' } } as unknown as Agent

/** 只提供 Magpie 网关工具的最小宿主：没有直连的滴答工具。 */
const sync = (text: string) => new ProjectDidaSync({
  get: (name: string) => name !== 'tools' ? undefined : {
    executable: (tool: string) => tool === 'mcp__magpie__call_tool' ? {} : undefined,
    async execute() {
      return { results: [{ result: { isError: false, content: [{ type: 'text', text }] } }] }
    },
  },
} as unknown as Context)

describe('project Dida sync', () => {
  it('reads a gateway list body that concatenates one JSON value per record', async () => {
    const body = '{\n  "id": "a",\n  "name": "甲",\n  "permission": null\n}\n{\n  "id": "b",\n  "name": "乙",\n  "permission": "read"\n}'
    await expect(sync(body).targets(agent)).resolves.toEqual([{ id: 'a', label: '甲' }])
  })

  it('accepts a single record when the user has only one list', async () => {
    await expect(sync('{"id": "only", "name": "唯一"}').targets(agent)).resolves.toEqual([{ id: 'only', label: '唯一' }])
  })

  it('refuses a body it cannot parse instead of reporting an empty list', async () => {
    await expect(sync('Error: boom').targets(agent)).rejects.toMatchObject({ code: 'conflict' })
  })

  it('auto-discovers direct Dida MCP under arbitrary server names (non-Magpie)', async () => {
    const called: Array<{ name: string; args: string }> = []
    const directTools = [
      'mcp__dida365__list_projects',
      'mcp__dida365__create_task',
      'mcp__dida365__update_task',
      'mcp__dida365__get_project_with_undone_tasks',
    ]
    const ctx = {
      get: (name: string) => name !== 'tools' ? undefined : {
        schemas: () => directTools.map(tool => ({ name: tool })),
        get: (tool: string) => directTools.includes(tool) ? {} : undefined,
        executable: (tool: string) => directTools.includes(tool) ? {} : undefined,
        async execute(input: { calls: Array<{ name: string; arguments: string }> }) {
          called.push({ name: input.calls[0]!.name, args: input.calls[0]!.arguments })
          return { results: [{ result: { isError: false, content: [{ type: 'text', text: '[{"id":"p1","name":"直连清单"}]' }] } }] }
        },
      },
    } as unknown as Context
    const instance = new ProjectDidaSync(ctx, () => false)
    expect(instance.inspectGlobal()).toMatchObject({
      status: 'direct', route: 'direct', server: 'dida365', gatewayEnabled: false, directToolsPresent: 4,
    })
    await expect(instance.targets(agent)).resolves.toEqual([{ id: 'p1', label: '直连清单' }])
    expect(called).toEqual([{ name: 'mcp__dida365__list_projects', args: '{}' }])
  })

  it('skips Magpie gateway when magpieGatewayEnabled returns false', async () => {
    const ctx = {
      get: (name: string) => name !== 'tools' ? undefined : {
        schemas: () => [{ name: 'mcp__magpie__call_tool' }],
        get: (tool: string) => tool === 'mcp__magpie__call_tool' ? {} : undefined,
        executable: (tool: string) => tool === 'mcp__magpie__call_tool' ? {} : undefined,
        async execute() { throw new Error('should not call gateway when disabled') },
      },
    } as unknown as Context
    const instance = new ProjectDidaSync(ctx, () => false)
    expect(instance.inspectGlobal()).toMatchObject({
      status: 'missing-mcp', route: undefined, gatewayEnabled: false, hasGatewayCallTool: true,
    })
    expect(instance.available(agent)).toBe(false)
    await expect(instance.targets(agent)).rejects.toMatchObject({ code: 'invalid' })
  })
})
