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
})
