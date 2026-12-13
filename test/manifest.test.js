/**
 * Packaging contract: the names that must agree, and the exports the loader
 * resolves.
 *
 * These are cheap static checks for failures that are expensive to diagnose at
 * runtime. A package whose client registration id differs from its loader row
 * `name` fails as `bundle <url> loaded without registering "<id>"`, with no hint
 * about which of the two is wrong; two loader rows for one package fail as a
 * `logger.warn` and an invisible panel.
 *
 * Merged-package edition (dsh-workplace-pro): the host entry and the client
 * bundle are BUILT artifacts under `lib/` (committed, per this workspace's
 * rule that a checkout must load as-is), so the registration-id check reads
 * `lib/client.js` rather than a source file. The profile half's own modules
 * stay plain JS under `src/profile/`.
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const ROOT = new URL('..', import.meta.url);
const readJson = async (relative) => JSON.parse(await readFile(new URL(relative, ROOT), 'utf8'));
const readText = async (relative) => readFile(new URL(relative, ROOT), 'utf8');

const PACKAGE_NAME = 'dsh-workplace-pro';

test('package.json declares the bundle patch and a web client half', async () => {
  const manifest = await readJson('package.json');
  assert.equal(manifest.name, PACKAGE_NAME);
  assert.equal(manifest.type, 'module');
  assert.deepEqual(manifest.dsh.bundle, { patch: './cordis.patch.yml' });
  assert.equal(manifest.dsh.client.platform, 'web');
  // The loader resolves the browser bundle through this export; without it the
  // package is mounted but has no client half at all.
  assert.ok(manifest.exports['./client'], 'exports["./client"] is mandatory');
  assert.ok(manifest.exports['.'], 'the host half needs a "." export');
  // `dsh-typert-loader` discovers the Remote manifest through this export.
  assert.ok(manifest.exports['./typert'], 'exports["./typert"] is how the Remote is discovered');
});

test('the loader row name, the package name and the client registration id agree', async () => {
  const patch = await readText('cordis.patch.yml');
  const names = [...patch.matchAll(/^\s*name:\s*(\S+)\s*$/gm)].map((match) => match[1]);
  assert.deepEqual(names, [PACKAGE_NAME], 'exactly one row, named after the package');

  const ids = [...patch.matchAll(/^\s*-\s*id:\s*(\S+)\s*$/gm)].map((match) => match[1]);
  assert.equal(ids.length, 1, 'exactly one row id');

  const client = await readText('lib/client.js');
  const registration = /window\.__ModuleLoader__\.load\(\{\s*id:\s*"([^"]+)"/.exec(client);
  assert.ok(registration !== null, 'lib/client.js must register through __ModuleLoader__.load');
  // The loader compares this id against `entry.options.name`.
  assert.equal(registration[1], PACKAGE_NAME);
});

test('runtime imports resolve through declared dependencies or host peers', async () => {
  const manifest = await readJson('package.json');
  const files = [
    'src/profile/index.js',
    'src/profile/settings.js',
    'src/profile/policy.js',
    'src/profile/errors.js',
    'src/profile/model-catalog.js',
    'src/profile/workspace-resolution.js',
    'src/profile/profile-runtime.js',
    'src/profile/skill-policy.js',
    'src/profile/subagent-registry.js',
    'src/profile/subagent-dispatch.js',
    'src/profile/tools.js',
    'src/profile/commands.js',
    'src/profile/service.js',
    'src/profile/instructions-probe.js',
    'src/profile/remote/invocations.js',
    'src/profile/remote/operations.js',
    'src/profile/remote/schemas.js',
    'typert.host.js',
    'typert.remote-client.js',
    'lib/index.js',
    'lib/runner.js',
  ];
  const bare = new Set();
  for (const file of files) {
    const source = await readText(file);
    for (const match of source.matchAll(/(?:from\s+|^\s*import\s+)["']([^"']+)["']/gm)) {
      const specifier = match[1];
      if (specifier.startsWith('.') || specifier.startsWith('node:')) continue;
      bare.add(specifier);
    }
  }
  for (const specifier of bare) {
    const name = specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/');
    if (name.startsWith('@deepseek-ai/')) {
      assert.equal(manifest.dependencies?.[name], undefined, `${name} comes from the host`);
      assert.ok(manifest.peerDependencies?.[name], `${name} is a required runtime import`);
      assert.equal(manifest.peerDependenciesMeta?.[name]?.optional, true, `${name} must be an optional peer`);
    } else {
      assert.ok(manifest.dependencies?.[name], `${name} must be installed with the package`);
    }
    await assert.doesNotReject(() => import(specifier), `cannot resolve ${specifier}`);
  }
  assert.ok(bare.size > 0);
});

test('host core modules stay external in the host build', async () => {
  const host = await readText('lib/index.js');
  for (const name of ['dsh-tools', 'dsh-llm', 'dsh-typert-protocol']) {
    assert.ok(new RegExp(`from ["']@deepseek-ai/${name}["']`).test(host), `${name} must remain external`);
  }
});

test('the client bundle requires nothing beyond the platform module table', async () => {
  const client = await readText('lib/client.js');
  const required = [...client.matchAll(/require\("([^"]+)"\)/g)].map((match) => match[1]);
  // The CLIENT_EXTERNALS whitelist in tsdown.config.ts: only modules the web
  // shell shares into the frozen module table may be required at runtime.
  const allowed = new Set([
    'react',
    'react/jsx-runtime',
    'react-dom',
    'react-dom/client',
    '@deepseek-ai/dsh-client-ui-slots/client',
    '@deepseek-ai/dsh-client-ui-primitives/client',
  ]);
  for (const specifier of required) {
    assert.ok(allowed.has(specifier), `lib/client.js must not require "${specifier}"`);
  }
  assert.ok(required.length > 0, 'the bundle does require the platform seed');
});

test('the package ships the files its exports point at', async () => {
  const manifest = await readJson('package.json');
  for (const entry of [manifest.main, manifest.exports['./typert'].default, manifest.exports['./remote-client'].default, manifest.exports['./client'].default]) {
    const file = entry.replace(/^\.\//, '');
    await assert.doesNotReject(() => readFile(new URL(file, ROOT)), `${file} is missing`);
  }
  for (const directory of ['profiles', 'perspectives']) {
    assert.ok(manifest.files.includes(directory), `${directory} must be shipped: the Profile bodies are read at runtime`);
  }
  await assert.doesNotReject(() => readFile(new URL('profiles/bankruptcy.md', ROOT)));
});
