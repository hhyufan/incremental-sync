// 仅在升级 SDK 时运行。发行构建使用仓库内的快照，无需依赖工作区目录或网络。
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const host = resolve(process.env.MOKIDOWN_ROOT || resolve(root, '../../mokidown'));
const source = (path) => readFile(resolve(host, path), 'utf8');
const pkg = JSON.parse(await source('plugins/sdk/package.json'));
const files = new Map(
  ['package.json', ...pkg.files, 'README.md'].map((name) => ['sdk/' + name, 'plugins/sdk/' + name]),
);
for (const path of ['shared/plugin-package.mjs', 'scripts/lib/package-plugin.mjs'])
  files.set(path, path);
files.set('SDK.md', 'plugins/SDK.md');
for (const [name, path] of files) {
  const target = resolve(root, name);
  let text = (await source(path))
    .replaceAll('\r\n', '\n')
    .replaceAll('../../plugins/sdk/index.mjs', '../../sdk/index.mjs');
  if (name === 'SDK.md') {
    // 保留本仓库的类型和样例链接，宿主的文档和工具链接指向源码仓库。
    text = text.replace(
      /\]\((\.\.\/|_template\/|examples\/)([^)]+)\)/g,
      (_, prefix, file) =>
        '](https://github.com/hhyufan/mokidown/blob/main/' +
        (prefix === '../' ? '' : 'plugins/' + prefix) +
        file +
        ')',
    );
  }
  if (process.argv.includes('--check')) {
    if ((await readFile(target, 'utf8')).replaceAll('\r\n', '\n') !== text)
      throw new Error('SDK snapshot out of date: ' + name);
  } else {
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, text);
  }
}
console.log('MokiDown SDK', pkg.version);
