/* ------------------------------------------------------------------ *
 * 面板改了某一项之后：该重画的马上重画（不用等下次刷新）
 * ------------------------------------------------------------------ */
import {OPTIONS, doc} from '../core/shared.js';
import {injectCSS, removeCSS} from '../core/waves.js';
import {pass, markAllDirty} from '../core/hidden.js';
import {cleanMenu} from '../core/menu.js';
import {closeCatch, refreshFetchHook} from '../core/capture.js';
import {seedMusicSource} from '../core/sources.js';

export function afterPanelChange(path) {
  try {
    if (String(path).startsWith('waves.')) { removeCSS(); injectCSS(); }
    if (/^(waves|tools|hiddenVoice)\./.test(path)) { markAllDirty(); pass(true); }
    // 已经开着的菜单也跟着变（不用等下次点开）
    if (path === 'tools.hideDrawInMenu') {
      for (const el of doc.body?.children || []) if (el.classList?.contains('sttts-context-menu')) cleanMenu(el);
    }
    if (path === 'captureVoice' && !OPTIONS.captureVoice) closeCatch();
    if (path === 'captureVoice') refreshFetchHook();
    if (String(path).startsWith('defaultSource')) seedMusicSource();
  } catch { /* 忽略 */ }
}
