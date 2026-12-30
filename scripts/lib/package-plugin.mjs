import { findPackageJSON } from 'node:module';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// 按客户端的依赖解析构建工具，避免开发、集成测试和发行命令使用不同版本。
const manifest = findPackageJSON('@mokidown/sdk', new URL('../../client/package.json', import.meta.url));
const tools = resolve(dirname(manifest), 'scripts/lib/package-plugin.mjs');
export const { packagePlugin } = await import(pathToFileURL(tools));
