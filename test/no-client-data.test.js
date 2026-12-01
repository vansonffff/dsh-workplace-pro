/**
 * Check source text against an explicitly supplied private JSON array of exact
 * identifiers. RELEASE_CHECK=1 requires the list. Diagnostics report locations.
 */

import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('..', import.meta.url));

/** Directories never worth walking. */
const SKIP = new Set(['.git', 'node_modules']);

/** Extensions that can carry a copied name. */
const TEXT = new Set(['.md', '.mjs', '.js', '.json', '.yaml', '.yml', '.py', '.txt']);

/**
 * Walk the repository, skipping the directories that hold no authored text.
 *
 * @param {string} root - the directory to walk.
 * @returns {Promise<string[]>} absolute file paths.
 */
async function walk(root) {
  const found = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const child = join(root, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await walk(child)));
    } else if (TEXT.has(entry.name.slice(entry.name.lastIndexOf('.')))) {
      found.push(child);
    }
  }
  return found;
}

test('private identifiers are absent from this repository', async (t) => {
  const listPath = process.env.DSH_WORKPLACE_CLIENT_DATA_DENYLIST;
  if (!listPath) {
    const why = 'DSH_WORKPLACE_CLIENT_DATA_DENYLIST is unset';
    if (process.env.RELEASE_CHECK === '1') {
      assert.fail(`${why} (required by RELEASE_CHECK=1)`);
    }
    t.skip(why);
    return;
  }

  let needles;
  try {
    needles = JSON.parse(await readFile(listPath, 'utf8'));
  } catch {
    assert.fail('Unable to read the private identifier list as JSON');
  }
  assert.ok(Array.isArray(needles) && needles.length > 0 && needles.every(term => typeof term === 'string' && term.trim() !== ''),
    'The private identifier list must be a non-empty JSON array of strings');

  const leaks = [];
  for (const file of await walk(REPO)) {
    const text = await readFile(file, 'utf8').catch(() => '');
    for (const needle of needles) {
      if (text.includes(needle)) {
        const line = text.split('\n').findIndex((entry) => entry.includes(needle)) + 1;
        const location = needles.reduce((name, term) => name.split(term).join('[redacted]'), relative(REPO, file));
        leaks.push(`${location}:${line}`);
      }
    }
  }
  assert.deepEqual(leaks, [], `real client data must not be committed:\n  ${leaks.join('\n  ')}`);
});
