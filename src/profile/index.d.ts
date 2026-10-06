/**
 * Type shim for the profile half's JS entry (`src/profile/index.js`).
 *
 * The profile host ships as plain ESM JS (it predates this package's TS
 * toolchain and brings a 230-case node:test suite that imports the modules
 * directly). `allowJs` stays off, so this declaration is what tsc sees when
 * the merged entry imports the mount function. Keep it in sync with the JS
 * file's actual exports — the shape is asserted in tests/plugin-shape.spec.ts.
 */

/** Options accepted by the profile host mount. */
export interface MountProfileHostOptions {
  /** Absolute package root used to locate the Profile texts (`profiles/`, `perspectives/`). */
  packageRoot?: string
}

/** The feature gate returned by the profile host mount. */
export interface ProfileHostGate {
  /** Mount or withdraw the Agent-facing seams (idempotent). */
  setActive(active: boolean): void
  /** Whether the Agent-facing seams are currently mounted. */
  isActive(): boolean
}

/** Mount the Workspace Composition host half (settings store and remote always-on). */
export function mountProfileHost(ctx: any, config?: Record<string, any>, options?: MountProfileHostOptions): ProfileHostGate
