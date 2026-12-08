/**
 * The default-data-file rename: `~/.dsh-codex-project/dirs.db` →
 * `~/.dsh-workplace-pro/dirs.db`.
 *
 * What this pins, because each failure is silent in production:
 * - the new default is the one the store uses, and the old name survives only
 *   as the read-only migration source;
 * - `migrateLegacyDirsDb` copies a legacy database (plus its `-wal` / `-shm`
 *   sidecars) into a not-yet-existing target and NEVER deletes the old file —
 *   an older DSH install sharing the home directory keeps working;
 * - it never overwrites an existing target: the new file always wins, so a
 *   second plugin run cannot resurrect a stale copy;
 * - an explicit `DSH_WORKPLACE_PRO_CONFIG` / `DSH_CODEX_PROJECT_CONFIG`
 *   override suppresses the copy entirely (the caller named a file);
 * - the two environment names stay interchangeable, the new one first.
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  closeDirsDb,
  DEFAULT_DIRS_CONFIG_PATH,
  dirsConfigPath,
  LEGACY_DIRS_CONFIG_PATH,
  loadWorkspaceDirs,
  migrateLegacyDirsDb,
  writeWorkspaceDirs,
} from '../src/dirs-config.ts'

const previousWorkplaceConfig = process.env.DSH_WORKPLACE_PRO_CONFIG
const previousCodexConfig = process.env.DSH_CODEX_PROJECT_CONFIG

let base: string

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'dsh-dirs-migration-'))
})

afterEach(() => {
  closeDirsDb()
  if (previousWorkplaceConfig === undefined) delete process.env.DSH_WORKPLACE_PRO_CONFIG
  else process.env.DSH_WORKPLACE_PRO_CONFIG = previousWorkplaceConfig
  if (previousCodexConfig === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
  else process.env.DSH_CODEX_PROJECT_CONFIG = previousCodexConfig
  rmSync(base, { recursive: true, force: true })
})

/** Seed a REAL SQLite database at `dbPath`, then close the handle. */
function seedDatabase(dbPath: string, workspaces: Record<string, { path: string; dirs: string[] }>): void {
  closeDirsDb()
  process.env.DSH_WORKPLACE_PRO_CONFIG = dbPath
  writeWorkspaceDirs(workspaces)
  closeDirsDb()
  delete process.env.DSH_WORKPLACE_PRO_CONFIG
}

/** Point the store at `dbPath` for the duration of one read. */
function readDatabase(dbPath: string): Record<string, { path: string; dirs: string[] }> {
  closeDirsDb()
  process.env.DSH_WORKPLACE_PRO_CONFIG = dbPath
  const records = loadWorkspaceDirs()
  closeDirsDb()
  delete process.env.DSH_WORKPLACE_PRO_CONFIG
  return records
}

describe('the default data file rename', () => {
  it('defaults to ~/.dsh-workplace-pro/dirs.db and keeps the old name as the legacy source', () => {
    expect(DEFAULT_DIRS_CONFIG_PATH).toBe(join(homedir(), '.dsh-workplace-pro', 'dirs.db'))
    expect(LEGACY_DIRS_CONFIG_PATH).toBe(join(homedir(), '.dsh-codex-project', 'dirs.db'))
  })

  it('reads the new environment name first and still honours the old one', () => {
    delete process.env.DSH_WORKPLACE_PRO_CONFIG
    delete process.env.DSH_CODEX_PROJECT_CONFIG
    expect(dirsConfigPath()).toBe(DEFAULT_DIRS_CONFIG_PATH)
    process.env.DSH_CODEX_PROJECT_CONFIG = '/tmp/legacy-name.db'
    expect(dirsConfigPath()).toBe('/tmp/legacy-name.db')
    process.env.DSH_WORKPLACE_PRO_CONFIG = '/tmp/new-name.db'
    expect(dirsConfigPath()).toBe('/tmp/new-name.db')
  })
})

