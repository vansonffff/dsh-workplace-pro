/**
 * The plugin's two HTTP prefixes. `DIRS_API_BASE` carries the multiProject
 * half (feature-gated: withdrawing the half withdraws these exact routes) and
 * moved to `/workplace-pro/api/project` with the rename; `PLUGIN_API_BASE`
 * carries the resident environment routes, which stay mounted regardless of
 * the feature flags so the settings page can diagnose a broken half.
 */
export declare const DIRS_API_BASE = "/workplace-pro/api/project";
export declare const PLUGIN_API_BASE = "/workplace-pro/api";
export declare const ENVIRONMENT_PATH = "/workplace-pro/api/environment";
export declare const ENVIRONMENT_TEST_PATH = "/workplace-pro/api/environment/test";
