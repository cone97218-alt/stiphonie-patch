/* ============================================================================
 * 小手机（ST-iPhonie）补丁合集 —— 酒馆助手（JS-Slash-Runner）脚本
 * ----------------------------------------------------------------------------
 * 只做“覆盖式修正”，不替换插件里的任何函数：
 *
 *   ① 声波外观     缩小到 65%，播放时平滑追着真实音量起伏（原来的功能）
 *   ② 引号保留     原文用「」『』""，正文里就还显示「」『』""，不再被统一成 “”
 *   ③ 双语去重     「外语（中文）」的对白，不再显示成「中文（中文）」
 *   ④ 工具按钮     把每层楼右侧的“小手机工具”收进酒馆原生的「⋯ 更多」菜单里
 *
 * 用法：酒馆 → 扩展 → 酒馆助手 →「脚本」→ + 脚本 → 整段粘进来 → 保存 → 刷新页面。
 * 不想要某一项：把它在 OPTIONS 里关掉即可；整套停用就直接停用脚本。
 *
 * 为什么 ②③ 必须改代码而不是只改提示词：
 *   · 插件的 renderDialogue() 把译文写死成 “译文”（core/protocol.js:120），
 *     parseDialogue() 还会先把「」『』统一成 “”（同文件 34 行的 repaired()）。
 *     —— 所以提示词怎么写都改不了显示，只能在渲染后的 DOM 上还原。
 *   · 双语重复则是两头都做：提示词加一条明确规则（根治），DOM 再兜一次底。
 * ========================================================================== */
{
  // ============================ 开关表 ============================
  const OPTIONS = {
    waves: {
      enabled: true,
      scale: 0.65,                            // 图标倍率，1 = 原样
      smoothMs: 120,                          // 播放时柱子“追”音量的时间
      easing: 'cubic-bezier(.33,0,.15,1)',
      staggerMs: 8,                           // 相邻柱子错开的时间
      readyDot: true,
      playedLine: true,
    },
    quotes: {
      enabled: true,                          // 保住原文的引号样式
      keepCurly: true,                        // 原文就是 “” 时保持不动
    },
    bilingual: {
      enabled: true,
      keepOriginal: true,                     // 正文怎么写就怎么显示，波跟在后面（不再换成“译文”）
      dedupeParen: true,                      // 去掉「中文（中文）」里重复的括号
      fixPreceding: false,                    // 想在引号里只留中文译文（不要原文）时再打开
    },
    tools: {
      enabled: true,                          // 把工具按钮收进「⋯ 更多」
      iconScale: 0.8,                         // 收进去以后图标缩小一点
      hideDrawInMenu: true,                   // 菜单里不显示「生图 / 配图」（含给选中文字生图）
    },
    // 排查用：把「回复后单独配音」那次请求的正文和模型返回打到控制台
    // （只在请求里带 ⇒ 的配音请求上生效，别的时候完全不碰）
    captureVoice: false,
    // 「回复后单独配音」时，让 *…* 包住的心声也能拿到标签
    // （插件那条规则里写死了“心理描写和没说出口的话都不要”，这里在请求发出前把那半句改掉）
    voice: { includeInner: true },
    debug: false,
  };
  // ================================================================

  const TAG = '[小手机·补丁]';
  const VERSION = '1.2.6';
  const CSS_ID = 'stipn-patch-css';

  // 酒馆助手的脚本可能跑在页面里的框里：正文和酒馆都在外面那一层
  const top = (() => {
    try {
      if (window.parent && window.parent !== window) {
        const p = window.parent;
        if (p.SillyTavern || p.document?.getElementById?.('chat')) return p;
      }
    } catch { /* 跨域就用自己这层 */ }
    return window;
  })();
  const doc = top.document;
  const ctx = (() => { try { return top.SillyTavern?.getContext?.() || null; } catch { return null; } })();
  const log = (...a) => { if (OPTIONS.debug) console.info(TAG, ...a); };

  const num = x => +Number(x).toFixed(2);
  const px = x => num(x * OPTIONS.waves.scale) + 'px';
  const raw = x => num(x) + 'px';

  /* ------------------------------------------------------------------ *
   * ① 声波外观（CSS）
   * ------------------------------------------------------------------ */
  function wavesCSS() {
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
${w.readyDot ? `#chat#chat [data-sttts-state="ready"] [data-sttts-wave]::after{
  content:'';position:absolute;left:50%;top:calc(100% + ${raw(slack)});
  width:${raw(dotW)};height:${raw(dotW)};margin-left:${raw(-dotW / 2)};
  border-radius:50%;background:currentColor;pointer-events:none;
}` : ''}
${w.playedLine ? `#chat#chat [data-sttts-state="played"] [data-sttts-wave]::after{
  content:'';position:absolute;left:50%;top:calc(100% + ${raw(slack)});
  width:${raw(lineW)};height:${raw(lineH)};margin-left:${raw(-lineW / 2)};
  border-radius:1px;background:currentColor;pointer-events:none;
}` : ''}
@media (prefers-reduced-motion: reduce){
  #chat#chat [data-sttts-bar]{transition:none!important}
}
`;
  }

  /* ④ 收进「更多」以后，图标按原生尺寸缩一点 */
  function toolsCSS() {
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

  function injectCSS() {
    let style = doc.getElementById(CSS_ID);
    if (!style) {
      style = doc.createElement('style');
      style.id = CSS_ID;
      doc.head.appendChild(style);
    }
    style.textContent = (OPTIONS.waves.enabled ? wavesCSS() : '') + toolsCSS();
  }

  function removeCSS() { doc.getElementById(CSS_ID)?.remove(); }

  /* ------------------------------------------------------------------ *
   * 取这一层的原始正文（和插件渲染时读的是同一份）
   * ------------------------------------------------------------------ */
  function rawOf(mes) {
    const id = Number(mes.getAttribute('mesid'));
    const m = ctx?.chat?.[id];
    if (!m) return '';
    return String(m.extra?.display_text ?? m.mes ?? '');
  }

  const PAIRS = { '“': '”', '"': '"', '＂': '＂', '「': '」', '『': '』', '‘': '’' };

  /* 把元素最外层的那对 “ ” 换成别的一对引号（只动文字节点，不动内部标签） */
  function swapOuterQuotes(el, open, close) {
    const walker = doc.createTreeWalker(el, 4 /* SHOW_TEXT */);
    const nodes = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
    const first = nodes.find(n => n.nodeValue.includes('“'));
    if (!first) return false;
    first.nodeValue = first.nodeValue.replace('“', open);
    for (let i = nodes.length - 1; i >= 0; i--) {
      const at = nodes[i].nodeValue.lastIndexOf('”');
      if (at >= 0) { nodes[i].nodeValue = nodes[i].nodeValue.slice(0, at) + close + nodes[i].nodeValue.slice(at + 1); return true; }
    }
    return true;
  }

  /* ------------------------------------------------------------------ *
   * ② 引号保留
   *    渲染出来的译文永远是 “译文”；原文用的是什么引号，就从原始正文里找回来
   * ------------------------------------------------------------------ */
  function fixQuotes(mes) {
    if (!OPTIONS.quotes.enabled) return;
    const units = mes.querySelectorAll('.sttts-utterance[data-sttts-line]');
    if (!units.length) return;
    const rawText = rawOf(mes);
    const mesid = Number(mes.getAttribute('mesid'));
    let cursor = 0;
    for (const unit of units) {
      const el = unit.querySelector('.sttts-translation');
      if (!el) continue;
      const text = (el.textContent || '').trim();
      if (text.length < 3) continue;
      // 只修插件写死的那种 “译文”：别的说明已经处理过（或不是它画的），一律不碰
      if (text[0] !== '“' || text[text.length - 1] !== '”') continue;
      const inner = text.slice(1, -1);
      if (!inner) continue;
      // 解析前摆正过的那几句：引号样式记在这里，直接照它还原
      const recorded = desiredQuotes.get(mesid + '\u0000' + inner);
      if (recorded) {
        if (swapOuterQuotes(el, recorded[0], recorded[1])) log('引号（记录）', recorded[0] + inner + recorded[1]);
        continue;
      }
      if (!rawText) continue;
      let at = rawText.indexOf(inner, cursor);
      if (at < 0) at = rawText.indexOf(inner);
      if (at < 0) continue;
      cursor = at + inner.length;
      const open = rawText[at - 1], close = rawText[at + inner.length];
      const want = PAIRS[open];
      if (!want || want !== close) continue;                    // 原文那里不是一对引号：不动
      if (open === '“' && close === '”' && OPTIONS.quotes.keepCurly) continue;
      if (swapOuterQuotes(el, open, close)) log('引号', open + inner + close);
    }
  }

  /* ------------------------------------------------------------------ *
   * ③ 双语去重：中文（中文） → 中文
   * ------------------------------------------------------------------ */
  const strip = s => String(s).replace(/[\s\p{P}\p{S}]/gu, '');

  function dedupeParen(el) {
    if (!OPTIONS.bilingual.enabled || !OPTIONS.bilingual.dedupeParen) return;
    if (el.dataset.stipnDedup) return;
    if (el.children.length) return;                             // 有内嵌标签就不冒险动
    const text = el.textContent || '';
    const outer = /^([“「『"＂])([\s\S]*)([”」』"＂])$/.exec(text.trim());
    const body = outer ? outer[2] : text;
    const m = /^([\s\S]*?)\s*[（(]\s*([^（）()]{1,300}?)\s*[）)]\s*$/.exec(body);
    if (!m) return;
    const main = m[1].trim(), paren = m[2].trim();
    if (!main || !paren) return;
    const a = strip(main), b = strip(paren);
    if (!a || !b) return;
    // 括号里的内容就是前半段本身（或前后缀包含），才算重复
    const same = a === b || (a.length >= 3 && (b.includes(a) || a.includes(b)) && Math.min(a.length, b.length) / Math.max(a.length, b.length) >= 0.8);
    if (!same) return;
    const out = (outer ? outer[1] : '') + main + (outer ? outer[3] : '');
    el.textContent = out;
    el.dataset.stipnDedup = '1';
    log('双语去重', text, '→', out);
  }

  function fixBilingual(mes) {
    if (!OPTIONS.bilingual.enabled) return;
    for (const el of mes.querySelectorAll('.sttts-translation')) dedupeParen(el);
  }

  /* ------------------------------------------------------------------ *
   * ③-0 正文原样：原文怎么写就怎么显示，波跟在后面
   *      插件碰到「引号（括号）<tts>」这种写法时，认不出前面那句是台词，
   *      会把原句留在外面、再补一句“译文”，看起来就是说了两遍。
   *      这里把补出来的那一句抹掉，只留原句 + 波：
   *        「hello」（你好）  +  〃
   * ------------------------------------------------------------------ */
  const escapeRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /** 每个 <tts> 标签前面的那段正文，按顺序排 */
  function tagSegments(raw) {
    const out = [];
    const re = /<(?:i-tts|tts)(?=[\s>])[^>]*>[\s\S]{1,3000}?<\/(?:i-tts|tts)>/gi;
    let last = 0, m;
    while ((m = re.exec(raw))) { out.push(raw.slice(last, m.index)); last = m.index + m[0].length; }
    return out;
  }

  function keepOriginal(mes) {
    if (!OPTIONS.bilingual.enabled || !OPTIONS.bilingual.keepOriginal) return;
    const units = mes.querySelectorAll('.sttts-utterance[data-sttts-line]');
    if (!units.length) return;
    const segs = tagSegments(rawOf(mes));
    for (const unit of units) {
      const i = Number(unit.getAttribute('data-sttts-line'));
      const seg = segs[i];
      if (!seg) continue;
      const el = unit.querySelector('.sttts-translation');
      if (!el || el.dataset.stipnKeep) continue;
      const text = (el.textContent || '').trim();
      if (text.length < 2) continue;
      const body = text.replace(/^[“"「『＂]/, '').replace(/[”"」』＂]$/, '').trim();
      if (!body) continue;
      // 只有“原句确实留在外面”才动手：
      //   紧贴标签的那个引号内容如果就是这句 → 插件已经把它吃进去了，不能动；
      //   否则只要原句里出现过带引号的这句（或整段就是这句）→ 说明原句留在外面，抹掉补出来的那句。
      const tail = seg.trimEnd();
      const adjacent = /([“"「『＂])([^“”"「」『』＂]{0,600})([”"」』＂])$/.exec(tail);
      if (adjacent && strip(adjacent[2]) === strip(body)) continue;
      const quoted = new RegExp(`[“"「『＂]\\s*${escapeRe(body)}\\s*[”"」』＂]`).test(seg);
      const bare = !/[“"「『＂]/.test(tail) && (tail === body || tail === text);
      if (!quoted && !bare) continue;
      el.textContent = '';
      el.dataset.stipnKeep = '1';
      log('保留原文，去掉重复的那句', body);
    }
  }

  /* ------------------------------------------------------------------ *
   * ③-2 解析前摆正：外语（中文）<tts>角色|情绪|外语</tts>
   *      插件的台词格式是「引号里的译文 + 紧挨着的标签」。中间夹一层括号，
   *      引号就不再“紧挨着”标签，插件会把它当成“标签前面没有译文”，
   *      于是原句留在原地、又补一句，看起来就是重了两遍。
   *      这里在插件解析之前把 引号(外语)（中文） 改写成 引号(中文)。
   *      只在“引号里 == 标签里的原文、括号里是中文、原文不是中文”时动手，
   *      所以「他说「你好」（笑）」这种不会被误改。
   * ------------------------------------------------------------------ */
  const HAN = /\p{Script=Han}/u;
  const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
  const HANGUL = /\p{Script=Hangul}/u;
  const looksForeign = s => KANA.test(s) || HANGUL.test(s) || /[A-Za-z]{2,}/.test(s);

  /** 改写记录：改完之后要还原成哪种引号（键：mesid + 译文） */
  const desiredQuotes = new Map();

  function rewriteTail(seg, inner, mesid) {
    const none = { seg, suffix: '' };
    const parts = inner.replaceAll('｜', '|').split('|');
    if (parts.length < 2 || parts.length > 3) return none;
    const said = parts[parts.length - 1].trim();
    if (!said) return none;
    const tail = /([“"「『＂])([^“”"「」『』＂\n]{1,600})([”"」』＂])\s*[（(]\s*([^（）()\n]{1,300}?)\s*[）)]\s*$/.exec(seg);
    if (!tail) {
      // 连引号都没有（你好<tts>…|你好</tts>）：原句会留在外面、插件再补一句，重复。
      // 末尾那段就是标签里的原话时，把它摘掉，让插件只补一次。
      const end = seg.trimEnd();
      if (said.length >= 2 && end.endsWith(said)) {
        const before = end.slice(0, -said.length);
        if (!/[“"「『＂]\s*$/.test(before)) return { seg: before, suffix: '' };
      }
      return none;
    }
    const [, open, quoted, close, trans] = tail;
    if (strip(quoted) !== strip(said)) return none;     // 引号里不是标签里的原文：不猜
    const head = seg.slice(0, tail.index);
    // 外语原文 + 括号里的中文译文：把括号里的那半提到引号里
    if (HAN.test(trans) && looksForeign(quoted)) {
      try { desiredQuotes.set(mesid + '\u0000' + trans, [open, close]); } catch { /* 忽略 */ }
      log('解析前摆正', seg.slice(tail.index), '→', open + trans + close);
      return { seg: head + open + trans + close, suffix: '' };
    }
    // 中文原句 + 括号里的动作/语气：括号挪到标签后面，省得原句被重复显示一遍
    if (!looksForeign(quoted)) {
      return { seg: head + open + quoted + close, suffix: '（' + trans + '）' };
    }
    return none;
  }

  /** 现在生效的台词格式；自由格式（不要译文、正文原样）时不能摆正，否则会把原句换掉 */
  function activeFormat() {
    try {
      const s = ctx?.extensionSettings?.stTtsDialogue;
      const p = s?.presets?.find(x => x.id === s.activePreset) || s?.presets?.[0];
      return String(p?.format || '');
    } catch { return ''; }
  }
  function freeFormatNow() {
    const format = activeFormat();
    return !!format && !/\{译文\}/.test(format);
  }

  /** 把每个标签前面那种「引号(外语)（中文）」摆正 */
  function fixPreceding(text, mesid = -1) {
    if (freeFormatNow()) return text;
    const out = [];
    const tag = /<(?:i-tts|tts)(?=[\s>])[^>]*>[\s\S]{1,3000}?<\/(?:i-tts|tts)>/gi;
    let last = 0, m;
    while ((m = tag.exec(text))) {
      const inner = /^<(?:i-tts|tts)(?=[\s>])[^>]*>([\s\S]*?)<\/(?:i-tts|tts)>$/i.exec(m[0])?.[1] ?? '';
      const { seg, suffix } = rewriteTail(text.slice(last, m.index), inner, mesid);
      out.push(seg, m[0], suffix);
      last = m.index + m[0].length;
    }
    if (!out.length) return text;
    out.push(text.slice(last));
    return out.join('');
  }

  /* ------------------------------------------------------------------ *
   * ④ 工具按钮：搬进酒馆原生的「⋯ 更多」容器
   * ------------------------------------------------------------------ */
  function extraHolder(mes) {
    const bar = mes.querySelector('.mes_buttons');
    if (!bar) return null;
    return bar.querySelector('.extraMesButtons')
      || bar.querySelector('[class*="extraMes"]')
      || bar.querySelector('[class*="mes_extra"]');
  }

  function placeTool(mes) {
    if (!OPTIONS.tools.enabled) return;
    const btn = mes.querySelector('[data-sttts-tools]');
    if (!btn) return;
    const holder = extraHolder(mes);
    if (!holder) return;                                        // 这个酒馆没有「更多」容器：先留在原位
    if (btn.parentElement !== holder) {
      holder.prepend(btn);
      log('工具按钮已搬进「更多」', mes.getAttribute('mesid'));
    }
    btn.classList.add('stipn-in-extra');
  }

  /* ------------------------------------------------------------------ *
   * ④-2 菜单里屏蔽「生图 / 配图」
   *      菜单是插件点在按钮上现画的（host-tools.js 的 show()），
   *      我们改不到它的行，只能在它插进 body 的那一刻把那一行摘掉。
   * ------------------------------------------------------------------ */
  const HIDE_ITEMS = [/生图/, /配图/];

  function cleanMenu(menu) {
    if (!OPTIONS.tools.enabled || !OPTIONS.tools.hideDrawInMenu) return;
    for (const item of menu.querySelectorAll('button[role="menuitem"]')) {
      const label = (item.textContent || '').trim();
      if (!label) continue;
      if (HIDE_ITEMS.some(re => re.test(label))) {
        item.remove();
        log('菜单里摘掉：', label);
      }
    }
  }

  function watchMenus() {
    if (!OPTIONS.tools.enabled || !OPTIONS.tools.hideDrawInMenu) return;
    if (!doc.body) return;
    const mo = new top.MutationObserver(records => {
      for (const r of records) {
        for (const node of r.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.classList?.contains('sttts-context-menu')) cleanMenu(node);
        }
      }
    });
    mo.observe(doc.body, { childList: true, subtree: false });
    cleanups.push(() => mo.disconnect());
  }

  /** 菜单已经开着的话再扫一遍（有的酒馆会复用同一个菜单节点） */
  function sweepMenus() {
    if (!OPTIONS.tools.enabled || !OPTIONS.tools.hideDrawInMenu) return;
    for (const menu of doc.querySelectorAll('.sttts-context-menu')) cleanMenu(menu);
  }

  /** 自检：控制台 __stiphoniePatch.diagnose() */
  function diagnose() {
    const info = {
      version: VERSION,
      找到酒馆: !!ctx,
      找到聊天区: !!doc.querySelector('#chat'),
      楼层数: doc.querySelectorAll('#chat .mes[mesid]').length,
      插件工具按钮: doc.querySelectorAll('[data-sttts-tools]').length,
      已搬进更多: doc.querySelectorAll('.stipn-in-extra').length,
      更多容器: doc.querySelectorAll('.extraMesButtons').length,
      引号与双语: OPTIONS.quotes.enabled || OPTIONS.bilingual.enabled,
      菜单屏蔽: OPTIONS.tools.enabled && OPTIONS.tools.hideDrawInMenu,
      打开的菜单: doc.querySelectorAll('.sttts-context-menu').length,
    };
    console.info(TAG + ' 自检', info);
    if (top.toastr) top.toastr.info('v' + VERSION + ' · 楼层 ' + info.楼层数 + ' · 按钮 ' + info.插件工具按钮 + ' · 已搬 ' + info.已搬进更多, '小手机补丁', { timeOut: 8000 });
    return info;
  }

  /* ------------------------------------------------------------------ *
   * 一次处理：把它们串起来
   * ------------------------------------------------------------------ */
  function pass() {
    if (!doc.querySelector('#chat')) return;
    for (const mes of doc.querySelectorAll('#chat .mes[mesid]')) {
      try { placeTool(mes); keepOriginal(mes); fixQuotes(mes); fixBilingual(mes); } catch (e) { log('处理出错', e); }
    }
    sweepMenus();
  }

  let timer = 0;
  function queue() {
    clearTimeout(timer);
    timer = setTimeout(pass, 80);
  }

  /* ------------------------------------------------------------------ *
   * 提示词不在这里：双语规则请写进小手机的语音预设
   * （设置 → 正文 → 语音预设 → 提示词条目），脚本只做显示层兜底。
   * ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------ *
   * 挂起来：事件 + DOM 观察
   * ------------------------------------------------------------------ */
  const cleanups = [];
  function listenEvents() {
    const es = ctx?.eventSource, et = ctx?.eventTypes;
    if (!es || !et) return;
    const on = (name, fn) => {
      const type = et[name];
      if (!type) return;
      try { es.on(type, fn); cleanups.push(() => es.removeListener(type, fn)); } catch { /* 忽略 */ }
    };
    for (const name of ['MESSAGE_RECEIVED', 'CHARACTER_MESSAGE_RENDERED', 'MESSAGE_UPDATED', 'MESSAGE_EDITED', 'MESSAGE_SWIPED', 'CHAT_CHANGED', 'MORE_MESSAGES_LOADED']) on(name, queue);
  }

  /* ------------------------------------------------------------------ *
   * ⑤ 排查：抓一次「回复后单独配音」的请求与返回
   *    插件的日志只记“发了什么”，不记“模型回了什么”，所以从 fetch 上截。
   *    只在请求体里带 ⇒ 的配音请求上动手，别的时候完全不碰。
   * ------------------------------------------------------------------ */
  function readAnswer(text) {
    let out = '';
    try {
      for (const line of String(text).split(/\r?\n/)) {
        const m = /^data:\s*(.+)$/.exec(line.trim());
        if (!m || m[1] === '[DONE]') continue;
        try {
          const j = JSON.parse(m[1]);
          out += j?.choices?.[0]?.delta?.content ?? j?.choices?.[0]?.message?.content ?? '';
        } catch { /* 半截的包，跳过 */ }
      }
      if (!out) {
        const j = JSON.parse(text);
        out = j?.choices?.[0]?.message?.content ?? '';
      }
    } catch { out = String(text); }
    return out;
  }

  async function copyPlain(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* http 页面没有剪贴板权限 */ }
    try {
      const area = doc.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position:fixed;left:-9999px;top:0';
      doc.body.append(area);
      area.select();
      const done = doc.execCommand?.('copy');
      area.remove();
      return !!done;
    } catch { return false; }
  }

  /** 手机上没控制台：把抓到的内容贴在页面底部，带「复制」「关闭」 */
  function showCatch(text) {
    try {
      let box = doc.getElementById('stipn-catch');
      if (!box) {
        box = doc.createElement('div');
        box.id = 'stipn-catch';
        box.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;max-height:46vh;display:flex;flex-direction:column;background:#12121a;color:#e8e8ef;border:1px solid #4a4a5e;border-radius:10px;padding:10px;z-index:2147483000;box-shadow:0 8px 30px rgba(0,0,0,.5)';
        const bar = doc.createElement('div');
        bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;font:13px/1.4 system-ui,sans-serif;color:#a9a9bd';
        const title = doc.createElement('span');
        title.textContent = '抓到的配音请求 / 返回';
        const actions = doc.createElement('span');
        actions.style.cssText = 'display:flex;gap:6px';
        const copy = doc.createElement('button');
        copy.type = 'button';
        copy.textContent = '复制';
        copy.style.cssText = 'font:13px system-ui;padding:4px 12px;border-radius:8px;border:1px solid #5a5a72;background:#22222e;color:#e8e8ef';
        copy.addEventListener('click', async () => {
          const body = box.querySelector('[data-body]')?.textContent || '';
          copy.textContent = await copyPlain(body) ? '已复制' : '长按选中复制';
          setTimeout(() => { copy.textContent = '复制'; }, 1600);
        });
        const close = doc.createElement('button');
        close.type = 'button';
        close.textContent = '关闭';
        close.style.cssText = copy.style.cssText;
        close.addEventListener('click', () => box.remove());
        actions.append(copy, close);
        bar.append(title, actions);
        const body = doc.createElement('div');
        body.setAttribute('data-body', '');
        body.style.cssText = 'overflow:auto;white-space:pre-wrap;word-break:break-word;font:12px/1.55 Consolas,monospace;-webkit-user-select:text;user-select:text';
        box.append(bar, body);
        doc.body.append(box);
      }
      box.querySelector('[data-body]').textContent = text;
    } catch { /* 忽略 */ }
  }

  /** 请求体里的正文（解成正常文字，不显示转义） */
  function formatBody(body) {
    let text = String(body);
    try {
      const json = JSON.parse(text);
      const messages = json?.messages || json?.prompt;
      const list = Array.isArray(messages) ? messages : [];
      const hit = list.map(m => String(m?.content ?? '')).find(t => t.includes('【这段正文】')) || String(list.at(-1)?.content ?? '');
      if (hit) text = hit;
    } catch { /* 不是 JSON 就原样 */ }
    const cut = text.match(/【这段正文】[\s\S]{0,1500}/);
    return cut ? cut[0] : text.slice(0, 1500);
  }

  /* 插件的单独配音规则里写死了这句：
       “找出正文里每一句角色真正说出口的台词（一般在引号里）；旁白、动作、心理描写和没说出口的话都不要。”
     于是带星号的心声永远拿不到标签。这里在请求发出去之前把整句换成允许心声的版本。
     先按整句换；插件改了措辞就退回按后半句换；都不中就不动（控制台会提示）。 */
  const RULE_OLD = '找出正文里每一句角色真正说出口的台词（一般在引号里）；旁白、动作、心理描写和没说出口的话都不要。';
  const RULE_NEW = '找出正文里每一句角色真正说出口的台词（一般在引号或直角引号里），以及正文里被 *…* 包住的心声（情绪字段开头写「心声·」）；旁白、动作和其他没说出口的话都不要。';
  const SKIP_CLAUSE = '；旁白、动作、心理描写和没说出口的话都不要。';
  const ALLOW_CLAUSE = '，以及正文里被 *…* 包住的心声（情绪字段开头写「心声·」）；旁白、动作和其他没说出口的话都不要。';

  function patchVoicePrompt(body) {
    if (!OPTIONS.voice?.includeInner) return body;
    const text = String(body);
    if (text.includes(RULE_OLD)) return text.replace(RULE_OLD, RULE_NEW);
    if (text.includes(SKIP_CLAUSE)) return text.replace(SKIP_CLAUSE, ALLOW_CLAUSE);
    return body;
  }

  /** 一个请求是不是“回复后单独配音”（提示词里带 ⇒ 的那次） */
  const isVoicing = (url, body) => !!body && /chat-completions|completions|generate/.test(url) && String(body).includes('⇒');

  function captureVoice() {
    const w = top;
    const wantPatch = OPTIONS.voice?.includeInner;
    if (!OPTIONS.captureVoice && !wantPatch) return;
    if (typeof w.fetch !== 'function' || w.fetch.__stipnCapture) return;
    const original = w.fetch;
    const wrapped = async function (input, init) {
      const url = String(typeof input === 'string' ? input : input?.url || '');
      let payload = init, voicing = false;
      try {
        if (isVoicing(url, init?.body)) {
          voicing = true;
          const body = String(init.body);
          const next = patchVoicePrompt(body);
          if (next !== body) {
            payload = { ...init, body: next };
            log('配音提示词已改：心声也会被要求输出');
          } else if (!body.includes(ALLOW_CLAUSE)) {
            log('配音提示词里没找到那句“心理描写…不要”，插件可能改写了，未修改');
          }
        }
      } catch { /* 忽略 */ }
      const response = await original.call(this, input, payload);
      try {
        if (voicing && OPTIONS.captureVoice) {
          response.clone().text().then(text => {
            const answer = readAnswer(text);
            if (!answer.trim()) return;
            const story = formatBody(payload?.body ?? init?.body);
            const report = '【发给模型的这段正文】\n' + story + '\n\n【模型返回】\n' + answer;
            w.__stipnLastVoice = report;
            console.info(TAG + '\n' + report);
            showCatch(report);
            say('配音返回已贴在页面底部，点「复制」发我即可', 'info');
          }).catch(() => { /* 读不到就算了 */ });
        }
      } catch { /* 忽略 */ }
      return response;
    };
    wrapped.__stipnCapture = true;
    w.fetch = wrapped;
  }

  function observe() {
    const chat = doc.querySelector('#chat');
    if (!chat) return false;
    const mo = new top.MutationObserver(records => {
      for (const r of records) {
        if (!r.addedNodes?.length) continue;
        queue();
        return;
      }
    });
    mo.observe(chat, { childList: true, subtree: true });
    cleanups.push(() => mo.disconnect());
    return true;
  }

  /* 解析前摆正：挂在插件自己的钩子前面（它是 BEFORE_REGEX / order 100） */
  function installFormatter() {
    if (!OPTIONS.bilingual.enabled || !OPTIONS.bilingual.fixPreceding) return;
    const mf = ctx?.messageFormatter, stage = mf?.stage;
    if (!mf?.addHook || !stage?.BEFORE_REGEX) { log('这个酒馆没有消息格式钩子，解析前摆正跳过'); return; }
    mf.addHook((text, meta) => {
      try {
        if (!text || meta?.isUser || meta?.isSystem || meta?.isReasoning || meta?.messageId < 0) return text;
        return fixPreceding(String(text), Number(meta.messageId));
      } catch { return text; }
    }, { stage: stage.BEFORE_REGEX, order: 50 });
    log('解析前摆正已挂上');
  }

  function start() {
    injectCSS();
    listenEvents();
    watchMenus();
    captureVoice();
    installFormatter();
    let tries = 0;
    const boot = () => {
      if (!doc.head) { if (tries++ < 100) return setTimeout(boot, 100); return; }
      if (!observe() && tries++ < 100) return setTimeout(boot, 100);
      pass();
      setTimeout(pass, 400);
      setTimeout(pass, 1200);
      console.info(TAG + ' v' + VERSION + ' 已生效：' + [
        OPTIONS.waves.enabled && '声波 ' + Math.round(OPTIONS.waves.scale * 100) + '%',
        OPTIONS.quotes.enabled && '引号保留',
        OPTIONS.bilingual.enabled && '双语去重',
        OPTIONS.tools.enabled && ('工具按钮进「更多」' + (OPTIONS.tools.hideDrawInMenu ? '（菜单里去掉生图）' : '')),
      ].filter(Boolean).join(' · '));
      try {
        const seen = top.localStorage.getItem('stipn.patch.version');
        top.localStorage.setItem('stipn.patch.version', VERSION);
        if (seen && seen !== VERSION && top.toastr) top.toastr.info('补丁已更新到 v' + VERSION, '小手机');
      } catch { /* 无痕模式之类，忽略 */ }
    };
    boot();
  }

  function stop() {
    clearTimeout(timer);
    for (const fn of cleanups.splice(0)) { try { fn(); } catch { /* 忽略 */ } }
    removeCSS();
    for (const el of doc.querySelectorAll('.stipn-in-extra')) el.classList.remove('stipn-in-extra');
    try { delete top.__stiphoniePatch; } catch { /* 忽略 */ }
    console.info(TAG + ' 已停用');
  }

  // 热更新：同一页面里重新执行这份脚本时，先把上一版停掉，免得监听和样式叠在一起
  try { top.__stiphoniePatch?.stop?.(); } catch { /* 旧版没有 stop 也没关系 */ }

  top.__stiphoniePatch = { version: VERSION, options: OPTIONS, pass, start, stop, diagnose, fixPreceding, desiredQuotes };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}
