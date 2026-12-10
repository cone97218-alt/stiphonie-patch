/* ------------------------------------------------------------------ *
 * 面板的“外观”：样式表 + 跟酒馆主题取色 + 通用确认框
 *   面板本身是 Vue 组件（Panel.vue），这里只放它依赖的 DOM/CSS 小工具。
 * ------------------------------------------------------------------ */
import {createApp} from 'vue';
import {doc} from '../core/shared.js';
import AskDialog from './AskDialog.vue';

export const PANEL_CSS_ID = 'stipn-panel-css';

export function panelCSS() {
  if (doc.getElementById(PANEL_CSS_ID)) return;
  const style = doc.createElement('style');
  style.id = PANEL_CSS_ID;
  style.textContent = `
.stipn-mask{position:fixed;inset:0;z-index:2147483200;background:var(--stipn-mask,rgba(0,0,0,.45));display:flex;align-items:center;justify-content:center;padding:16px;font:14px/1.5 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-tap-highlight-color:transparent}
/* 毛玻璃：底色一定是实色（酒馆主题给透明色时会算一个不透明底色），后面再模糊一层 */
.stipn-card{width:min(420px,100%);max-height:82vh;display:flex;flex-direction:column;border-radius:16px;overflow:hidden;
  background:var(--stipn-bg,rgba(28,28,36,.9));color:var(--stipn-fg,#e9e9f2);border:1px solid var(--stipn-line,rgba(255,255,255,.14));
  backdrop-filter:blur(20px) saturate(150%);-webkit-backdrop-filter:blur(20px) saturate(150%);
  box-shadow:0 24px 60px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.08)}
.stipn-head{display:flex;align-items:center;gap:8px;padding:12px 14px;font-weight:600;border-bottom:1px solid var(--stipn-line,rgba(255,255,255,.14))}
.stipn-head small{margin-left:auto;font-weight:400;opacity:.55;font-size:12px}
.stipn-head button{border:0;background:none;color:inherit;font-size:20px;line-height:1;padding:0 4px;cursor:pointer;opacity:.7}
.stipn-head .stipn-refresh{font-size:16px;opacity:.65;padding:2px 6px}
.stipn-head .stipn-refresh[data-busy="1"]{opacity:1;animation:stipn-spin .9s linear infinite}
@keyframes stipn-spin{to{transform:rotate(360deg)}}
.stipn-tabs{display:flex;gap:2px;padding:8px 10px 0;flex-wrap:wrap}
.stipn-tabs button{border:0;background:none;color:inherit;opacity:.55;font:inherit;font-size:13px;padding:5px 10px;border-radius:8px;cursor:pointer}
.stipn-tabs button[data-on="1"]{opacity:1;background:var(--stipn-chip,rgba(128,128,128,.22))}
.stipn-body{overflow:auto;padding:6px 14px 10px}
.stipn-row{display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--stipn-line,rgba(255,255,255,.14));cursor:pointer}
.stipn-row:last-child{border-bottom:0}
.stipn-row.stipn-off{opacity:.35;cursor:default}
.stipn-row.stipn-off input,.stipn-row.stipn-off button{pointer-events:none}
.stipn-note{display:flex;gap:9px;padding:9px 0;border-bottom:1px solid var(--stipn-line,rgba(255,255,255,.14));line-height:1.55}
.stipn-note:last-child{border-bottom:0}
.stipn-mark{flex:0 0 12px;text-align:center;opacity:.5;font-weight:700}
.stipn-note.stipn-warn{color:#f0b46a}
.stipn-note.stipn-warn .stipn-mark{opacity:1}
.stipn-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.stipn-row input[type=checkbox]{appearance:none;flex:0 0 38px;width:38px;height:22px;border-radius:99px;background:var(--stipn-chip,rgba(128,128,128,.4));position:relative;cursor:pointer;transition:background .15s}
.stipn-row input[type=checkbox]::after{content:'';position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .15s}
.stipn-row input[type=checkbox]:checked{background:#4c9aff}
.stipn-row input[type=checkbox]:checked::after{transform:translateX(16px)}
.stipn-row input[type=range]{flex:0 0 120px;accent-color:#4c9aff}
.stipn-row input[type=color]{flex:0 0 34px;width:34px;height:24px;padding:0;border:1px solid var(--stipn-line,rgba(255,255,255,.14));border-radius:7px;background:none;cursor:pointer;appearance:none;-webkit-appearance:none}
.stipn-row input[type=color]::-webkit-color-swatch-wrapper{padding:2px}
.stipn-row input[type=color]::-webkit-color-swatch{border:0;border-radius:5px}
.stipn-mini{flex:0 0 24px;width:24px;height:24px;line-height:1;border:0;background:none;color:inherit;opacity:.55;font-size:14px;cursor:pointer;padding:0}
.stipn-mini:hover{opacity:1}
.stipn-val{flex:0 0 48px;text-align:right;font-variant-numeric:tabular-nums;opacity:.7;font-size:13px}
.stipn-foot{display:flex;gap:8px;padding:10px 14px;border-top:1px solid var(--stipn-line,rgba(255,255,255,.14))}
.stipn-dialog-text{margin:0;white-space:pre-wrap;line-height:1.65}
.stipn-foot button{flex:1;border:1px solid var(--stipn-line,rgba(255,255,255,.14));background:var(--stipn-chip,rgba(255,255,255,.06));color:inherit;font:inherit;font-size:13px;padding:8px;border-radius:9px;cursor:pointer}
.stipn-foot button:active{transform:scale(.98)}`;
  doc.head.append(style);
}

