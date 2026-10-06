import { describe, expect, it } from 'vitest'
import * as plugin from '../src/index.ts'

describe('dsh-workplace-pro plugin export shape', () => {
  it('exports the loader plugin shape', () => {
    expect(plugin.name).toBe('dsh-workplace-pro')
    expect(plugin.inject).toContain('webServer')
    expect(typeof plugin.apply).toBe('function')
  })

  it('does not statically inject the tool runtime', () => {
    // Regression guard for the measured `add_dir`-missing-from-the-tool-table
    // defect (logs/dsh-workplace-pro.md 2026-09-15): the tool runtime is
    // acquired with `ctx.inject(['tools'], …)` in the plugin body, because a
    // static entry makes the whole row wait on / be refused by a service whose
    // plane may not offer it. Adding 'tools' back here must fail this test.
    expect(plugin.inject).not.toContain('tools')
  })
})
