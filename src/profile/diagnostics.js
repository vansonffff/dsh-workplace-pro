/**
 * Append-only diagnostics for the Workspace Skill policy.
 *
 * The policy runs inside `agent/created` and `agent/pre-step`, where a failure
 * has nowhere to surface: the step must go on, so every error is caught and
 * degraded. That made a silently unenforced policy indistinguishable from an
 * enforced one from outside — the Settings page still lists the Workspaces and
 * the toggles still read back, while the Agent keeps its full catalog.
 *
 * One JSON object per line, capped, best effort: a diagnostics failure must
 * never take the plugin down, and the cap keeps a long-lived host from growing
 * the file without bound. Read it with `tail -n 20`; nothing else reads it.
 *
 * @module dsh-workspace-profile/diagnostics
 */

import { appendFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** Lines this process will write before it stops. */
const MAX_LINES = 400;

/** How many lines this process has written. */
let written = 0;

/**
 * The file the diagnostics go to.
 *
 * `$DSH_HOME` is the harness home when the launcher exports it; `~/.dsh` is the
 * same location for every deployment this plugin has run in.
 *
 * @returns {string} absolute path, whether or not it exists yet.
 */
function diagnosticsPath() {
  const home = process.env.DSH_HOME ?? join(homedir(), '.dsh');
  return join(home, 'logs', 'workplace-skill-policy.log');
}

/**
 * Record one policy event.
 *
 * @param {object} entry - fields to record; `at` and `pid` are added here.
 * @returns {void}
 */
export function recordSkillPolicy(entry) {
  if (written >= MAX_LINES) return;
  written += 1;
  try {
    const path = diagnosticsPath();
    mkdirSync(join(path, '..'), { recursive: true });
    appendFileSync(path, `${JSON.stringify({ at: new Date().toISOString(), pid: process.pid, ...entry })}\n`);
  } catch {
    // Diagnostics are never load-bearing.
  }
}
