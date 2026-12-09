#!/usr/bin/env node
// 构建：src/*.js（按文件名排序）拼成 dist/stiphonie-patch.js
// 交付物永远是一个文件，粘贴安装 / 热更新 / 镜像都不变。
//
//   node build.js            构建
//   node build.js --check    只检查，不写文件（看会不会有变化）
const fs = require('fs');
const path = require('path');

const root = __dirname;
const srcDir = path.join(root, 'src');
const out = path.join(root, 'dist', 'stiphonie-patch.js');
const checkOnly = process.argv.includes('--check');

const files = fs.readdirSync(srcDir).filter(f => /^\d\d-.+\.js$/.test(f)).sort();
if (!files.length) { console.error('src/ 里没有模块文件'); process.exit(1); }

const parts = [];
let total = 0;
for (const f of files) {
  // 只去掉文件末尾那个换行，模块之间的空行原样保留（否则章节之间会挤在一起）
  const text = fs.readFileSync(path.join(srcDir, f), 'utf8').replace(/\n$/, '');
  parts.push(text);
  total += text.length;
  console.log(String(text.split('\n').length).padStart(5), '行 ', String(text.length).padStart(7), '字节 ', f);
}
const code = parts.join('\n\n') + '\n';

// ---- 自检：别把半成品提交上去 ----
const problems = [];
if (!code.includes('const VERSION = ')) problems.push('找不到 VERSION');
if (!code.includes("top.__stiphoniePatch = {")) problems.push('找不到启动挂载 top.__stiphoniePatch');
if (!/ST-iPhonie/.test(code)) problems.push('找不到 ST-iPhonie 字样（热更新的完整性检查要用）');
if (!code.trimStart().startsWith('/*')) problems.push('第一个模块应以文件头注释开头');
// 被调用但没人定义的函数（删模块时最容易踩：1.21.40 就这么起不来）
// 只查这些跑起来就必用的入口，正则找定义，少写一条就报出来。
const MUST_DEFINE = ['start', 'stop', 'pass', 'queue', 'observe', 'floorOfMutation', 'markFloor',
  'findExtensionBase', 'ttsSettings', 'liveCtx', 'installHiddenVoice', 'installFloorWatch', 'listenEvents',
  'mountWand', 'openPanel', 'closePanel', 'loadVue', 'diagnose'];
const missing = MUST_DEFINE.filter((name) => !new RegExp(`(?:function\\s+${name}\\s*\\(|(?:const|let)\\s+${name}\\s*=)`).test(code));
if (missing.length) problems.push('这些函数被调用但已经没人定义：' + missing.join('、'));
// 反过来：这些是从补丁里删掉的东西（公开接口层），谁再调一下就会在运行时炸
const MUST_NOT_CALL = ['readyFloors', 'installPublicApi', 'restorePublicApi', 'wrapPublicApi',
  'markVoiceDirty', 'getFloorVoiceState', 'hasFloorVoice', 'textHasVoice', 'plannedVoice'];
const resurrected = MUST_NOT_CALL.filter((name) => new RegExp(`(?<![\\w$.])${name}\\s*\\(`).test(code));
if (resurrected.length) problems.push('这些已经删掉的东西还被调用：' + resurrected.join('、'));
const version = /const VERSION = '([^']+)'/.exec(code)?.[1] || '';
if (!version) problems.push('版本号为空');
else {
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
    if (meta.version !== version) problems.push(`版本不一致：代码 ${version} / version.json ${meta.version}（记得两边一起改）`);
  } catch (e) { problems.push('version.json 读不了：' + e.message); }
}

// 语法检查（能不能当普通脚本解析）
try { new Function(code); } catch (e) { problems.push('语法错误：' + e.message); }

console.log('\n模块', files.length, '个，合计', total, '字节，产物', code.length, '字节');

if (problems.length) {
  console.error('\n✗ 构建中止：');
  for (const p of problems) console.error('  -', p);
  process.exit(1);
}

const before = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
if (before === code) {
  console.log('产物没有变化（已是最新）');
  process.exit(0);
}
if (checkOnly) {
  console.error('✗ 产物和源码不一致，需要重新构建（node build.js）');
  process.exit(1);
}
fs.mkdirSync(path.dirname(out), {recursive: true});
fs.writeFileSync(out, code, 'utf8');
console.log('已写入 dist/stiphonie-patch.js  v' + version);
