/* ------------------------------------------------------------------ *
 * ① 声波外观（CSS）
 * ------------------------------------------------------------------ */
import {OPTIONS, doc, num, px, raw, liveCtx, CSS_ID} from './shared.js';

export function wavesCSS() {
  const w = OPTIONS.waves;
  const gap = num(3 * w.scale), barW = num(2.5 * w.scale);
  const waveW = num(5 * barW + 4 * gap);
  const heights = [9, 15, 20, 13, 7].map(h => px(h));
  const delay = i => num(i * w.staggerMs) + 'ms';
  const dotW = num(4 * w.scale);
  const lineW = num(16 * w.scale), lineH = Math.max(0.9, num(2 * w.scale));
  const slack = num(Math.max(0.5, 0.9 * w.scale));

  return `
/* ===== ① 正文声波：${Math.round(w.scale * 100)}% 大小 + 平滑起伏 ===== */
#chat#chat [data-sttts-wave]{width:${waveW}px;height:${px(20)};gap:${gap}px;position:relative}
#chat#chat [data-sttts-bar]{
  flex:0 0 ${barW}px;width:${barW}px;border-radius:99px;
  transition:transform ${Math.max(0, Number(w.smoothMs) || 0)}ms ${w.easing};
  transition-delay:${delay(0)};
}
#chat#chat [data-sttts-state="playing"] [data-sttts-bar]{will-change:transform}
#chat#chat [data-sttts-bar]:nth-child(1){height:${heights[0]};transition-delay:${delay(0)}}
#chat#chat [data-sttts-bar]:nth-child(2){height:${heights[1]};transition-delay:${delay(1)}}
#chat#chat [data-sttts-bar]:nth-child(3){height:${heights[2]};transition-delay:${delay(2)}}
#chat#chat [data-sttts-bar]:nth-child(4){height:${heights[3]};transition-delay:${delay(3)}}
#chat#chat [data-sttts-bar]:nth-child(5){height:${heights[4]};transition-delay:${delay(4)}}
#chat#chat [data-sttts-state="unbound"] [data-sttts-bar]{
  height:${px(3)}!important;flex-basis:${px(3)};width:${px(3)};border-radius:50%;
}
#chat#chat [data-sttts-state="ready"]{background:none}
#chat#chat [data-sttts-state="played"]{background:none}
${w.color ? `#chat#chat [data-sttts-bar]{background:${w.color}}` : ''}
${w.readyDot ? `#chat#chat [data-sttts-state="ready"] [data-sttts-wave]::after{
  content:'';position:absolute;left:50%;top:calc(100% + ${raw(slack)});
  width:${raw(dotW)};height:${raw(dotW)};margin-left:${raw(-dotW / 2)};
  border-radius:50%;background:${w.color || 'currentColor'};pointer-events:none;
}` : ''}
${w.playedLine ? `#chat#chat [data-sttts-state="played"] [data-sttts-wave]::after{
  content:'';position:absolute;left:50%;top:calc(100% + ${raw(slack)});
  width:${raw(lineW)};height:${raw(lineH)};margin-left:${raw(-lineW / 2)};
  border-radius:1px;background:${w.color || 'currentColor'};pointer-events:none;
}` : ''}
@media (prefers-reduced-motion: reduce){
  #chat#chat [data-sttts-bar]{transition:none!important}
}
`;
}

/* ④ 收进「更多」以后，图标按原生尺寸缩一点 */
export function toolsCSS() {
  if (!OPTIONS.tools.enabled) return '';
  const size = Math.round(20 * OPTIONS.tools.iconScale);
  return `
/* ===== ④ 小手机工具：放进酒馆的「⋯ 更多」里 ===== */
#chat#chat .mes_buttons .stipn-in-extra{
  width:auto;height:auto;min-height:0;margin:0;padding:2px;background:none;border:0;
  color:inherit;display:inline-flex;align-items:center;justify-content:center;
}
#chat#chat .mes_buttons .stipn-in-extra>svg{
  width:${size}px!important;height:${size}px!important;min-width:${size}px!important;
}
`;
}

export function injectCSS() {
  if (!doc.head) return false;                 // head 还没解析出来：等 boot 里再试
  let style = doc.getElementById(CSS_ID);
  if (!style) {
    style = doc.createElement('style');
    style.id = CSS_ID;
    doc.head.appendChild(style);
  }
  style.textContent = (OPTIONS.waves.enabled ? wavesCSS() : '') + toolsCSS();
  return true;
}

export function removeCSS() { doc.getElementById(CSS_ID)?.remove(); }

/* ------------------------------------------------------------------ *
 * 取这一层的原始正文（和插件渲染时读的是同一份）
 * ------------------------------------------------------------------ */
export function rawOf(mes) {
  const id = Number(mes.getAttribute('mesid'));
  const m = liveCtx()?.chat?.[id];
  if (!m) return '';
  return String(m.extra?.display_text ?? m.mes ?? '');
}
