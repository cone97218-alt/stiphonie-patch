/* ============================================================================
 * 小手机（ST-iPhonie）补丁合集 —— 酒馆助手（JS-Slash-Runner）脚本
 * ----------------------------------------------------------------------------
 * 只做“覆盖式修正”，不替换插件里的任何函数。
 *
 * 用法：酒馆 → 扩展 → 酒馆助手 →「脚本」→ + 脚本 → 整段粘进来 → 保存 → 刷新页面。
 * 不想要某一项：面板里关，或改下面的 OPTIONS；整套停用就直接停用脚本。
 *
 * ----------------------------------------------------------------------------
 * 目录
 *
 *   ① 声波外观      缩小 + 播放时平滑追音量 + 颜色可自选          core/waves.js
 *   ④ 工具按钮      把每层楼右侧的「小手机工具」收进酒馆原生的「⋯ 更多」 core/tools.js
 *   ④-2 菜单屏蔽    去掉插件菜单里的「生图 / 配图」                core/menu.js
 *   ④-3 隐藏楼层    隐藏（is_system）的楼也能配音，声波也显示回来   core/hidden.js
 *   ⑤ 抓配音请求    把配音那一次请求和返回贴到页面底部（排错用）    core/capture.js
 *   ⑧ 默认音源      落月API（QQ）+ GD音乐台，缺了自动补          core/sources.js
 *   ⑨ 控制面板      魔法棒 →「手机补丁」：Vue 3 单文件组件         panel/
 *
 * 排错约定：能静默的地方一律不静默——失败走 warn()（控制台 + 抓包框）。
 *
 * 引号和「（中文）」重复这两类问题不由补丁处理：台词格式用自由正文
 * （{{角色}}|{{情绪}}|{{文本}}）时，插件自己就不写引号、也不补译文。
 *
 * ----------------------------------------------------------------------------
 * 源码是 Vite + Vue 工程，产物只有一个文件 dist/stiphonie-patch.js（Vue 已打包进去，
 * 面板不再从 CDN 现拉）。别手改 dist：改 src/，然后 `npm run build`。
 * ========================================================================== */

// ============================ 开关表 ============================
export const OPTIONS = {
  waves: {
    enabled: true,
    scale: 0.65,                            // 图标倍率，1 = 原样
    smoothMs: 120,                          // 播放时柱子“追”音量的时间
    easing: 'cubic-bezier(.33,0,.15,1)',
    staggerMs: 8,                           // 相邻柱子错开的时间
    readyDot: true,
    playedLine: true,
    color: '',                              // 空 = 跟主题（插件的 --sttts-quote），填了就固定这个颜色
  },
  tools: {
    enabled: true,                          // 把工具按钮收进「⋯ 更多」
    iconScale: 0.8,                         // 收进去以后图标缩小一点
    hideDrawInMenu: true,                   // 菜单里不显示「生图 / 配图」（含给选中文字生图）
  },
  // 隐藏楼层（is_system）：允许生成配音，并让它的声波显示回来
  //   · 关掉就完全回到插件原样：隐藏楼层不能再配音，声波也不画
  hiddenVoice: {
    enabled: true,
    write: true,                            // 点「整楼生成语音 / 重新标注台词」时临时取消隐藏（写完自动恢复）
    render: true,                           // 隐藏楼层里已有的标签也画成声波（同步假渲染，不存盘）
  },
  // 默认音源：列表里没有这条时帮你加一条（刷新一次页面才在设置里看到）
  defaultSource: {
    enabled: true,
    id: 'gd-music',
  },
  // 排查用：把「回复后单独配音」那次请求的正文和模型返回贴到页面上
  // （只在请求里带 ⇒ 的配音请求上生效；默认关，关着就一个字都不显示）
  captureVoice: false,
  debug: false,
};
// ================================================================

export const TAG = '[小手机·补丁]';
export const VERSION = '1.22.0';
export const CSS_ID = 'stipn-patch-css';

// 酒馆助手的脚本可能跑在页面里的框里：正文和酒馆都在外面那一层
export const top = (() => {
  try {
    if (window.parent && window.parent !== window) {
      const p = window.parent;
      if (p.SillyTavern || p.document?.getElementById?.('chat')) return p;
    }
  } catch { /* 跨域就用自己这层 */ }
  return window;
})();
export const doc = top.document;
export const ctx = (() => { try { return top.SillyTavern?.getContext?.() || null; } catch { return null; } })();

/** 每次都现取：酒馆切换聊天时会换掉 chat 数组，缓存的那个会过期 */
export const liveCtx = () => { try { return top.SillyTavern?.getContext?.() || null; } catch { return null; } };
/** 扩展自己的语音设置（音效库、配乐、预设都在里面） */
export const ttsSettings = () => { try { return liveCtx()?.extensionSettings?.stTtsDialogue || null; } catch { return null; } };

export const log = (...a) => { if (OPTIONS.debug) console.info(TAG, ...a); };

/** 停用时要收掉的东西：监听、观察器、定时器……各模块自己往里塞 */
export const cleanups = [];

/**
 * 出错时别静默：控制台一定留一条，页面底部（抓包框开着时）也写一行。
 * 关键路径（写回正文、保存聊天）还会弹一次提示，同一条 30 秒内只弹一次，不刷屏。
 */
const lastWarn = new Map();
export function warn(where, error, {toast = false} = {}) {
  const msg = error?.message || String(error || '未知错误');
  try { console.warn(TAG, where, error); } catch { /* 忽略 */ }
  try { extrasTrace.push(`${where}失败：${msg}`); appendCatchTrace(); } catch { /* 早期还没有 extrasTrace */ }
  if (!toast) return;
  const now = Date.now();
  if ((lastWarn.get(where) || 0) > now - 30000) return;
  lastWarn.set(where, now);
  try { top.toastr?.warning?.(`${where}：${msg}`, '小手机·补丁', {timeOut: 8000}); } catch { /* 忽略 */ }
}

/** 补丁自己的结论提示（普通弹窗 + 抓包框） */
export function notice(text) {
  try { top.toastr?.info?.(String(text), '小手机·补丁', {timeOut: 6000}); } catch { /* 忽略 */ }
  try { extrasTrace.push(String(text)); appendCatchTrace(); } catch { /* 忽略 */ }
}

export const num = x => +Number(x).toFixed(2);
export const px = x => num(x * OPTIONS.waves.scale) + 'px';
export const raw = x => num(x) + 'px';

/* ------------------------------------------------------------------ *
 * 抓包框追加：抓包框开着时，把补丁自己的结论追加到底部
 * ------------------------------------------------------------------ */
export const extrasTrace = [];
export function appendCatchTrace() {
  try {
    const box = doc.getElementById('stipn-catch');
    if (!box?.__paint) return;
    const block = extrasTrace.length ? '\n\n【补丁记录】\n' + extrasTrace.join('\n') : '';
    const strip = t => String(t || '').replace(/\n\n【补丁记录】[\s\S]*$/, '');
    box.__text = strip(box.__text) + block;
    box.__alt = strip(box.__alt) + block;
    if (!box.__only) box.__paint();
  } catch { /* 忽略 */ }
}