describe('migrateLegacyDirsDb', () => {
  it('copies a legacy database into a missing target and keeps the old file', () => {
    const legacy = join(base, 'old', 'dirs.db')
    const target = join(base, 'new', 'dirs.db')
    seedDatabase(legacy, { w1: { path: base, dirs: [base] } })

    expect(migrateLegacyDirsDb(target, legacy)).toBe(true)
    expect(existsSync(target)).toBe(true)
    expect(existsSync(legacy)).toBe(true)
    // The copy is byte-identical: the legacy file is read, never rewritten.
    expect(readFileSync(target).equals(readFileSync(legacy))).toBe(true)
    expect(readDatabase(target)).toEqual({ w1: { path: base, dirs: [base] } })
    // The legacy file is still a usable database of its own.
    expect(readDatabase(legacy)).toEqual({ w1: { path: base, dirs: [base] } })
  })

  it('creates the target parent directory owner-only (0o700)', () => {
    if (process.platform === 'win32') return
    const legacy = join(base, 'old', 'dirs.db')
    const target = join(base, 'nested', 'deeper', 'dirs.db')
    seedDatabase(legacy, {})
    expect(migrateLegacyDirsDb(target, legacy)).toBe(true)
    expect(statSync(dirname(target)).mode & 0o777).toBe(0o700)
  })

  it('carries the -wal and -shm sidecars along', () => {
    const legacy = join(base, 'old', 'dirs.db')
    const target = join(base, 'new', 'dirs.db')
    mkdirSync(dirname(legacy), { recursive: true })
    writeFileSync(legacy, 'main')
    writeFileSync(`${legacy}-wal`, 'wal')
    writeFileSync(`${legacy}-shm`, 'shm')

    expect(migrateLegacyDirsDb(target, legacy)).toBe(true)
    expect(readFileSync(target, 'utf8')).toBe('main')
    expect(readFileSync(`${target}-wal`, 'utf8')).toBe('wal')
    expect(readFileSync(`${target}-shm`, 'utf8')).toBe('shm')
    expect(existsSync(`${legacy}-wal`)).toBe(true)
    expect(existsSync(`${legacy}-shm`)).toBe(true)
  })

  it('skips the sidecars the legacy file does not have', () => {
    const legacy = join(base, 'old', 'dirs.db')
    const target = join(base, 'new', 'dirs.db')
    mkdirSync(dirname(legacy), { recursive: true })
    writeFileSync(legacy, 'main')

    expect(migrateLegacyDirsDb(target, legacy)).toBe(true)
    expect(existsSync(`${target}-wal`)).toBe(false)
    expect(existsSync(`${target}-shm`)).toBe(false)
  })

  it('never overwrites an existing target', () => {
    const legacy = join(base, 'old', 'dirs.db')
    const target = join(base, 'new', 'dirs.db')
    seedDatabase(legacy, { legacy: { path: base, dirs: [] } })
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, 'current')

    expect(migrateLegacyDirsDb(target, legacy)).toBe(false)
    expect(readFileSync(target, 'utf8')).toBe('current')
    expect(existsSync(legacy)).toBe(true)
  })

  it('is a no-op when there is no legacy file, and idempotent afterwards', () => {
    const legacy = join(base, 'old', 'dirs.db')
    const target = join(base, 'new', 'dirs.db')
    expect(migrateLegacyDirsDb(target, legacy)).toBe(false)
    expect(existsSync(target)).toBe(false)

    mkdirSync(dirname(legacy), { recursive: true })
    writeFileSync(legacy, 'main')
    expect(migrateLegacyDirsDb(target, legacy)).toBe(true)
    expect(migrateLegacyDirsDb(target, legacy)).toBe(false)
  })

  it('does nothing when an environment override names the data file', () => {
    const legacy = join(base, 'old', 'dirs.db')
    const target = join(base, 'new', 'dirs.db')
    mkdirSync(dirname(legacy), { recursive: true })
    writeFileSync(legacy, 'main')

    process.env.DSH_CODEX_PROJECT_CONFIG = join(base, 'override.db')
    expect(migrateLegacyDirsDb(target, legacy)).toBe(false)
    expect(existsSync(target)).toBe(false)

    delete process.env.DSH_CODEX_PROJECT_CONFIG
    process.env.DSH_WORKPLACE_PRO_CONFIG = join(base, 'override.db')
    expect(migrateLegacyDirsDb(target, legacy)).toBe(false)
    expect(existsSync(target)).toBe(false)
  })

  it('refuses to copy a file onto itself', () => {
    const legacy = join(base, 'dirs.db')
    mkdirSync(base, { recursive: true })
    writeFileSync(legacy, 'main')
    expect(migrateLegacyDirsDb(legacy, legacy)).toBe(false)
  })
})
