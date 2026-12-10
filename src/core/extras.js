/* ------------------------------------------------------------------ *
 * 公共小工具：找到插件自己的目录
 *   1.0.75 起插件自己把 BGM / 音效并进「回复后单独请求 / 手动配音」那次请求，
 *   补丁原来的 ⑦（补音效规则 + 写回标签）整套删掉了。
 * ------------------------------------------------------------------ */
import {top, doc} from './shared.js';

export function findExtensionBase() {
  try {
    const folders = [...(top.__stIphonieCopies || [])];
    for (const link of doc.querySelectorAll('link[rel="stylesheet"], link')) {
      const href = link.getAttribute('href') || '';
      const m = /^(.+\/)([^/]+)\/style\.css(?:[?#].*)?$/i.exec(href);
      if (!m) continue;
      if (/iphonie/i.test(m[2]) || folders.includes(m[2])) return new URL(m[1] + m[2] + '/', top.location.href).href;
    }
    const frame = doc.querySelector('#sttts-panel iframe');
    if (frame?.src) return new URL(frame.src).href.replace(/ui\/index\.html.*$/, '');
  } catch { /* 忽略 */ }
  return '';
}
