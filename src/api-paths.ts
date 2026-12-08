/**
 * The plugin's two HTTP prefixes. `DIRS_API_BASE` carries the multiProject
 * half (feature-gated: withdrawing the half withdraws these exact routes) and
 * moved to `/workplace-pro/api/project` with the rename; `PLUGIN_API_BASE`
 * carries the resident environment routes, which stay mounted regardless of
 * the feature flags so the settings page can diagnose a broken half.
 */
export const DIRS_API_BASE = '/workplace-pro/api/project'
export const PLUGIN_API_BASE = '/workplace-pro/api'
export const ENVIRONMENT_PATH = `${PLUGIN_API_BASE}/environment`
export const ENVIRONMENT_TEST_PATH = `${PLUGIN_API_BASE}/environment/test`
