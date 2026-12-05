import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--target')) {
  console.error('用法：npm run typora:theme -- [--target 主题目录]');
  process.exit(1);
}
if (!args.length && process.platform !== 'darwin') {
  console.error('请使用 --target 指定 Typora 主题目录。');
  process.exit(1);
}
const target = path.resolve(args[1] ?? path.join(os.homedir(), 'Library/Application Support/abnerworks.Typora/themes'));
const resources = path.join(target, 'tufted');
const fontRoot = path.join(root, 'public/assets/vendor/tufte-css-1.8.0/et-book');
await fs.mkdir(path.join(resources, 'licenses'), { recursive: true });
// Typora may inject theme CSS into its editor WebView rather than resolving a
// stylesheet relative to its original directory. Embed the original WOFF data
// as the first font source, keeping the local WOFF/TTF fallbacks as well.
let light = await fs.readFile(path.join(root, 'typora/tufted.css'), 'utf8');
for (const match of [...light.matchAll(/url\("\.\/tufted\/et-book\/([^\"]+\.woff)"\) format\("woff"\)/g)]) {
  const font = await fs.readFile(path.join(fontRoot, match[1]));
  light = light.replace(match[0], `url("data:font/woff;base64,${font.toString('base64')}") format("woff"), ${match[0]}`);
}
const darkOverrides = (await fs.readFile(path.join(root, 'typora/tufted-dark.css'), 'utf8'))
  .replace(/^@charset[^;]+;\s*/, '')
  .replace(/^@import[^;]+;\s*/, '');
await fs.writeFile(path.join(target, 'tufted.css'), light);
// A standalone dark theme avoids reliance on Typora loading another theme's CSS.
await fs.writeFile(path.join(target, 'tufted-dark.css'), `${light}\n${darkOverrides}`);
await fs.cp(fontRoot, path.join(resources, 'et-book'), { recursive: true });
for (const license of ['ET-Book.txt', 'Tufte-CSS.txt', 'Tufted-Blog-Template.txt']) {
  await fs.copyFile(path.join(root, 'licenses', license), path.join(resources, 'licenses', license));
}
console.log(`Tufted 与 Tufted Dark 已安装到 ${target}。请重新打开 Typora 并从 Themes 菜单选择。`);
