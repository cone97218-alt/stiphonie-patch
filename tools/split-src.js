// 把 dist/stiphonie-patch.js 拆成 src/*.js（纯切分，不改编排）；切完自己拼回去比对，必须和原来一模一样
const fs = require('fs');
const path = require('path');

const root = 'D:\\补丁\\stiphonie-patch';
const dist = path.join(root, 'dist', 'stiphonie-patch.js');
const srcDir = path.join(root, 'src');

const lines = fs.readFileSync(dist, 'utf8').split('\n');
const find = (re, from = 0) => {
  for (let i = from; i < lines.length; i++) if (re.test(lines[i])) return i;
  return -1;
};
// 章节标题 → 它的注释框起始行（标题上一行）
const seamOf = title => {
  const at = find(new RegExp('^ {3}\\* ' + title));
  if (at < 0) throw Error('找不到章节：' + title);
  return at - 1;               // "  /* ----..." 那一行
};

const seams = [
  ['00-head.js', 0],
  ['10-waves.js', seamOf('① 声波外观')],
  ['20-tools.js', seamOf('④ 工具按钮')],
  ['25-menu.js', seamOf('④-2 菜单里屏蔽')],
  ['30-hidden.js', seamOf('④-3 隐藏楼层')],
  ['40-capture.js', seamOf('⑤ 排查')],
  ['50-extras.js', seamOf('⑦ 手动配音时顺手写音效')],
  ['55-strip.js', seamOf('⑦-0 正文请求里剪掉')],
  ['60-sources.js', seamOf('⑧ 默认音源')],
  ['70-panel.js', seamOf('⑨ 控制面板')],
  ['80-public.js', seamOf('⑥ 公开接口')],
  ['90-boot.js', find(/^ {2}function start\(\) \{/)],
];

seams.sort((a, b) => a[1] - b[1]);
for (let i = 1; i < seams.length; i++) {
  if (seams[i][1] <= seams[i - 1][1]) throw Error('分界顺序不对：' + seams[i][0]);
}

fs.mkdirSync(srcDir, {recursive: true});
const parts = [];
for (let i = 0; i < seams.length; i++) {
  const [name, from] = seams[i];
  const to = i + 1 < seams.length ? seams[i + 1][1] : lines.length;
  const text = lines.slice(from, to).join('\n').replace(/\n$/, '');
  fs.writeFileSync(path.join(srcDir, name), text, 'utf8');
  parts.push(text);
  console.log(String(text.split('\n').length).padStart(4), name);
}

// 拼回去必须和原来逐字节一致
const rebuilt = parts.join('\n\n') + '\n';
const original = fs.readFileSync(dist, 'utf8');
console.log(rebuilt === original ? '\n拼回去和原文件完全一致 ✓' : '\n✗ 拼回去不一致，别提交');
console.log('原文件', original.length, '字节 / 切出', rebuilt.length, '字节');
process.exitCode = rebuilt === original ? 0 : 1;