/* ---- 颜色：读酒馆主题，但把透明度去掉（主题是透明/照片壁纸时也能看清） ---- */
export function parseColor(value) {
  const s = String(value || '').trim();
  let m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i.exec(s);
  if (m) {
    const raw = m[4];
    const a = raw === undefined ? 1 : (raw.endsWith('%') ? parseFloat(raw) / 100 : parseFloat(raw));
    return {r: +m[1], g: +m[2], b: +m[3], a: Number.isFinite(a) ? a : 1};
  }
  m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    const h = m[1];
    const hex = h.length <= 4 ? h.split('').map(x => x + x).join('') : h;
    return {
      r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16),
      a: hex.length >= 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
    };
  }
  return null;
}
export const colorLum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

export function applyPanelColors(target) {
  const box = target;
  if (!box) return;
  let tint = null, body = null;
  try {
    const probe = doc.createElement('div');
    probe.style.cssText = 'position:absolute;left:-9999px;top:0;width:1px;height:1px;pointer-events:none';
    doc.body.append(probe);
    const read = name => {
      probe.style.backgroundColor = 'transparent';
      probe.style.backgroundColor = `var(${name})`;
      return parseColor(getComputedStyle(probe).backgroundColor);
    };
    tint = read('--SmartThemeBlurTintColor');
    body = read('--SmartThemeBodyColor');
    probe.remove();
  } catch { /* 读不到就用默认 */ }

  const tintUsable = !!tint && tint.a >= 0.15;
  const bodyUsable = !!body && body.a >= 0.5;
  // 底色：主题给了不透明色就用它；透明（照片壁纸/透明主题）就按正文颜色判断亮暗
  const base = tintUsable ? {r: tint.r, g: tint.g, b: tint.b} : (bodyUsable && colorLum(body) < 128 ? {r: 246, g: 246, b: 250} : {r: 26, g: 26, b: 34});
  const dark = colorLum(base) < 140;
  const fgOk = bodyUsable && Math.abs(colorLum(body) - colorLum(base)) > 70;
  const fg = fgOk ? body : (dark ? {r: 233, g: 233, b: 242} : {r: 27, g: 27, b: 34});
  const ink = dark ? 255 : 0;

  box.style.setProperty('--stipn-bg', `rgba(${base.r},${base.g},${base.b},.9)`);
  box.style.setProperty('--stipn-fg', `rgb(${fg.r | 0},${fg.g | 0},${fg.b | 0})`);
  box.style.setProperty('--stipn-line', `rgba(${ink},${ink},${ink},.14)`);
  box.style.setProperty('--stipn-chip', `rgba(${ink},${ink},${ink},.1)`);
  box.style.setProperty('--stipn-mask', dark ? 'rgba(0,0,0,.5)' : 'rgba(0,0,0,.28)');
}

/** 和面板同风格的确认框（Vue 组件，按需挂一个临时的 app） */
export function askDialog({title = '', text = '', ok = '确定', cancel = '取消'} = {}) {
  return new Promise(resolve => {
    try { panelCSS(); } catch { /* 忽略 */ }
    const host = doc.createElement('div');
    host.style.zIndex = '2147483300';
    doc.body.append(host);
    let app = null;
    const done = value => {
      try { app?.unmount(); } catch { /* 忽略 */ }
      host.remove();
      resolve(value);
    };
    app = createApp(AskDialog, {title, text, ok, cancel, onDone: done});
    applyPanelColors(host);
    app.mount(host);
  });
}
