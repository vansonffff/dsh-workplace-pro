/** 构建后对照 HEAD 校验 committed lib 与 Remote 产物，包含新增/删除文件。 */
import { spawnSync } from 'node:child_process';
const paths = ['lib', 'typert.remote-client.js'];
function git(args) {
  const result = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  return result;
}
const changed = git(['diff', '--stat', '--exit-code', 'HEAD', '--', ...paths]);
const extra = git(['ls-files', '--others', '--exclude-standard', '--', ...paths]);
if (changed.status !== 0 || extra.status !== 0 || extra.stdout.trim()) {
  console.error('构建产物与已提交版本不一致。运行 pnpm build 后提交 lib/ 和 Remote 产物。');
  console.error(changed.stdout, changed.stderr, extra.stdout, extra.stderr);
  process.exitCode = 1;
} else console.log('committed lib/ 与 Remote 产物无漂移。');
