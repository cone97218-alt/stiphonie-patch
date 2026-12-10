#!/usr/bin/env node
// 构建自检：vite build 之后跑一遍，确认产物没坏。
//   npm run build      = vite build && node build.js
//   npm run check      = node build.js --check（只检查，不写）
//
// 为什么不再自己拼文件：源码是 Vue SFC + ES 模块，交给 Vite 打包；
// 这个脚本只负责“交付物仍然是一个能直接粘进酒馆的文件”的验收。
const fs = require('fs');
const path = require('path');

const root = __dirname;
const distFile = path.join(root, 'dist', 'stiphonie-patch.js');
const checkOnly = process.argv.includes('--check');
const problems = [];

if (!fs.existsSync(distFile)) {
  console.error('✗ 还没有产物：先 npm run build');
  process.exit(1);
}
const code = fs.readFileSync(distFile, 'utf8');
const meta = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));

// ---- 1. banner：加载器和热更新靠这两行认“这是补丁”、认版本 ----
// （Vite 的 IIFE 会把 banner 放在工厂函数开头，所以只要求出现在文件前部）
const head = code.slice(0, 500);
if (!/\/\*!/.test(head)) problems.push('产物开头没有 banner 注释（vite.config.mjs 的 output.banner）');
if (!head.includes('ST-iPhonie')) problems.push('产物里没有 ST-iPhonie 字样（loader.js 的完整性检查要用）');
if (!new RegExp(`stiphonie-patch v${meta.version.replace(/\./g, '\\.')}`).test(head)) {
  problems.push(`banner 版本和 version.json 不一致（应含 stiphonie-patch v${meta.version}）`);
}

// ---- 2. 运行时挂载点 + 对外方法 ----
if (!code.includes('__stiphoniePatch')) problems.push('产物里没有 __stiphoniePatch 挂载');
for (const name of ['version', 'options', 'pass', 'start', 'stop', 'diagnose', 'openPanel', 'resetPanel', 'hotUpdate']) {
  if (!new RegExp(`(?:^|[{,\\s"'])${name}(?:["']?\\s*:|=)`).test(code)) problems.push(`产物里找不到对外方法 ${name}`);
}

// ---- 3. 源码里的版本号也要和对齐 ----
const sharedSrc = fs.readFileSync(path.join(root, 'src', 'core', 'shared.js'), 'utf8');
const srcVersion = /export const VERSION\s*=\s*'([^']+)'/.exec(sharedSrc)?.[1] || '';
if (srcVersion !== meta.version) problems.push(`src/core/shared.js 的 VERSION（${srcVersion || '空'}）和 version.json（${meta.version}）不一致`);

// ---- 4. 能不能被当成普通脚本解析（酒馆助手就是 new Function 跑的） ----
try { new Function(code); } catch (e) { problems.push('语法错误：' + e.message); }

// ---- 5. --check：产物比源码旧就报 ----
if (checkOnly) {
  const distTime = fs.statSync(distFile).mtimeMs;
  const walk = dir => fs.readdirSync(dir, {withFileTypes: true}).flatMap(d => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
  const stale = walk(path.join(root, 'src'))
    .concat([path.join(root, 'vite.config.mjs'), path.join(root, 'version.json')])
    .filter(f => fs.statSync(f).mtimeMs > distTime + 1000);
  if (stale.length) problems.push('这些源码比产物新，需要重新构建：' + stale.map(f => path.relative(root, f)).join('、'));
}

if (problems.length) {
  console.error('\n✗ 自检没通过：');
  for (const p of problems) console.error('  -', p);
  process.exit(1);
}

const kb = (code.length / 1024).toFixed(1);
console.log(`✓ dist/stiphonie-patch.js  v${meta.version}  ${kb} KB（单文件，Vue 已打包）`);
