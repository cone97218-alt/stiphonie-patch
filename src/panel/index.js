/* ------------------------------------------------------------------ *
 * ⑨ 控制面板的“外壳”：魔法棒入口、打开/关闭、手动热更新
 *   界面本身在 Panel.vue（Vue SFC）；这里只管把 app 挂上去。
 * ------------------------------------------------------------------ */
import {createApp} from 'vue';
import {VERSION, top, doc} from '../core/shared.js';
import {panelCSS, applyPanelColors, PANEL_CSS_ID} from './ui.js';
import {resetValues} from './schema.js';
import {afterPanelChange} from './after.js';
import {getOriginalFetch} from '../core/capture.js';
import Panel from './Panel.vue';

export {PANEL_CSS_ID};

export const WAND_ID = 'stipn-wand-entry';

let panelApp = null, panelHost = null;

export function openPanel() {
  if (panelApp) {
    applyPanelColors(panelHost);
    panelHost.style.display = '';
    return;
  }
  panelCSS();
  panelHost = doc.createElement('div');
  panelHost.id = 'stipn-panel-box';
  doc.body.append(panelHost);
  panelApp = createApp(Panel, {onClose: hidePanel, updateFn: hotUpdate});
  panelApp.mount(panelHost);
  applyPanelColors(panelHost);      // 每次打开都按当前主题重算底色
}

export function hidePanel() {
  if (!panelHost) return;
  panelHost.style.display = 'none';
}

export function closePanel() {
  try { panelApp?.unmount?.(); } catch { /* 面板没开或已卸载 */ }
  panelApp = null;
  try { panelHost?.remove(); } catch { /* 忽略 */ }
  panelHost = null;
}

/** 恢复默认（控制台 __stiphoniePatch.resetPanel() 用） */
export function resetPanel() {
  resetValues();
  afterPanelChange('waves.enabled');
}

/* ---- 手动热更新：抓最新脚本就地替换（脚本自己会先 stop 旧版） ---- */
// api: GitHub 的 contents 接口不走 CDN 缓存，永远是最新提交（返回 base64）
const PATCH_URLS = [
  'https://raw.githubusercontent.com/cone97218-alt/stiphonie-patch/main/dist/stiphonie-patch.js',
  {url: 'https://api.github.com/repos/cone97218-alt/stiphonie-patch/contents/dist/stiphonie-patch.js?ref=main', api: true},
  'https://cdn.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/dist/stiphonie-patch.js',
  'https://fastly.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/dist/stiphonie-patch.js',
  'https://cdn.statically.io/gh/cone97218-alt/stiphonie-patch/main/dist/stiphonie-patch.js',
];
/** 构建时 banner 里写着 `stiphonie-patch vX.Y.Z`：压缩后 VERSION 常量可能被内联，靠这行认版本 */
const patchVersionOf = code => /stiphonie-patch v([\d.]+)/i.exec(String(code || ''))?.[1]
  || /const VERSION\s*=\s*['"]([^'"]+)['"]/.exec(String(code || ''))?.[1] || '';
const versionRank = v => String(v).split('.').map(n => parseInt(n, 10) || 0);
/** a 比 b 新？ */
function isNewer(a, b) {
  const x = versionRank(a), y = versionRank(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
  return false;
}
/** base64 的 UTF-8 文本（GitHub contents 接口给的就是这个） */
function b64Text(value) {
  try {
    const bytes = Uint8Array.from(top.atob(String(value || '').replace(/\s+/g, '')), c => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch { return ''; }
}

/** 几个源并行取，挑版本号最高的那份就地替换（CDN 之间不同步也不会拿到旧的） */
export async function hotUpdate() {
  const before = top.__stiphoniePatch?.version || VERSION;
  const got = [];
  await Promise.all(PATCH_URLS.map(async src => {
    const url = typeof src === 'string' ? src : src.url;
    try {
      // 加时间戳 + no-store：尽量绕开浏览器和 CDN 的缓存
      const res = await (getOriginalFetch() || top.fetch).call(top, url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now(), {cache: 'no-store'});
      if (!res.ok) throw Error('HTTP ' + res.status);
      let text;
      if (typeof src === 'object' && src.api) {
        const json = await res.json();
        text = b64Text(json?.content);
      } else text = await res.text();
      if (!/__stiphoniePatch/.test(text) || !/ST-iPhonie/.test(text)) throw Error('内容不对');
      const v = patchVersionOf(text);
      if (!v) throw Error('没有版本号');
      got.push({v, text});
    } catch { /* 这个源算了 */ }
  }));
  if (!got.length) {
    try { top.toastr?.error?.('拉不到新版本（网络或代理）', '小手机·补丁', {timeOut: 6000}); } catch { /* 忽略 */ }
    throw Error('拉不到（网络或代理）');
  }
  got.sort((a, b) => (isNewer(a.v, b.v) ? -1 : isNewer(b.v, a.v) ? 1 : 0));
  const best = got[0];
  if (!isNewer(best.v, before)) {
    if (best.v === before) {
      try { top.toastr?.info?.(`已经是最新：v${best.v}`, '小手机·补丁', {timeOut: 4000}); } catch { /* 忽略 */ }
      return {before, now: before, stale: false};
    }
    // 全部源都比本地旧：几乎都是 CDN 还没同步，不是“推送失败”
    try { top.toastr?.warning?.(`CDN 还没同步（只拿到 v${best.v}，当前 v${before}），等一两分钟再点一次`, '小手机·补丁', {timeOut: 7000}); } catch { /* 忽略 */ }
    return {before, now: before, stale: true, seen: best.v};
  }
  new Function(best.text)();
  const now = top.__stiphoniePatch?.version || best.v;
  try { top.toastr?.info?.(`已更新到 v${now}`, '小手机·补丁', {timeOut: 4000}); } catch { /* 忽略 */ }
  // 新脚本会先停掉旧版（面板跟着关），再打开一次以便看到新版本号
  setTimeout(() => { try { top.__stiphoniePatch?.openPanel?.(); } catch { /* 忽略 */ } }, 700);
  return {before, now, stale: false};
}

/** 魔法棒菜单里加一行「手机补丁」（酒馆的菜单可能还没画出来，等一会儿） */
export function mountWand() {
  let tries = 0;
  const mount = () => {
    if (doc.getElementById(WAND_ID)) return;
    const menu = doc.getElementById('extensionsMenu');
    if (!menu) { if (tries++ < 60) setTimeout(mount, 500); return; }
    const box = doc.createElement('div');
    box.className = 'extension_container';
    box.innerHTML = `<div id="${WAND_ID}" class="list-group-item flex-container flexGap5 interactable" tabindex="0"><div class="fa-solid fa-mobile-screen extensionsMenuButton"></div><span>手机补丁</span></div>`;
    box.firstElementChild.addEventListener('click', openPanel);
    menu.append(box);
  };
  mount();
}
