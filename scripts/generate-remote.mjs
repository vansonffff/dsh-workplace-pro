/** 从唯一 Remote 契约生成可独立发布的浏览器描述符；禁止手改产物。 */
import { readFile, writeFile } from 'node:fs/promises';
import { REMOTE_INVOCATIONS, WORKSPACE_PROFILE_PACKAGE, WORKSPACE_PROFILE_NAMESPACE, buildRemoteDescriptors } from '../src/profile/remote/invocations.js';

const output = `// 自动生成：pnpm generate:remote；源 src/profile/remote/invocations.js。\nexport const WORKSPACE_PROFILE_PACKAGE = ${JSON.stringify(WORKSPACE_PROFILE_PACKAGE)};\nexport const WORKSPACE_PROFILE_NAMESPACE = ${JSON.stringify(WORKSPACE_PROFILE_NAMESPACE)};\nexport const INVOCATIONS = ${JSON.stringify(REMOTE_INVOCATIONS, null, 2)};\nconst REMOTE_INVOCATIONS = INVOCATIONS;\n${buildRemoteDescriptors.toString()}\nexport function buildClientDescriptors(schema) {\n  return buildRemoteDescriptors({ parameterSchema: schema, valueSchema: schema });\n}\nexport const TYPERT_REMOTE = {\n  package: WORKSPACE_PROFILE_PACKAGE,\n  descriptors: buildClientDescriptors(() => ({ mode: 'strict', parse: value => value })),\n};\nexport default TYPERT_REMOTE;\n`;
const target = new URL('../typert.remote-client.js', import.meta.url);
if (process.argv.includes('--check')) {
  if (await readFile(target, 'utf8').catch(() => '') !== output) {
    console.error('Remote 产物漂移：请运行 pnpm generate:remote 并提交产物。');
    process.exitCode = 1;
  }
} else await writeFile(target, output);
