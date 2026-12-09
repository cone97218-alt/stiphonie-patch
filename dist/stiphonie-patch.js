/* ============================================================================
 * 小手机（ST-iPhonie）补丁合集 —— 酒馆助手（JS-Slash-Runner）脚本
 * ----------------------------------------------------------------------------
 * 只做“覆盖式修正”，不替换插件里的任何函数。
 *
 * 用法：酒馆 → 扩展 → 酒馆助手 →「脚本」→ + 脚本 → 整段粘进来 → 保存 → 刷新页面。
 * 不想要某一项：面板里关，或改下面的 OPTIONS；整套停用就直接停用脚本。
 *
 * ----------------------------------------------------------------------------
 * 目录（按文件里的出现顺序，章节号是历史编号，方便和 README 对照）
 *
 *   ① 声波外观      缩小 + 播放时平滑追音量 + 颜色可自选
 *   ④ 工具按钮      把每层楼右侧的「小手机工具」收进酒馆原生的「⋯ 更多」
 *   ④-2 菜单屏蔽    去掉插件菜单里的「生图 / 配图」
 *   ④-3 隐藏楼层    隐藏（is_system）的楼也能配音，声波也显示回来
 *   ⑤ 抓配音请求    把配音那一次请求和返回贴到页面底部（排错用）
 *   ⑦ 配音补音效    手动配音那次请求里补规则，回来的标签写进正文
 *      ├─ @pure 区  纯函数：正则、readExtras()、planExtras()、规则文案。
 *      │           只吃字符串，不碰 DOM/定时器/网络；demo/pure-test.js
 *      │           会把这一段整段抠出来在 Node 里跑（毫秒级）
 *      └─ ⑦-0       正文请求里剪掉音效/配乐/台词规则
 *   ⑧ 默认音源      落月API（QQ/网易云）+ GD音乐台，缺了自动补
 *   ⑨ 控制面板      魔法棒 →「手机补丁」：Vue 面板，逐项开关，即时生效并本地保存
 *   ⑥ 公开接口      按楼层查语音（给目录/楼层管理类插件用）
 *
 * 排错约定：能静默的地方一律不静默——失败走 warn()（控制台 + 抓包框，
 * 关键路径还会弹一次提示）；写回过程的分步结果都在抓包的【写回结果】里。
 *
 * 引号和「（中文）」重复这两类问题不由补丁处理：台词格式用自由正文
 * （{{角色}}|{{情绪}}|{{文本}}）时，插件自己就不写引号、也不补译文。
 *
 * ----------------------------------------------------------------------------
 * 这份 dist/stiphonie-patch.js 是 build.js 把 src/*.js 按文件名顺序拼出来的，
 * 别直接改它：改 src/ 里对应的模块，然后 `node build.js`。
 * src 各模块共用同一个作用域（顺序就是下面的目录顺序），所以：
 *   · 跨模块共享的东西在 00-head.js 里声明（OPTIONS / TAG / log / warn / liveCtx）
 *   · 新增模块记得用两位数前缀命名（比如 45-xxx.js），插在哪就排在哪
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
    // 手动配音（回复后单独配音 / 整楼生成语音）时，把「正文音效」「背景音乐」的规则
    // 一起补进那一次请求，并把模型写的 <sfx>/<ambience>/<bgm> 写回正文
    voiceExtras: {
      sounds: true,                           // 音效库开着时才补（设置 → 音效 → 正文音效）
      bgm: true,                              // 背景音乐没关时才补（设置 → 音乐）
      soundRule: '',                          // 自己改的音效规则；空 = 用补丁内置那份
    },
    // 额外音效包：补丁自带的那批声音（雨声、心跳…）并进插件的音效库，不用手动导入
    //   默认关：这批声音已经整理成可导入的音效包（仓库 packs/），导入后开这个会重复
    extraSounds: false,
    // 默认音源：列表里没有这条时帮你加一条（刷新一次页面才在设置里看到）
    defaultSource: {
      enabled: true,
      id: 'gd-music',
    },
    // 正文请求里去掉插件的这几段规则：音效 / 配乐 / 台词（TTS）。
    // 写故事那次一个标签都不出，音效、音乐、TTS 全留到手动配音那次请求
    storyPrompt: {
      strip: true,                            // 关掉 = 插件原样（正文里顺手写标签）
      all: false,                             // true = 连插件别的规则（记忆、人设…）也一并去掉
    },
    // 排查用：把「回复后单独配音」那次请求的正文和模型返回贴到页面上
    // （只在请求里带 ⇒ 的配音请求上生效；默认关，关着就一个字都不显示）
    captureVoice: false,
    // 给目录/楼层管理类插件用的只读接口（window.stIphonie 升到 apiVersion 5）
    publicApi: true,
    debug: false,
  };
  // ================================================================

  const TAG = '[小手机·补丁]';
  const VERSION = '1.21.38';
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
  /** 每次都现取：酒馆切换聊天时会换掉 chat 数组，缓存的那个会过期 */
  const liveCtx = () => { try { return top.SillyTavern?.getContext?.() || null; } catch { return null; } };
  const log = (...a) => { if (OPTIONS.debug) console.info(TAG, ...a); };

  /**
   * 出错时别静默：控制台一定留一条，页面底部（抓包框开着时）也写一行。
   * 关键路径（写回正文、保存聊天）还会弹一次提示，同一条 30 秒内只弹一次，不刷屏。
   */
  const lastWarn = new Map();
  function warn(where, error, {toast = false} = {}) {
    const msg = error?.message || String(error || '未知错误');
    try { console.warn(TAG, where, error); } catch { /* 忽略 */ }
    try { extrasTrace.push(`${where}失败：${msg}`); appendCatchTrace(); } catch { /* 早期还没有 extrasTrace */ }
    if (!toast) return;
    const now = Date.now();
    if ((lastWarn.get(where) || 0) > now - 30000) return;
    lastWarn.set(where, now);
    try { top.toastr?.warning?.(`${where}：${msg}`, '小手机·补丁', {timeOut: 8000}); } catch { /* 忽略 */ }
  }

  /** 补丁自己的结论提示（原来靠左上角小胶囊说话；胶囊删掉了，改成一个普通弹窗） */
  function notice(text) {
    try { top.toastr?.info?.(String(text), '小手机·补丁', {timeOut: 6000}); } catch { /* 忽略 */ }
    try { extrasTrace.push(String(text)); appendCatchTrace(); } catch { /* 忽略 */ }
  }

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

  function removeCSS() { doc.getElementById(CSS_ID)?.remove(); }

  /* ------------------------------------------------------------------ *
   * 取这一层的原始正文（和插件渲染时读的是同一份）
   * ------------------------------------------------------------------ */
  function rawOf(mes) {
    const id = Number(mes.getAttribute('mesid'));
    const m = liveCtx()?.chat?.[id];
    if (!m) return '';
    return String(m.extra?.display_text ?? m.mes ?? '');
  }

  /* ------------------------------------------------------------------ *
   * ④ 工具按钮：搬进酒馆原生的「⋯ 更多」容器
   *    有的主题/纯净阅读模式会把这个容器挪到别处（按钮就跑到左边去了）：
   *    搬完跟同一排的其它按钮比一下位置，离得太远就搬回原位，这个主题下不再搬。
   * ------------------------------------------------------------------ */
  function extraHolder(mes) {
    const bar = mes.querySelector('.mes_buttons');
    if (!bar) return null;
    return bar.querySelector('.extraMesButtons')
      || bar.querySelector('[class*="extraMes"]')
      || bar.querySelector('[class*="mes_extra"]');
  }

  /** 这排按钮里第一个有位置的（除了我们自己的），当作“应该在的位置” */
  function anchorRect(bar, btn) {
    for (const el of bar.children) {
      if (el === btn) continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.height) return r;
    }
    const r = bar.getBoundingClientRect();
    return r.width && r.height ? r : null;
  }

  function placeTool(mes) {
    if (!OPTIONS.tools.enabled) return;
    const btn = mes.querySelector('[data-sttts-tools]');
    if (!btn) return;
    const bar = mes.querySelector('.mes_buttons');
    if (!bar) return;
    // 这个主题里已经判定过“搬过去会跑偏”：留在原位，别来回搬
    if (mes.dataset.stipnKeep === '1') {
      if (btn.parentElement !== bar) { btn.classList.remove('stipn-in-extra'); bar.prepend(btn); }
      return;
    }
    const holder = extraHolder(mes);
    if (!holder) return;                                        // 这个酒馆没有「更多」容器：先留在原位
    if (btn.parentElement !== holder) {
      holder.prepend(btn);
      log('工具按钮已搬进「更多」', mes.getAttribute('mesid'));
    }
    btn.classList.add('stipn-in-extra');
    // 跟同一排的按钮比位置：离太远（被容器带到左边/楼上楼下）就搬回原位
    const b = btn.getBoundingClientRect(), a = anchorRect(bar, btn);
    if (b.width && a) {
      const dx = Math.abs((b.left + b.right) / 2 - (a.left + a.right) / 2);
      const dy = Math.abs((b.top + b.bottom) / 2 - (a.top + a.bottom) / 2);
      if (dx > 120 || dy > 80) {
        btn.classList.remove('stipn-in-extra');
        bar.prepend(btn);
        mes.dataset.stipnKeep = '1';
        log('「更多」容器把按钮带偏了（dx=' + Math.round(dx) + ' dy=' + Math.round(dy) + '），改回原位');
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * ④-2 菜单里屏蔽「生图 / 配图」
   *      菜单是插件点在按钮上现画的（host-tools.js 的 show()），
   *      我们改不到它的行，只能在它插进 body 的那一刻把那一行摘掉。
   * ------------------------------------------------------------------ */
  const HIDE_ITEMS = [/生图/, /配图/];

  function cleanMenu(menu) {
    if (OPTIONS.tools.hideDrawInMenu === false) return;      // 和「收进更多」互不影响
    for (const item of menu.querySelectorAll('button[role="menuitem"]')) {
      const label = (item.textContent || '').trim();
      if (!label) continue;
      if (HIDE_ITEMS.some(re => re.test(label))) {
        item.remove();
        log('菜单里摘掉：', label);
      }
    }
  }

  /** 菜单是直接挂在 body 上的：盯着 body 新增的节点就够了（开关在 cleanMenu 里现判，随时改都生效） */
  function watchMenus() {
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

  /* ------------------------------------------------------------------ *
   * ④-3 隐藏楼层：允许配音，并把声波显示回来
   *
   * 插件为什么拦（五处都把 is_system 当成“不是活着的回复”，所以拆一处没用）：
   *   host-pictures.js:928  voiceMessage() 直接 throw「这层楼不是角色的回复」
   *   host-pictures.js:329  planReply()    静默 return 0（不报错，什么都不做）
   *   core/reply-revision.js:11  事务校验每次都重新判 is_system，写回前就中止
   *   host-pictures.js:454 / index.js:82   自动配音、提前挑音色时静默跳过
   *   index.js:908-912  两个格式化钩子见到 meta.isSystem 就原样返回 →
   *                     隐藏楼层从来不渲染声波，标签以 <i-tts>…</i-tts> 原文显示
   *
   * 这个动作要改写正文并 saveChat()，所以“只改内存不落盘”做不到：插件自己会存。
   * 做法：点配音时把标记临时改成“未隐藏”，写完保存后立刻改回再存一次；
   *      中途关页面靠 localStorage 里的恢复记录，下次打开补存。
   * 显示则用一次同步的“假渲染”：改标记 → updateMessageBlock（同步、不存盘）
   *      → 立刻改回。中间没有 await，模型和聊天文件都看不到。
   * ------------------------------------------------------------------ */
  const HIDDEN_KEY = 'stipn.hiddenVoice';
  const HIDDEN_ACK = 'stipn.hiddenVoiceAck';
  const HIDDEN_ITEMS = [/生成语音/, /标注台词/];
  const HIDDEN_END = /整楼语音未完成|已准备 \d+ 句语音|这层的语音已就绪|这层台词还没有配置音色|未匹配到正文台词|这层楼里没有找到台词|这层还没有可配音的台词|楼层内容已变化|已写入并保存正文|配好了 \d+ 句台词/;
  const HIDDEN_FAIL = /这层楼不是角色的回复|楼层内容已变化|没有找到台词|没有可配音|请先到「存储空间」|配音没有开|这层楼不是角色/;
  const hiddenDrawn = new Map();
  let lastMesid = -1, unhideJob = null, unhideTimer = 0;

  const hiddenOn = () => OPTIONS.hiddenVoice?.enabled !== false;
  const chatIdNow = c => String(c?.getCurrentChatId?.() ?? c?.chatId ?? '');
  const hasVoiceTags = id => /<(?:i-tts|tts)(?=[\s/>])/i.test(String(liveCtx()?.chat?.[id]?.mes ?? ''));

  function recGet() { try { return JSON.parse(top.localStorage.getItem(HIDDEN_KEY) || 'null'); } catch { return null; } }
  function recSet(v) {
    try { v ? top.localStorage.setItem(HIDDEN_KEY, JSON.stringify(v)) : top.localStorage.removeItem(HIDDEN_KEY); } catch { /* 无痕模式 */ }
  }

  /** 第一次先说明一次：这一步会往正文里写字，而且会临时动到隐藏标记 */
  const acked = () => { try { return top.localStorage.getItem(HIDDEN_ACK) === '1'; } catch { return false; } };
  function ackOnce() { try { top.localStorage.setItem(HIDDEN_ACK, '1'); } catch { /* 忽略 */ } }
  function askUnhideOnce() {
    if (acked()) return Promise.resolve(true);
    return askDialog({
      title: '隐藏楼配音',
      text: '这层楼是隐藏的，酒馆不会把它发给模型。\n\n'
        + '配音要往正文里写台词标签，插件对隐藏楼一律拒绝，所以这次会先临时取消隐藏，写完保存后立刻改回。\n\n'
        + '万一中途关掉页面，下次打开会自动改回隐藏。',
      ok: '继续',
    }).then(ok => { if (ok) ackOnce(); return ok; });
  }

  /** 和面板同风格的确认框（不用浏览器默认那种） */
  function askDialog({title = '', text = '', ok = '确定', cancel = '取消'}) {
    return new Promise(resolve => {
      try { panelCSS(); } catch { /* 忽略 */ }
      const box = doc.createElement('div');
      box.className = 'stipn-mask';
      box.style.zIndex = '2147483300';
      const card = doc.createElement('div');
      card.className = 'stipn-card';
      card.style.maxWidth = '360px';
      card.innerHTML = '<div class="stipn-head"><span></span><button type="button" data-x aria-label="关闭">×</button></div>'
        + '<div class="stipn-body"><p data-text style="margin:0;white-space:pre-wrap;line-height:1.65"></p></div>'
        + '<div class="stipn-foot"><button type="button" data-cancel></button><button type="button" data-ok></button></div>';
      card.querySelector('.stipn-head span').textContent = title;
      card.querySelector('[data-text]').textContent = text;
      card.querySelector('[data-cancel]').textContent = cancel;
      card.querySelector('[data-ok]').textContent = ok;
      box.append(card);
      doc.body.append(box);
      try { applyPanelColors(box); } catch { /* 忽略 */ }
      const done = value => { box.remove(); resolve(value); };
      card.querySelector('[data-ok]').addEventListener('click', () => done(true));
      card.querySelector('[data-cancel]').addEventListener('click', () => done(false));
      card.querySelector('[data-x]').addEventListener('click', () => done(false));
      box.addEventListener('click', e => { if (e.target === box) done(false); });
    });
  }

  /** 点「整楼生成语音 / 重新标注台词」之前：把这层楼的隐藏标记临时摘掉 */
  function beginUnhide(id) {
    const c = liveCtx(), m = c?.chat?.[id];
    if (!m || !m.is_system) return true;            // 本来就没隐藏：插件自己会跑
    if (unhideJob) return true;                     // 已经有一单在跑
    if (OPTIONS.hiddenVoice?.write === false) return false;
    m.is_system = false;
    unhideJob = {id, chat: chatIdNow(c), body: String(m.mes ?? ''), since: Date.now(), changed: 0, msg: m, requested: false};
    recSet({chat: unhideJob.chat, id, at: Date.now()});
    try { top.toastr?.info?.('这层楼是隐藏的：先临时取消隐藏，配音写完会自己改回', '小手机·补丁', {timeOut: 5000}); } catch { /* 忽略 */ }
    clearInterval(unhideTimer);
    unhideTimer = top.setInterval(tickUnhide, 250);
    return true;
  }

  function tickUnhide() {
    const job = unhideJob;
    if (!job) return;
    const c = liveCtx();
    if (chatIdNow(c) !== job.chat) return void endUnhide(false, true);   // 换聊天了：内存改回，记录留着
    const m = c.chat?.[job.id];
    if (!m) return void endUnhide(false, true);
    // 配音请求还没发出去之前，被别人的重画/save 改回隐藏：再摘一次（不是我们想收尾）
    if (m.is_system && !job.requested && Date.now() - job.since < 8000) { m.is_system = false; return; }
    if (m.is_system) return void endUnhide(false);                      // 已经是隐藏了
    const body = String(m.mes ?? '');
    if (body !== job.body) { job.body = body; job.changed = Date.now(); job.msg = m; }
    if (job.changed && Date.now() - job.changed > 1200) return void endUnhide(true);   // 写完且稳住了
    if (Date.now() - job.since > 90000) endUnhide(true);                // 兜底：不可能一直不隐藏
  }

  /** save：要不要再存一次（把楼层改回隐藏）；keep：换聊天时把恢复记录留着 */
  async function endUnhide(save, keep = false) {
    const job = unhideJob;
    if (!job) return;
    unhideJob = null;
    clearInterval(unhideTimer); unhideTimer = 0;
    const c = liveCtx();
    const m = (chatIdNow(c) === job.chat ? c.chat?.[job.id] : null) || job.msg;
    try { if (m && !m.is_system) m.is_system = true; } catch { /* 忽略 */ }
    if (keep) return;
    if (!save) return void recSet(null);
    try { await c?.saveChat?.(); recSet(null); } catch { /* 群聊/临时聊天存不了：记录留着，下次打开再补 */ }
  }

  /** 上次没来得及改回隐藏：打开页面、切回这个聊天时补上 */
  async function recoverHidden() {
    const r = recGet();
    if (!r || !r.chat) return;
    const c = liveCtx();
    if (!c || chatIdNow(c) !== String(r.chat)) return;      // 不是那个聊天：先留着记录
    const m = c.chat?.[r.id];
    if (!m) return void recSet(null);
    if (m.is_system) return void recSet(null);
    m.is_system = true;
    try {
      await c.saveChat?.();
      recSet(null);
      try { top.toastr?.info?.('上次给隐藏楼层配音时没来得及改回，已经补上了', '小手机·补丁', {timeOut: 6000}); } catch { /* 忽略 */ }
    } catch { /* 存不了就留着记录 */ }
  }

  /** 隐藏楼层也要有波：同步地“当作没隐藏”重画一次（没有 await，不存盘） */
  const HIDDEN_TAG = /<(?:i-tts|tts|sfx|ambience|bgm)(?=[\s/>])/i;
  function drawHidden(mes) {
    if (!hiddenOn() || OPTIONS.hiddenVoice?.render === false) return;
    if (mes.querySelector('.edit_textarea,#curEditTextarea')) return;    // 正在编辑，不动
    const box = mes.querySelector('.mes_text');
    if (!box) return;
    // 只有“标签还裸露在正文里”才需要重画：画出来以后 textContent 里就没有 <tts>/<sfx> 了
    if (!HIDDEN_TAG.test(box.textContent || '')) return;
    const id = Number(mes.getAttribute('mesid'));
    const c = liveCtx(), m = c?.chat?.[id];
    if (!m?.is_system) return;
    const raw = rawOf(mes);
    if (!HIDDEN_TAG.test(raw)) return;
    const last = hiddenDrawn.get(id);
    if (last && last.raw === raw && Date.now() - last.at < 800) return;  // 别和插件自己的重画打架
    hiddenDrawn.set(id, {raw, at: Date.now()});
    m.is_system = false;
    try { c.updateMessageBlock?.(id, m); } catch { /* 忽略 */ }
    finally { try { m.is_system = true; } catch { /* 忽略 */ } }
  }

  /** 插件说完了（成功或失败）就把隐藏标记收回去，别一直挂着 */
  function watchNotices() {
    const t = top.toastr;
    if (!t || typeof t.info !== 'function' || t.info.__stipnWatch) return;
    const original = t.info.bind(t);
    const patched = (message, ...rest) => {
      try {
        const text = String(message ?? '');
        if (unhideJob) {
          if (HIDDEN_END.test(text)) setTimeout(() => endUnhide(true), 900);
          // 插件报错了：顺手把“这一刻的标记状态”告诉用户，方便判断到底是哪一步没过
          else if (HIDDEN_FAIL.test(text)) setTimeout(() => diagnoseHiddenFail(), 400);
        }
      } catch { /* 忽略 */ }
      return original(message, ...rest);
    };
    patched.__stipnWatch = true;
    try {
      t.info = patched;
      cleanups.push(() => { try { if (t.info === patched) t.info = original; } catch { /* 忽略 */ } });
    } catch { /* 忽略 */ }
  }

  /** 插件在配音时报错：把当时的标记状态说出来，别让人猜 */
  function diagnoseHiddenFail() {
    try {
      const job = unhideJob;
      const m = job ? liveCtx()?.chat?.[job.id] : null;
      const state = m ? (m.is_system ? '还是隐藏' : '已取消隐藏') : '拿不到这层楼';
      top.toastr?.warning?.(`补丁诊断：这层楼现在${state}`
        + (job ? `，请求${job.requested ? '已发出' : '没发出'}` : '，没有进行中的任务'),
        '小手机·补丁', {timeOut: 8000});
    } catch { /* 忽略 */ }
  }

  function installHiddenVoice() {
    if (!hiddenOn()) return;
    let replayItem = null;                 // 我们自己重新点的那一下：放行，不再拦
    const remember = event => {
      const mes = event.target?.closest?.('.mes[mesid]');
      if (mes) lastMesid = Number(mes.getAttribute('mesid'));
    };
    /** 先吞掉这一下，再替用户点一次：这样“临时取消隐藏”一定在插件读之前生效 */
    const replay = item => {
      if (!item.isConnected) {
        try { top.toastr?.info?.('菜单已经关掉了，请再点一次', '小手机·补丁'); } catch { /* 忽略 */ }
        return;
      }
      replayItem = item;
      item.click();
    };
    // 菜单项自己的 click 监听在按钮上（冒泡），document 捕获比它早一步
    const onClick = event => {
      const item = event.target?.closest?.('.sttts-context-menu button[role="menuitem"]');
      if (!item) return;
      if (replayItem === item) { replayItem = null; return; }        // 我们放行的第二次点击
      if (!HIDDEN_ITEMS.some(re => re.test((item.textContent || '').trim()))) return;
      const id = lastMesid, m = liveCtx()?.chat?.[id];
      if (!Number.isFinite(id) || id < 0 || !m?.is_system) return;
      // 这层已经有台词标签时，「整楼生成语音」只合成、不改正文，根本不需要动隐藏标记
      if (/生成语音/.test((item.textContent || '').trim()) && hasVoiceTags(id)) return;
      // 面板里把「临时取消隐藏」关了：说一句，别让人以为按钮坏了
      if (OPTIONS.hiddenVoice?.write === false) {
        try { top.toastr?.info?.('这层楼是隐藏的：配音需要先在面板打开「临时取消隐藏」', '小手机·补丁', {timeOut: 6000}); } catch { /* 忽略 */ }
        event.preventDefault(); event.stopImmediatePropagation();
        return;
      }
      // 收下这次点击，自己决定什么时候继续
      event.preventDefault(); event.stopImmediatePropagation();
      const go = () => { beginUnhide(id); replay(item); };
      if (acked()) go();
      else askUnhideOnce().then(ok => { if (ok) go(); });
    };
    // 页面要关了：先把标记改回内存里（存不上就靠下次打开时的恢复记录）
    const onHide = () => {
      const job = unhideJob;
      if (!job) return;
      unhideJob = null;
      clearInterval(unhideTimer); unhideTimer = 0;
      try { if (job.msg && !job.msg.is_system) job.msg.is_system = true; } catch { /* 忽略 */ }
    };
    doc.addEventListener('pointerdown', remember, true);
    doc.addEventListener('click', onClick, true);
    top.addEventListener('pagehide', onHide);
    cleanups.push(() => {
      doc.removeEventListener('pointerdown', remember, true);
      doc.removeEventListener('click', onClick, true);
      top.removeEventListener('pagehide', onHide);
      clearInterval(unhideTimer); unhideTimer = 0;
      if (unhideJob) endUnhide(true);
    });
    watchNotices();
    const es = ctx?.eventSource, et = ctx?.eventTypes;
    if (es && et?.CHAT_CHANGED) {
      const fn = () => { recoverHidden(); };
      try { es.on(et.CHAT_CHANGED, fn); cleanups.push(() => es.removeListener(et.CHAT_CHANGED, fn)); } catch { /* 忽略 */ }
    }
    recoverHidden();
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
      菜单屏蔽: OPTIONS.tools.enabled && OPTIONS.tools.hideDrawInMenu,
      打开的菜单: doc.querySelectorAll('.sttts-context-menu').length,
      语音索引: proto ? '扩展自己的 protocol.js' : '内置简化判断',
      有语音的楼层: getVoicedFloors().length,
      隐藏层配音: OPTIONS.hiddenVoice?.enabled !== false,
      待恢复的隐藏: recGet(),
      额外音效包: !EXTRA_ON() ? '关' : packProtoDone ? '已接管（' + EXTRA_SOUNDS.length + ' 行）' : '没接管（插件正在用旧的音效库）',
    };
    console.info(TAG + ' 自检', info);
    if (top.toastr) top.toastr.info('v' + VERSION + ' · 楼层 ' + info.楼层数 + ' · 按钮 ' + info.插件工具按钮 + ' · 已搬 ' + info.已搬进更多 + ' · 音效包 ' + info.额外音效包, '小手机补丁', { timeOut: 8000 });
    return info;
  }

  /* ------------------------------------------------------------------ *
   * 一次处理：只处理“变过的那几层”，其余跳过（流式输出时最省）
   * ------------------------------------------------------------------ */
  const dirtyFloors = new Set();
  let needsFull = true;                       // 首次、切换聊天时整体过一遍

  const markFloor = id => { if (Number.isFinite(id)) dirtyFloors.add(id); };

  /** 一条 DOM 变动属于哪一层楼（我们自己造成的变动不算，免得自己触发自己） */
  function floorOfMutation(record) {
    try {
      const target = record.target;
      if (!target || target.nodeType !== 1) return null;
      if (target.closest('.sttts-utterance')) return null;      // 我们改的译文/声波
      for (const n of record.addedNodes || []) {
        // 我们刚搬进「更多」的那个按钮（插件新加的没有这个 class，不会被漏掉）
        if (n.nodeType === 1 && n.matches?.('[data-sttts-tools].stipn-in-extra')) return null;
      }
      return target.closest('.mes[mesid]');
    } catch { return null; }
  }

  function pass(force = false) {
    const chat = doc.querySelector('#chat');
    if (!chat) return;
    if (OPTIONS.publicApi !== false) installPublicApi();      // 扩展重新启用后会把它换回普通对象，这里补回来
    const full = force || needsFull;
    needsFull = false;
    const list = full
      ? chat.querySelectorAll('.mes[mesid]')
      : [...dirtyFloors].map(id => chat.querySelector(`.mes[mesid="${id}"]`)).filter(Boolean);
    dirtyFloors.clear();
    for (const mes of list) {
      try {
        placeTool(mes);
        if (mes.getAttribute('is_system') === 'true') drawHidden(mes);   // 隐藏楼层也要有波（同步假渲染）
        const hasLines = !!mes.querySelector('.sttts-utterance');
        const id = Number(mes.getAttribute('mesid'));
        if (hasLines && Number.isFinite(id) &&
            mes.querySelector('[data-sttts-state="ready"],[data-sttts-state="played"],[data-sttts-state="playing"],[data-sttts-state="paused"]')) readyFloors.add(id);
      } catch (e) { log('处理出错', e); }
    }
  }

  let timer = 0;
  /** 80ms 节流：一次批量里只跑一遍，流式输出时不会每帧都全量扫 */
  function queue() {
    if (timer) return;
    timer = setTimeout(() => { timer = 0; pass(); }, 80);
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
    // 楼层语音索引的失效时机（只置脏，下次查询时重建）+ DOM 那遍要不要全量
    for (const name of ['MESSAGE_RECEIVED', 'MESSAGE_EDITED', 'MESSAGE_SWIPED', 'MESSAGE_DELETED', 'CHAT_CHANGED']) {
      on(name, id => {
        if (OPTIONS.publicApi !== false) markVoiceDirty(id);
        if (name === 'CHAT_CHANGED' || name === 'MESSAGE_DELETED') needsFull = true;
        else markFloor(Number(id));
        queue();
      });
    }
    // 正文请求前留一份“插件的音效/配乐/台词规则”快照（发请求时 extensionPrompts 可能已被清掉）
    on('GENERATION_AFTER_COMMANDS', () => {
      if (OPTIONS.storyPrompt?.strip === false) return;
      try {
        const now = storyRuleTexts();
        if (now.length) ruleSnapshot = now;
      } catch { /* 忽略 */ }
    });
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

  /** 手机上没控制台：把抓到的内容贴在页面底部，带「只看重点」「复制」「关闭」 */
  function showCatch(text, alt) {
    try {
      let box = doc.getElementById('stipn-catch');
      if (box && typeof box.__paint !== 'function') { box.remove(); box = null; }   // 旧版留下的框重建成新版
      if (!box) {
        box = doc.createElement('div');
        box.id = 'stipn-catch';
        box.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;max-height:64vh;height:64vh;display:flex;flex-direction:column;background:#12121a;color:#e8e8ef;border:1px solid #4a4a5e;border-radius:10px;padding:10px;z-index:2147483000;box-shadow:0 8px 30px rgba(0,0,0,.5)';
        const bar = doc.createElement('div');
        bar.style.cssText = 'flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;font:13px/1.4 system-ui,sans-serif;color:#a9a9bd';
        const title = doc.createElement('span');
        title.textContent = '抓到的配音请求 / 返回 · v' + VERSION;
        title.style.cssText = 'flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
        const actions = doc.createElement('span');
        actions.style.cssText = 'flex:0 0 auto;display:flex;gap:6px';
        const btnStyle = 'font:13px system-ui;padding:4px 10px;border-radius:8px;border:1px solid #5a5a72;background:#22222e;color:#e8e8ef';
        const toggle = doc.createElement('button');
        toggle.type = 'button';
        toggle.setAttribute('data-toggle', '');
        toggle.textContent = '只看重点';
        toggle.style.cssText = btnStyle;
        toggle.addEventListener('click', () => {
          box.__only = !box.__only;
          toggle.textContent = box.__only ? '看全部' : '只看重点';
          paint();
        });
        const copy = doc.createElement('button');
        copy.type = 'button';
        copy.textContent = '复制';
        copy.style.cssText = btnStyle;
        // 不想再看到这个框：就在框上一下关掉「抓配音请求」，不用回去翻面板
        const stopCapture = doc.createElement('button');
        stopCapture.type = 'button';
        stopCapture.setAttribute('data-stop', '');
        stopCapture.textContent = '关掉抓取';
        stopCapture.title = '关掉「抓配音请求」，以后不再弹这个框（要用时去 其他 → 抓配音请求 再打开）';
        stopCapture.style.cssText = btnStyle;
        stopCapture.addEventListener('click', () => {
          OPTIONS.captureVoice = false;
          try { savePanel(); } catch { /* 面板还没准备好 */ }
          try { refreshFetchHook(); } catch { /* 忽略 */ }
          closeCatch();
          try { top.toastr?.info?.('已关掉「抓配音请求」，以后不会再弹这个框；要用时去 其他 → 抓配音请求 打开', '小手机·补丁', {timeOut: 6000}); } catch { /* 忽略 */ }
        });
        const close = doc.createElement('button');
        close.type = 'button';
        close.textContent = '关闭';
        close.style.cssText = btnStyle;
        const body = doc.createElement('div');
        body.setAttribute('data-body', '');
        body.style.cssText = 'flex:1 1 auto;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;white-space:pre-wrap;word-break:break-word;font:12px/1.55 Consolas,monospace;-webkit-user-select:text;user-select:text';
        function paint() {
          const useAlt = box.__only && box.__alt;
          body.textContent = useAlt ? box.__alt : box.__text;
          toggle.style.display = box.__alt ? '' : 'none';
        }
        copy.addEventListener('click', async () => {
          copy.textContent = await copyPlain(body.textContent || '') ? '已复制' : '长按选中复制';
          setTimeout(() => { copy.textContent = '复制'; }, 1600);
        });
        close.addEventListener('click', () => box.remove());
        actions.append(toggle, copy, stopCapture, close);
        bar.append(title, actions);
        box.append(bar, body);
        box.__paint = paint;
        doc.body.append(box);
      }
      box.__text = text;
      box.__alt = alt || '';
      if (!box.__alt) {
        box.__only = false;
        const t = box.querySelector('[data-toggle]');
        if (t) t.textContent = '只看重点';
      }
      box.__paint();
    } catch { /* 忽略 */ }
  }

  /**
   * 这次配音是哪一层：只有“点在这层楼的工具按钮 / 菜单上”才算点过，
   * 别的地方点一下（看正文、翻楼、点别层）不再算数 —— 以前那样会认错楼层。
   * 自动配音（没点按钮）、或者点过的那层正文没变，就退回到“哪层楼的正文变了”。
   */
  let voiceTarget = -1;
  let voiceTargetAt = 0;         // 什么时候点的：隔太久就不再信它
  let voiceChatId = '';          // 上次记楼层时的聊天：换了聊天要作废
  let extrasTarget = null;
  /** 取聊天；换了聊天就把上次记的楼层作废（不然会往上一段聊天的楼层写） */
  function chatNow() {
    try {
      const c = liveCtx();
      const id = String(c?.chatId ?? '');
      if (id !== voiceChatId) { voiceChatId = id; voiceTarget = -1; voiceTargetAt = 0; }
      return c?.chat || [];
    } catch { return []; }
  }
  function installFloorWatch() {
    try {
      if (doc.__stipnFloorWatch) return;
      doc.__stipnFloorWatch = true;
      doc.addEventListener('pointerdown', e => {
        const hit = e.target?.closest?.('[data-sttts-tools], .sttts-context-menu');
        const mes = hit?.closest?.('.mes[mesid]');
        if (!mes) return;                                   // 点正文、点别处：不记楼层
        const id = Number(mes.getAttribute('mesid'));
        if (Number.isFinite(id) && id >= 0) {
          voiceTarget = id;
          voiceTargetAt = Date.now();
          // 连“这是哪个聊天”一起记下：请求时对不上才作废（否则换聊天会把刚点的那层清掉）
          try { voiceChatId = String(liveCtx()?.chatId ?? ''); } catch { /* 忽略 */ }
        }
      }, true);
      cleanups.push(() => { try { delete doc.__stipnFloorWatch; } catch { /* 忽略 */ } });
    } catch { /* 忽略 */ }
  }
  /** 请求发出去的那一刻，把各层楼现在的正文拍下来；回来时哪里变了就是哪里写完了 */
  function noteVoiceTarget() {
    try {
      const chat = chatNow();
      const isReply = i => !!chat[i] && !chat[i].is_user && !chat[i].is_system;
      const fresh = Date.now() - voiceTargetAt < 120000;     // 两分钟内点的那一层才认
      const t = fresh && Number.isFinite(voiceTarget) && isReply(voiceTarget) ? voiceTarget : -1;
      extrasTarget = {floor: t, all: chat.map(m => String(m?.mes ?? ''))};
    } catch { extrasTarget = null; }
  }

  /** 请求体拆成一条条消息（解成正常文字，不显示转义） */
  function bodyParts(body) {
    const raw = String(body ?? '');
    try {
      const json = JSON.parse(raw);
      if (Array.isArray(json?.messages)) {
        return json.messages.map((m, i) => ({
          no: i + 1,
          role: m?.role || '?',
          content: typeof m?.content === 'string' ? m.content : JSON.stringify(m?.content ?? ''),
        }));
      }
      if (typeof json?.prompt === 'string') return [{no: 1, role: 'prompt', content: json.prompt}];
    } catch { /* 不是 JSON：原样给 */ }
    return [{no: 1, role: 'raw', content: raw}];
  }

  /** 一条太长时单独截断（不能整段截，否则最后那条补丁加的规则永远看不见） */
  const MAX_ONE = 20000;
  const clipOne = t => t.length > MAX_ONE
    ? t.slice(0, MAX_ONE) + `\n……（本条还有 ${t.length - MAX_ONE} 字，已省略）`
    : t;
  const FOCUS_TEST = /<sfx>|<ambience>|<bgm>|⇒|另外两件事/;
  const isRulesMsg = t => t.includes('【另外两件事');

  /** 把请求里**全部**提示词按顺序排成可读的样子（抓包用，不整体截断） */
  function formatBody(body) {
    const list = bodyParts(body);
    const total = list.reduce((n, p) => n + p.content.length, 0);
    const out = [`【提示词总览】共 ${list.length} 条，合计 ${total} 字`];
    list.forEach(p => {
      const flags = [];
      if (isRulesMsg(p.content)) flags.push('★补丁加的规则');
      else if (FOCUS_TEST.test(p.content)) flags.push('含音效/配乐/台词');
      out.push(`${p.no}. ${p.role}  ${p.content.length} 字${flags.length ? '   ← ' + flags.join(' ') : ''}`);
    });
    out.push('', '【全部提示词】');
    list.forEach(p => {
      out.push(`===== ${p.no}. ${p.role}（${p.content.length} 字）=====`, clipOne(p.content), '');
    });
    return out.join('\n');
  }

  /** 只看重点：只留跟音效 / 配乐 / 台词有关的那几条 */
  function focusBody(body) {
    const list = bodyParts(body).filter(p => FOCUS_TEST.test(p.content));
    if (!list.length) return '这次请求里没有任何音效 / 配乐 / 台词相关的消息。';
    return list.map(p => `===== ${p.no}. ${p.role}（${p.content.length} 字）=====\n${clipOne(p.content)}`).join('\n\n');
  }

  /** 一个请求是不是“回复后单独配音”（提示词里带 ⇒ 的那次） */
  const isVoicing = (url, body) => !!body && /chat-completions|completions|generate/.test(url) && String(body).includes('⇒');

  /** 把「抓配音请求」已经贴在页面底部的那个黑框收掉（关开关、停用补丁时用） */
  function closeCatch() {
    try { doc.getElementById('stipn-catch')?.remove(); } catch { /* 忽略 */ }
    extrasTrace = [];
  }

  /* fetch 包装：正文请求去掉插件的标签规则 + ⑦ 手动配音补音效/配歌，用同一层，别套两次 */
  let originalFetch = null;
  /** 把补丁自己包的那层摘掉（热更新/停用时调用） */
  function unwrapFetch(w) {
    try {
      if (typeof w.fetch === 'function' && w.fetch.__stipnCapture && w.fetch.__stipnOrig) w.fetch = w.fetch.__stipnOrig;
    } catch { /* 忽略 */ }
  }
  function installFetchHook() {
    const w = top;
    const wantExtras = OPTIONS.voiceExtras?.sounds !== false || OPTIONS.voiceExtras?.bgm !== false;
    const wantStrip = OPTIONS.storyPrompt?.strip !== false;
    unwrapFetch(w);
    if (!OPTIONS.captureVoice && !wantExtras && !wantStrip) return;
    if (typeof w.fetch !== 'function' || w.fetch.__stipnCapture) return;
    originalFetch = w.fetch;
    const original = w.fetch;
    const wrapped = async function (input, init) {
      const url = String(typeof input === 'string' ? input : input?.url || '');
      // ⑩ 额外音效包：自带包 pack.json 的返回里并进 pjy 的行；插件取 pjyNNNN.mp3 时改从 CDN 拿
      if (EXTRA_ON()) {
        try {
          if (PACK_JSON_URL.test(url)) return await mergePackJson(original, this, input, init);
          const hit = EXTRA_AUDIO_URL.exec(url);
          if (hit) {
            const res = await extraAudio(hit[1], original, this);
            if (res) return res;
          }
        } catch (e) { warn('额外音效包', e); }
      }
      const voicing = isVoicing(url, init?.body);
      if (voicing) noteVoiceTarget();   // 请求发出的这一刻拍下各层正文
      if (voicing && unhideJob) unhideJob.requested = true;   // 请求真的发出去了，之后就不再强行保持未隐藏
      let sent = init;
      let addedRules = '';
      let addedNote = '';
      if (voicing && wantExtras) {
        // 只在这一次配音请求上补「音效 / 配乐」两段规则
        try {
          const rules = extrasRules(await soundNames());
          const body = rules ? injectExtras(init.body, rules) : null;
          if (body) {
            sent = {...init, body, headers: withLength(init?.headers, body)};
            addedRules = rules;
          } else {
            addedNote = rules ? '请求体解不开，规则没加进去' : '开关或楼层状态决定不补';
          }
          if (!addedNote) addedNote = extrasNote;
        } catch { addedNote = '补规则时出错'; /* 补不上就按原样发 */ }
        if (!addedRules && !addedNote) addedNote = extrasNote;
      } else if (!voicing && wantStrip) {
        // 正文请求：把插件的音效/配乐/台词规则拿掉，标签一律留到手动那一次
        try {
          const body = stripStoryRules(init?.body);
          if (body) sent = {...init, body, headers: withLength(init?.headers, body)};
        } catch { /* 拿不掉就按原样发 */ }
      }
      let response;
      try { response = await original.call(this, input, sent); }
      catch (e) { throw e; }
      try {
        if (voicing) {
          response.clone().text().then(text => {
            const answer = readAnswer(text);
            if (!answer.trim()) return;
            if (OPTIONS.captureVoice) {
              // 用真正发出去的那份 body（含补丁刚加的音效/配乐规则），不是原始 body
              const sentBody = sent?.body ?? init?.body;
              const rulesBlock = addedRules || '（这次没补规则，原因：' + (addedNote || extrasNote || '未知') + '）';
              const report = '【① 补丁这次加进去的规则】\n' + rulesBlock
                + '\n\n' + formatBody(sentBody)
                + '\n\n【模型返回】\n' + answer;
              const focus = '【补丁这次加进去的规则】\n' + rulesBlock
                + '\n\n【请求里跟音效/配乐有关的消息】\n' + focusBody(sentBody)
                + '\n\n【模型返回】\n' + answer;
              w.__stipnLastVoice = report;
              console.info(TAG + '\n' + report);
              showCatch(report, focus);
            }
            maybeExtras(answer);
          }).catch(e => { warn('读取配音返回', e, {toast: true}); });
        }
      } catch { /* 忽略 */ }
      return response;
    };
    wrapped.__stipnCapture = true;
    wrapped.__stipnOrig = original;      // 记着自己这层的原始 fetch，下次能干净地拆掉
    w.fetch = wrapped;
  }

  /* ------------------------------------------------------------------ *
   * ⑩ 额外音效包（pjy）：并进插件的自带音效包，音频放在补丁仓库里
   *    插件只认自带文件夹里的 .mp3 行，音频是它自己照「文件名」取的，
   *    所以这里做两件事：
   *      ① 截 sounds/pack.json 的返回，把 EXTRA_SOUNDS 的行并进去
   *         （file 用 pjyNNNN.mp3 这个名字，插件按名字取文件）
   *      ② 插件来取 pjyNNNN.mp3 时，改从 CDN 拿真正的文件
   *         （ogg / wav 都行：解码看内容不看后缀）
   *    结果：手机上不用手动导入，也不占存储，播到哪个才下哪个。
   * ------------------------------------------------------------------ */
  const EXTRA_SOUNDS = [
    {i:'pjy0001',n:'暴雪',t:'a',f:'pjy0001.mp3',b:2501533},
    {i:'pjy0002',n:'炒菜',t:'a',f:'pjy0002.mp3',b:146751},
    {i:'pjy0003',n:'虫鸣',t:'a',f:'pjy0003.mp3',b:2024590},
    {i:'pjy0004',n:'打字',t:'a',f:'pjy0004.mp3',b:33276},
    {i:'pjy0005',n:'地铁',t:'a',f:'pjy0005.mp3',b:1152779},
    {i:'pjy0006',n:'房间',t:'a',f:'pjy0006.mp3',b:2013825},
    {i:'pjy0007',n:'飞机',t:'a',f:'pjy0007.mp3',b:1455954},
    {i:'pjy0008',n:'钢琴',t:'a',f:'pjy0008.mp3',b:1726032},
    {i:'pjy0009',n:'公园',t:'a',f:'pjy0009.mp3',b:3456220},
    {i:'pjy0010',n:'海浪',t:'a',f:'pjy0010.mp3',b:1980756},
    {i:'pjy0011',n:'火车',t:'a',f:'pjy0011.mp3',b:2032583},
    {i:'pjy0012',n:'酒吧',t:'a',f:'pjy0012.mp3',b:2006833},
    {i:'pjy0013',n:'咖啡厅',t:'a',f:'pjy0013.mp3',b:3021475},
    {i:'pjy0014',n:'口交吮吸',t:'a',f:'pjy0014.ogg',b:328943},
    {i:'pjy0015',n:'口交吮吸',t:'a',f:'pjy0015.ogg',b:327672},
    {i:'pjy0016',n:'口交吮吸',t:'a',f:'pjy0016.ogg',b:341410},
    {i:'pjy0017',n:'狂风',t:'a',f:'pjy0017.mp3',b:2016808},
    {i:'pjy0018',n:'淋浴',t:'a',f:'pjy0018.mp3',b:168551},
    {i:'pjy0019',n:'鸟鸣',t:'a',f:'pjy0019.mp3',b:5263168},
    {i:'pjy0020',n:'瀑布',t:'a',f:'pjy0020.ogg',b:1401663},
    {i:'pjy0021',n:'奇幻抽插',t:'a',f:'pjy0021.ogg',b:162697},
    {i:'pjy0022',n:'奇幻抽插',t:'a',f:'pjy0022.ogg',b:222075},
    {i:'pjy0023',n:'奇幻抽插',t:'a',f:'pjy0023.ogg',b:264377},
    {i:'pjy0024',n:'奇幻抽插',t:'a',f:'pjy0024.ogg',b:292129},
    {i:'pjy0025',n:'汽车行驶',t:'a',f:'pjy0025.mp3',b:1450760},
    {i:'pjy0026',n:'人群',t:'a',f:'pjy0026.mp3',b:3022310},
    {i:'pjy0027',n:'肉感抽插',t:'a',f:'pjy0027.ogg',b:126825},
    {i:'pjy0028',n:'肉感抽插',t:'a',f:'pjy0028.ogg',b:177810},
    {i:'pjy0029',n:'肉感抽插',t:'a',f:'pjy0029.ogg',b:234749},
    {i:'pjy0030',n:'肉感抽插',t:'a',f:'pjy0030.ogg',b:291479},
    {i:'pjy0031',n:'森林起风',t:'a',f:'pjy0031.ogg',b:1899826},
    {i:'pjy0032',n:'森林清晨',t:'a',f:'pjy0032.ogg',b:1993520},
    {i:'pjy0033',n:'沙滩海浪',t:'a',f:'pjy0033.ogg',b:6418972},
    {i:'pjy0034',n:'商场',t:'a',f:'pjy0034.mp3',b:3005058},
    {i:'pjy0035',n:'舌头舔舐',t:'a',f:'pjy0035.ogg',b:350056},
    {i:'pjy0036',n:'深喉顶弄',t:'a',f:'pjy0036.ogg',b:236078},
    {i:'pjy0037',n:'湿滑打桩',t:'a',f:'pjy0037.ogg',b:218137},
    {i:'pjy0038',n:'湿滑打桩',t:'a',f:'pjy0038.ogg',b:297652},
    {i:'pjy0039',n:'湿滑打桩',t:'a',f:'pjy0039.ogg',b:322643},
    {i:'pjy0040',n:'湿滑打桩',t:'a',f:'pjy0040.ogg',b:350533},
    {i:'pjy0041',n:'湿润抽插',t:'a',f:'pjy0041.ogg',b:211441},
    {i:'pjy0042',n:'湿润抽插',t:'a',f:'pjy0042.ogg',b:280375},
    {i:'pjy0043',n:'湿润抽插',t:'a',f:'pjy0043.ogg',b:310171},
    {i:'pjy0044',n:'湿润抽插',t:'a',f:'pjy0044.ogg',b:334367},
    {i:'pjy0045',n:'时钟',t:'a',f:'pjy0045.mp3',b:31500},
    {i:'pjy0046',n:'市场',t:'a',f:'pjy0046.mp3',b:2787835},
    {i:'pjy0047',n:'室内打桩',t:'a',f:'pjy0047.ogg',b:250925},
    {i:'pjy0048',n:'室内打桩',t:'a',f:'pjy0048.ogg',b:303935},
    {i:'pjy0049',n:'室内打桩',t:'a',f:'pjy0049.ogg',b:314205},
    {i:'pjy0050',n:'室内打桩',t:'a',f:'pjy0050.ogg',b:329334},
    {i:'pjy0051',n:'手淫',t:'a',f:'pjy0051.ogg',b:333093},
    {i:'pjy0052',n:'手淫',t:'a',f:'pjy0052.ogg',b:329219},
    {i:'pjy0053',n:'手淫',t:'a',f:'pjy0053.ogg',b:255650},
    {i:'pjy0054',n:'体内晃动',t:'a',f:'pjy0054.ogg',b:200809},
    {i:'pjy0055',n:'体内精液流动',t:'a',f:'pjy0055.ogg',b:195042},
    {i:'pjy0056',n:'体内冒泡',t:'a',f:'pjy0056.ogg',b:190638},
    {i:'pjy0057',n:'体内子宫灌满',t:'a',f:'pjy0057.ogg',b:208813},
    {i:'pjy0058',n:'蛙鸣',t:'a',f:'pjy0058.mp3',b:5382475},
    {i:'pjy0059',n:'微风',t:'a',f:'pjy0059.mp3',b:1505955},
    {i:'pjy0060',n:'乡村傍晚',t:'a',f:'pjy0060.ogg',b:2902261},
    {i:'pjy0061',n:'校园',t:'a',f:'pjy0061.mp3',b:2392557},
    {i:'pjy0062',n:'心跳',t:'a',f:'pjy0062.ogg',b:68307},
    {i:'pjy0063',n:'心跳',t:'a',f:'pjy0063.ogg',b:79620},
    {i:'pjy0064',n:'心跳',t:'a',f:'pjy0064.ogg',b:91798},
    {i:'pjy0065',n:'悬疑',t:'a',f:'pjy0065.mp3',b:956024},
    {i:'pjy0066',n:'夜晚',t:'a',f:'pjy0066.mp3',b:1937458},
    {i:'pjy0067',n:'雨声',t:'a',f:'pjy0067.ogg',b:2346539},
    {i:'pjy0068',n:'雨声室内',t:'a',f:'pjy0068.ogg',b:1069246},
    {i:'pjy0069',n:'粘液蠕动',t:'a',f:'pjy0069.ogg',b:301440},
    {i:'pjy0070',n:'粘液吞噬',t:'a',f:'pjy0070.ogg',b:315318},
    {i:'pjy0071',n:'震动棒',t:'a',f:'pjy0071.ogg',b:153223},
    {i:'pjy0072',n:'震动棒',t:'a',f:'pjy0072.ogg',b:191114},
    {i:'pjy0073',n:'正常抽插',t:'a',f:'pjy0073.ogg',b:286279},
    {i:'pjy0074',n:'正常抽插',t:'a',f:'pjy0074.ogg',b:317550},
    {i:'pjy0075',n:'正常抽插',t:'a',f:'pjy0075.ogg',b:341494},
    {i:'pjy0076',n:'正常抽插',t:'a',f:'pjy0076.ogg',b:360037},
    {i:'pjy0077',n:'指交',t:'a',f:'pjy0077.ogg',b:400464},
    {i:'pjy0078',n:'指交',t:'a',f:'pjy0078.ogg',b:332274},
    {i:'pjy0079',n:'3档抽插',t:'s',f:'pjy0079.wav',b:5468444},
    {i:'pjy0080',n:'4档抽插',t:'s',f:'pjy0080.wav',b:5292044},
    {i:'pjy0081',n:'5档抽插',t:'s',f:'pjy0081.wav',b:5292044},
    {i:'pjy0082',n:'拔出厚实',t:'s',f:'pjy0082.ogg',b:18391},
    {i:'pjy0083',n:'拔出慢拉',t:'s',f:'pjy0083.ogg',b:19086},
    {i:'pjy0084',n:'插入厚实',t:'s',f:'pjy0084.ogg',b:15388},
    {i:'pjy0085',n:'插入湿润',t:'s',f:'pjy0085.ogg',b:14815},
    {i:'pjy0086',n:'抽插声',t:'s',f:'pjy0086.wav',b:882044},
    {i:'pjy0087',n:'刀剑',t:'s',f:'pjy0087.mp3',b:9935},
    {i:'pjy0088',n:'电梯',t:'s',f:'pjy0088.mp3',b:36015},
    {i:'pjy0089',n:'短信',t:'s',f:'pjy0089.mp3',b:22579},
    {i:'pjy0090',n:'房间开门',t:'s',f:'pjy0090.ogg',b:75355},
    {i:'pjy0091',n:'干呕剧烈',t:'s',f:'pjy0091.ogg',b:7774},
    {i:'pjy0092',n:'干呕轻柔',t:'s',f:'pjy0092.ogg',b:6898},
    {i:'pjy0093',n:'鼓掌',t:'s',f:'pjy0093.mp3',b:24707},
    {i:'pjy0094',n:'挂断',t:'s',f:'pjy0094.mp3',b:18020},
    {i:'pjy0095',n:'喝水日常',t:'s',f:'pjy0095.ogg',b:12795},
    {i:'pjy0096',n:'呼吸嗅闻',t:'s',f:'pjy0096.ogg',b:43236},
    {i:'pjy0097',n:'警笛',t:'s',f:'pjy0097.mp3',b:105919},
    {i:'pjy0098',n:'救护车',t:'s',f:'pjy0098.mp3',b:76989},
    {i:'pjy0099',n:'鸣笛',t:'s',f:'pjy0099.mp3',b:8825},
    {i:'pjy0100',n:'闹钟',t:'s',f:'pjy0100.mp3',b:50203},
    {i:'pjy0101',n:'拍照',t:'s',f:'pjy0101.mp3',b:8407},
    {i:'pjy0102',n:'亲吻轻吻',t:'s',f:'pjy0102.ogg',b:10605},
    {i:'pjy0103',n:'亲吻深吻',t:'s',f:'pjy0103.ogg',b:8188},
    {i:'pjy0104',n:'射精',t:'s',f:'pjy0104.ogg',b:10822},
    {i:'pjy0105',n:'射精',t:'s',f:'pjy0105.ogg',b:22273},
    {i:'pjy0106',n:'射精',t:'s',f:'pjy0106.ogg',b:45824},
    {i:'pjy0107',n:'深喉口爆',t:'s',f:'pjy0107.ogg',b:44500},
    {i:'pjy0108',n:'深喉呛咳',t:'s',f:'pjy0108.ogg',b:12700},
    {i:'pjy0109',n:'碎裂',t:'s',f:'pjy0109.mp3',b:23473},
    {i:'pjy0110',n:'舔舐单次',t:'s',f:'pjy0110.ogg',b:14724},
    {i:'pjy0111',n:'吞咽写实',t:'s',f:'pjy0111.ogg',b:9037},
    {i:'pjy0112',n:'吞咽粘稠',t:'s',f:'pjy0112.ogg',b:12527},
    {i:'pjy0113',n:'微信',t:'s',f:'pjy0113.mp3',b:22613},
    {i:'pjy0114',n:'笑声',t:'s',f:'pjy0114.mp3',b:12586},
    {i:'pjy0115',n:'衣物解皮带',t:'s',f:'pjy0115.ogg',b:10874},
    {i:'pjy0116',n:'衣物拉链',t:'s',f:'pjy0116.ogg',b:11987},
    {i:'pjy0117',n:'衣物首饰',t:'s',f:'pjy0117.ogg',b:17394},
    {i:'pjy0118',n:'衣物撕裂',t:'s',f:'pjy0118.ogg',b:9811},
    {i:'pjy0119',n:'粘液吸裹',t:'s',f:'pjy0119.ogg',b:39936},
    {i:'pjy0120',n:'粘液重压',t:'s',f:'pjy0120.ogg',b:38648},
    {i:'pjy0121',n:'震动',t:'s',f:'pjy0121.mp3',b:128779},
    {i:'pjy0122',n:'震动棒关机',t:'s',f:'pjy0122.ogg',b:26914},
    {i:'pjy0123',n:'震动棒开机',t:'s',f:'pjy0123.ogg',b:37469},
  ];
  const EXTRA_ON = () => OPTIONS.extraSounds !== false;
  const EXTRA_FILE = new Map(EXTRA_SOUNDS.map(s => [s.i, s]));
  const PACK_JSON_URL = /(?:^|\/)sounds\/pack\.json(?:[?#].*)?$/i;
  const EXTRA_AUDIO_URL = /\/sounds\/(pjy\d{4})\.mp3(?:[?#].*)?$/i;
  /** 音频从哪儿取（依次试，一条不通换下一条；都是这个仓库自己的文件） */
  const SOUND_HOSTS = [
    'https://cdn.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/sfx/',
    'https://fastly.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/sfx/',
    'https://gcore.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/sfx/',
    'https://cdn.statically.io/gh/cone97218-alt/stiphonie-patch/main/sfx/',
    'https://raw.githubusercontent.com/cone97218-alt/stiphonie-patch/main/sfx/',
  ];
  function soundHosts() {
    // 换源 / 测试用：localStorage 里塞一个地址就只走它
    try {
      const own = String(top.localStorage.getItem('stipn.soundBase') || '').trim();
      if (own) return [own.endsWith('/') ? own : own + '/'];
    } catch { /* 无痕模式 */ }
    return SOUND_HOSTS;
  }
  /** pack.json 里要并进去的行（形状和插件自带包一样；size 是给音效 App 显示体积用的） */
  const extraRows = () => EXTRA_SOUNDS.map(s => ({
    file: s.i + '.mp3', name: s.n, type: s.t === 'a' ? 'ambience' : 'sfx',
    layer: s.t === 'a' ? 'bed' : '', size: s.b || 0, seconds: 0,
  }));
  /** 把自带包的行加上我们的：插件下一次读 pack.json 就多出这些名字 */
  async function mergePackJson(run, self, input, init) {
    const res = await run.call(self, input, init);
    if (!res?.ok) return res;
    let copy;
    try { copy = res.clone(); } catch { return res; }
    try {
      const json = await res.json();
      if (json?.format !== 'st-iphonie-pack' || !Array.isArray(json.sounds)) return copy;
      const have = new Set(json.sounds.map(r => String(r?.file || '')));
      let added = 0;
      for (const row of extraRows()) if (!have.has(row.file)) { json.sounds.push(row); added++; }
      if (!added) return copy;
      return new Response(JSON.stringify(json), {status: 200, headers: {'content-type': 'application/json'}});
    } catch { return copy; }
  }
  /** 插件来取 pjyNNNN.mp3：改从 CDN 取真文件（返回 null = 不归这里管） */
  async function extraAudio(id, run, self) {
    const item = EXTRA_FILE.get(id);
    if (!item) return null;
    const hosts = soundHosts();
    for (const base of hosts) {
      try {
        const res = await run.call(self, base + item.f);
        if (res?.ok) return res;
      } catch { /* 这条线路不通，换下一条 */ }
    }
    throw Error('补丁音效包取不到「' + item.n + '」（' + hosts.length + ' 条线路都不通）');
  }
  /**
   * 造出和插件 packRows() 一模一样形状的行（id / url / mime / size 都要对得上），
   * 这样插件自己的 findSounds()、packSounds()、soundBlob() 直接就能用。
   */
  function extraPackRows(base) {
    return EXTRA_SOUNDS.map(s => {
      const type = s.t === 'a' ? 'ambience' : 'sfx';
      const layer = type === 'ambience' ? 'bed' : '';
      const file = s.i + '.mp3';
      return {
        name: s.n, type, layer, strength: '', source: 'pack', describe: '', seconds: 0,
        id: 'pack:' + file + '#' + s.n + '#' + layer,
        mime: 'audio/mpeg', size: s.b || 0, at: 0, credit: '',
        url: base ? new URL(file, base).href : '',
      };
    });
  }
  /**
   * 关键一步：插件是在它自己 enable() 的时候读 pack.json 的，通常比补丁脚本还早，
   * 所以光截 fetch 会赶不上（表现就是「还是 445 行 / 141 个名字」）。
   * 这里直接换掉 TTSBackend.prototype.packAll：不管读没读过、缓存没缓存，
   * 插件每次“列音效 / 取音频”都从这儿过，我们的行永远都在。
   */
  let packProtoDone = false;
  async function installPackRows() {
    if (packProtoDone) return true;
    if (!EXTRA_ON()) return false;
    try {
      const extBase = findExtensionBase();
      if (!extBase) return false;
      const mod = await import(extBase + 'core/backend.js');
      const proto = mod?.TTSBackend?.prototype;
      if (!proto || typeof proto.packAll !== 'function') return false;
      if (proto.__stipnPack) { packProtoDone = true; return true; }
      const orig = proto.packAll;
      proto.packAll = function (...args) {
        return orig.apply(this, args).then(rows => {
          try {
            const list = Array.isArray(rows) ? rows : [];
            const have = new Set(list.map(r => r.id));
            const add = extraPackRows(this?.soundPack || new URL('sounds/', extBase).href).filter(r => !have.has(r.id));
            return add.length ? [...list, ...add] : list;
          } catch { return rows; }
        });
      };
      proto.__stipnPack = true;
      packProtoDone = true;
      log('额外音效包：已接管 packAll（' + EXTRA_SOUNDS.length + ' 行）');
      // 每个版本只弹一次：让人当场知道这一步有没有成，不用去猜 445 还是 568
      try {
        if (top.localStorage.getItem('stipn.packToast') !== VERSION) {
          top.localStorage.setItem('stipn.packToast', VERSION);
          top.toastr?.info?.('额外音效包已并进音效库：' + new Set(EXTRA_SOUNDS.map(s => s.n)).size + ' 个名字，设置 → 音效 里能看到', '小手机·补丁', {timeOut: 8000});
        }
      } catch { /* 忽略 */ }
      return true;
    } catch (e) { warn('接管音效包', e); return false; }
  }
  /** 额外的名字也要进 {{氛围音}} / {{音效}} 那两行，不然模型不知道能写它们 */
  const NAME_LIMIT = 300;
  function addExtraNames(out) {
    if (!out || !EXTRA_ON()) return out;
    for (const s of EXTRA_SOUNDS) {
      const key = s.t === 'a' ? 'ambience' : 'sfx';
      if (!out[key].includes(s.n)) out[key].push(s.n);
    }
    for (const key of ['sfx', 'ambience']) out[key] = [...new Set(out[key])].sort((a, b) => a.localeCompare(b, 'zh')).slice(0, NAME_LIMIT);
    return out;
  }

  /* ------------------------------------------------------------------ *
   * ⑦ 手动配音时顺手写音效 / 配歌
   *    插件只在“正文请求”（inline 模式）里带音效和配乐的规则；手动配音那次
   *    请求没有这两条，所以正文里永远不会有 <sfx>/<ambience>/<bgm>。
   *    做法：① 在这次请求上补两段规则（带音效库名单）；
   *         ② 读回模型答的标签，等插件把台词写进楼层后，把标签插到对应台词后面。
   *    只动“带 ⇒ 的配音请求”，读回用 response.clone()，不改插件自己的提示词。
   * ------------------------------------------------------------------ */
  /* @pure-begin 纯函数集中区：只吃字符串和普通对象，不碰 DOM/定时器/网络。测试脚本会把这一段整段抠出来在 Node 里跑 */
  const SND_TAG = /<(sfx|ambience)\b[^>]*>([^<>]{0,300}?)<\/\1\s*>/gi;
  const BGM_TAG = /<bgm\b[^>]*>([^<>]{1,200}?)<\/bgm\s*>/gi;

  const normText = v => String(v ?? '').replace(/[“”「」『』"'\s]/g, '').replace(/[。！？!?…~～，,、.]+$/g, '');

  const PLACEHOLDER = /^(?:无|没有|none|null|n\/a|—+|－+|-+|\/|空)$/i;
  const cleanTagText = t => {
    const inner = String(t || '').replace(/^<\w+[^>]*>|<\/\w+>$/g, '').split('|')[0].trim();
    return PLACEHOLDER.test(inner);
  };

  /** 从模型返回里挑出配音行和音效 / 配乐标签 */
  function readExtras(answer) {
    const rows = [], sounds = [];
    let bgm = '';
    const text = String(answer ?? '');
    const NO_TAG = new RegExp(SND_TAG.source, 'gi');
    let anchor = null;   // 上一句：{said, n, row}；单独一行的标签挂到它上面
    const push = (tag, said, row) => {
      if (cleanTagText(tag)) return;
      sounds.push({said: said || '', n: normText(said || ''), tag, row: row || null});
    };
    for (const line of text.split(/\r?\n/)) {
      const m = /^\s*(?:[-*•·]|\d+[.、)）])?\s*(.+?)\s*(?:⇒|=>|→|➡)\s*(.+?)\s*$/.exec(line);
      if (m) {
        const said = m[1].replace(/^[“"「『‘'\s]+|[”"」』’'\s]+$/g, '').trim();
        const right = m[2].trim();
        // 右边有台词标签的才是配音行（插件的 voicedRows 也是这么判的）
        if (/<\/?(?:i-tts|tts)\b/i.test(right)) {
          // 配音行后面可能也跟了音效标签，写正文时要去掉（插件会自己把这一行整体换进正文）
          const voiced = right.replace(NO_TAG, '').trim();
          const row = {said, voiced};
          rows.push(row);
          for (const t of line.matchAll(SND_TAG)) push(t[0], said, row);
          anchor = {said, n: normText(said), row};
        } else {
          // 声音行：`原话 ⇒ <sfx>名字</sfx>`，原话是正文里那一句，补丁照着它回正文找位置
          for (const t of right.matchAll(SND_TAG)) push(t[0], said, null);
          anchor = {said, n: normText(said), row: null};
        }
        continue;
      }
      const tags = [...line.matchAll(SND_TAG)];
      if (!tags.length) {
        const plain = line.replace(/^\s*(?:[-*•·]|\d+[.、)）])?\s*/, '').trim();
        // 「【音效】」「配乐：」这种小节标题不是句子，不能当锚点
        if (plain && !/^【[^】]*】$/.test(plain) && !/[:：]$/.test(plain)) anchor = {said: plain, n: normText(plain), row: null};
        continue;
      }
      // 标签前面还有字（「他推开门。<sfx>开门</sfx>」）：就挂这句
      // 标签自己占一行：挂到上面那句（上面是台词行就用它的原句）
      const before = line.slice(0, tags[0].index).replace(/^(?:原句|原话|台词)\s*[:：]\s*/, '').trim();
      const host = before ? {said: before, n: normText(before), row: null} : anchor;
      for (const t of tags) push(t[0], host?.said || '', host?.row || null);
      if (before) anchor = host;
    }
    const found = [...text.matchAll(BGM_TAG)].filter(t => t[1] && !PLACEHOLDER.test(t[1].trim()));
    if (found.length) bgm = found[found.length - 1][0];
    return {rows, sounds, bgm};
  }

  /** 这次配音是哪一层楼：点过哪个菜单就是哪层，自动配音取最新一条角色回复 */
  /**
   * 这次配音是哪一层楼。
   * 只认**角色的回复楼层**：点过的那个（lastMesid）如果是 user 楼层就不算——
   * 「转述」玩法里 AI 会把 user 那段话原样复述一遍，两边文字一样，认错楼层就会把标签写进 user 消息里。
   */

  function planExtras(text, job) {
    let out = String(text ?? ''), cursor = 0, added = 0, skipped = 0;
    const rows = job?.rows || [], sounds = job?.sounds || [];
    // 原句和配音行的对应：精确 → 去标点 → 互相包含（至少 6 个字）
    const rowFor = said => {
      const n = normText(said);
      return rows.find(r => r.said === said)
        || rows.find(r => normText(r.said) === n)
        || rows.find(r => {
          const rn = normText(r.said);
          return n.length >= 6 && rn.length >= 6 && (rn.includes(n) || n.includes(rn));
        })
        || null;
    };
    for (const {said, n, tag, row: host} of sounds) {
      if (out.includes(tag)) { skipped++; continue; }
      // 标签自己占一行时，解析阶段已经把它挂到上面那句/那条台词上了
      const row = host || rowFor(n || normText(said));
      let at = -1;
      if (row) { at = out.indexOf(row.voiced, cursor); if (at < 0) at = out.indexOf(row.voiced); }
      if (at >= 0) { at += row.voiced.length; cursor = at; }
      // 对不上配音行：直接在正文里找到那句原话，插在它后面
      else if (said || n) {
        const probe = said || n;
        let hit = out.indexOf(probe, cursor);
        if (hit < 0) hit = out.indexOf(probe);
        at = hit >= 0 ? hit + probe.length : out.length;
        // 原话正好是引号里那一句时，别把标签塞进引号里；也跳过紧跟的句末标点
        if (hit >= 0) while (/[”」』"’。！？!?…~～]/.test(out[at] || '')) at++;
        if (hit >= 0) cursor = at;
      } else at = out.length;
      out = out.slice(0, at) + tag + out.slice(at);
      added++;
    }
    // 配乐一律提到最前面：模型把它写在中间、结尾还是根本没写位置，这里统一搬到开头
    if (job?.bgm) {
      const bgmRe = new RegExp(BGM_TAG.source, 'gi');
      const stripped = out.replace(bgmRe, '').replace(/^[ \t]+|[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
      const want = job.bgm + (stripped ? '\n' + stripped : '');
      if (want !== out) { out = want; added++; }
    }
    return {text: out, added, skipped};
  }
  const SOUND_RULE_TEXT = [
    '【音效】这次只输出「原话 ⇒ 内容」这样的行，不要重写正文。插件按你抄的原话把标签放回正文，标签本身不显示：',
    '· 跟着某句台词发生的声音：直接接在那一行台词后面，例：「门开了」 ⇒ “门开了”<tts>…</tts><sfx>开门</sfx>',
    '· 旁白里的声音：另起一行，原话照抄正文里那一句（一字不差，不要改写、不要缩到认不出来），例：他推开门，湿冷的风灌了进来。 ⇒ <sfx>开门</sfx>',
    '· 氛围音：同样用「原话 ⇒ <ambience>名字</ambience>」写在场景开始的那一句上，会一直循环到下一个氛围音；场景安静下来写 <ambience>停</ambience>。场景没变就不要再写。',
    '· 力度明显时写 <sfx>名字|轻</sfx> 或 <sfx>名字|重</sfx>；一条回复一般 0～4 个，一句一行，不要写进台词标签里面。',
    '· 名字里带「抽插 / 插入 / 拔出 / 射精 / 深喉 / 口爆 / 吮吸 / 打桩 / 指交 / 手淫 / 粘液 / 体内」的是亲密场景的声音：只在相应情节里写，普通场面不要用，拿不准就不写。',
    '· 名字从下面的列表里选：',
    '  氛围音：{{氛围音}}',
    '  音效：{{音效}}',
  ].join('\n');
  const BGM_RULE_TEXT = [
    '在正文最开头单独一行写 <bgm>歌名 - 歌手</bgm>，歌名和歌手写原文（方便搜到）。场景和情绪没变时不写，继续放上一首。',
  ].join('\n');
  /** 面板「音效规则」编辑框里显示/恢复的那一份（占位符保留原样） */
  const defaultSoundRule = () => SOUND_RULE_TEXT;

  /** 把 {{氛围音}} / {{音效}} 换成音效库里真实的名字（一个名字都没有时，连标题行一起删掉） */
  function fillSoundRule(names) {
    const amb = (names?.ambience || []).join('、'), sfx = (names?.sfx || []).join('、');
    return SOUND_RULE_TEXT.split('\n').map(line => {
      if (line.includes('{{氛围音}}')) return amb ? line.replace('{{氛围音}}', amb) : '';
      if (line.includes('{{音效}}')) return sfx ? line.replace('{{音效}}', sfx) : '';
      if (line.includes('{{名单}}')) {
        const all = [...(names?.ambience || []), ...(names?.sfx || [])].join('、');
        if (!all) return '';
        return line.replace('{{名单}}', all);
      }
      if (line.includes('名字从下面的列表里选') && !amb && !sfx) return '';
      return line;
    }).filter(line => line !== '').join('\n');
  }
  const fillRule = (custom, fallback) => String(custom ?? '').trim() || fallback;

  /** 面板里改过就用面板那份（同样支持 {{氛围音}} / {{音效}} / {{名单}}），没改过用补丁内置的 */
  function patchSoundRule(names) {
    const custom = String(OPTIONS.voiceExtras?.soundRule || '').trim();
    if (!custom) return fillSoundRule(names);
    const amb = (names?.ambience || []).join('、'), sfx = (names?.sfx || []).join('、');
    return custom
      .replaceAll('{{氛围音}}', amb)
      .replaceAll('{{音效}}', sfx)
      .replaceAll('{{名单}}', [...(names?.ambience || []), ...(names?.sfx || [])].join('、'))
      .trim();
  }

  /* @pure-end */

  let packNames = null;              // 音效名单缓存（拿到就不再取）

  /**
   * 音效名字：自带包 sounds/pack.json + 自己加的音效（插件存在浏览器 IndexedDB 里）。
   * 按插件要的形状分成 {sfx, ambience}，只取一次，缓存在 localStorage。
   * 注意 pack.json 的行在 json.sounds 下面（{format:'st-iphonie-pack', sounds:[{file,name,type}...]}），
   * 旧版读的是 json.files / json.rows，永远读不到 → 名单空 → 规则里那行「名字从下面的列表里选：」后面什么都没有。
   */
  async function soundNames() {
    if (packNames) return packNames;
    // 缓存里记着「音效库有多少个声音」：导入 / 删掉声音以后对不上就重算，
    // 不然导入完音效包，模型还是拿不到新名字（indexedDB 的 count 很便宜，getAll 里带着 30MB 音频）
    const count = await libraryCount();
    try {
      const cached = JSON.parse(top.localStorage.getItem('stipn.soundNames5') || 'null');
      if (cached && cached.c === count && (cached.sfx?.length || cached.ambience?.length)) {
        packNames = {sfx: cached.sfx, ambience: cached.ambience};
        return packNames;
      }
    } catch { /* 无痕模式 */ }
    const rows = [];
    try {
      const base = findExtensionBase();
      if (base) {
        const res = await (originalFetch || top.fetch).call(top, new URL('sounds/pack.json', base).href);
        if (res.ok) rows.push(...packRowsOf(await res.json(), new URL('sounds/', base).href));
      }
    } catch { /* 没有自带包就只用自己的 */ }
    try { rows.push(...await libraryRows()); } catch { /* 忽略 */ }
    const out = soundMod?.soundNames?.(rows) || shapeNames(rows);
    addExtraNames(out);                      // ⑩ 额外音效包的名字（插件那份名单里没有）
    if (out?.sfx?.length || out?.ambience?.length) {
      packNames = out;
      try { top.localStorage.setItem('stipn.soundNames5', JSON.stringify({c: count, sfx: out.sfx, ambience: out.ambience})); } catch { /* 忽略 */ }
    }
    return out;
  }

  /** 音效库里现在有几个声音（只 count，不读音频） */
  function libraryCount() {
    return new Promise(resolve => {
      try {
        const idb = top.indexedDB;
        if (!idb?.open) return resolve(-1);
        const req = idb.open('st-iphonie-sounds-v1');
        req.onupgradeneeded = () => { /* 空库 */ };
        req.onerror = () => resolve(-1);
        req.onsuccess = () => {
          const db = req.result;
          const done = n => { try { db.close(); } catch { /* 忽略 */ } resolve(n); };
          try {
            if (!db.objectStoreNames.contains('docs')) return done(0);
            const all = db.transaction('docs', 'readonly').objectStore('docs').count();
            all.onsuccess = () => done(Number(all.result) || 0);
            all.onerror = () => done(-1);
          } catch { done(-1); }
        };
        setTimeout(() => resolve(-1), 1500);
      } catch { resolve(-1); }
    });
  }

  /** pack.json 的行：优先让插件自己的 packRows 解析，读不懂再自己挑 */
  function packRowsOf(json, base) {
    try {
      const rows = soundMod?.packRows?.(json, base);
      if (Array.isArray(rows) && rows.length) return rows;
    } catch { /* 忽略 */ }
    const list = Array.isArray(json?.sounds) ? json.sounds
      : Array.isArray(json) ? json
      : json?.files || json?.rows || [];
    return (Array.isArray(list) ? list : [])
      .filter(r => r && typeof r === 'object' && r.name)
      .map(r => ({name: r.name, type: r.type === 'ambience' ? 'ambience' : 'sfx'}));
  }

  /** 自己加的音效：插件存在 IndexedDB 的 st-iphonie-sounds-v1 / docs 里，这里只读名字 */
  function libraryRows() {
    return new Promise(resolve => {
      try {
        const idb = top.indexedDB;
        if (!idb?.open) return resolve([]);
        const req = idb.open('st-iphonie-sounds-v1');
        req.onupgradeneeded = () => { /* 没装过音效包：空库，当没有 */ };
        req.onerror = () => resolve([]);
        req.onsuccess = () => {
          const db = req.result;
          const done = rows => { try { db.close(); } catch { /* 忽略 */ } resolve(rows); };
          try {
            if (!db.objectStoreNames.contains('docs')) return done([]);
            const all = db.transaction('docs', 'readonly').objectStore('docs').getAll();
            all.onsuccess = () => done((all.result || [])
              .filter(r => !r?.kind || r.kind === 'sound')
              .map(r => ({name: r?.name ?? r?.data?.name, type: r?.type ?? r?.data?.type})));
            all.onerror = () => done([]);
          } catch { done([]); }
        };
        setTimeout(() => resolve([]), 2000);
      } catch { resolve([]); }
    });
  }

  /** 拿不到插件模块时，自己按同样的规则整理（去重 + 按拼音排 + 最多 150 个） */
  function shapeNames(rows) {
    const out = {sfx: [], ambience: []};
    for (const r of rows || []) {
      const type = r?.type === 'ambience' ? 'ambience' : 'sfx';
      if (r?.name && !out[type].includes(r.name)) out[type].push(r.name);
    }
    for (const kind of ['sfx', 'ambience']) out[kind] = out[kind].sort((a, b) => a.localeCompare(b, 'zh')).slice(0, NAME_LIMIT);
    return out;
  }

  /** 插件自己的规则模块（core/sounds.js、core/music.js）：规则文字直接用它生成的，不自己另写一套 */
  let soundMod = null, musicMod = null;   // 插件自己的规则模块
  async function loadCoreRules() {
    const base = findExtensionBase();
    if (!base) return;
    const [s, m] = await Promise.allSettled([import(base + 'core/sounds.js'), import(base + 'core/music.js')]);
    if (s.status === 'fulfilled') soundMod = s.value;
    if (m.status === 'fulfilled') musicMod = m.value;
    if (soundMod?.soundRule || musicMod?.bgmRule) log('已接上插件的音效/配乐规则');
  }

  /**
   * 音效规则：插件那份写死在 core/sounds.js 里，设置里改不了；补丁自带一份**覆盖**它。
   * 这次是单独的一次异步请求，模型不重写正文，只输出「原话 ⇒ 内容」的行：
   * 跟着台词的接在台词行后面（插件自己会写进正文），旁白的另起一行、原话照抄，
   * 由补丁写回时拿这句原话回正文里找位置插入（见 52-writeback.js）。
   */
  function pluginBgmRule(s) {
    try {
      const user = String(liveCtx()?.name1 || '我');
      const text = musicMod?.bgmRule?.(s.music, {prompts: s.promptRules || {}, recent: [], library: [], user});
      if (text) return text;
    } catch { /* 忽略 */ }
    return fillRule('', BGM_RULE_TEXT);
  }

  /** 这次配音要额外写给模型的两段规则（跟着插件里的开关：正文音效 / 背景音乐） */
  /** 上一次 extrasRules 为什么加 / 为什么没加（抓配音请求里原样显示） */
  let extrasNote = '';

  function extrasRules(names) {
    const s = ttsSettings() || {};
    // 这层楼正文里已经有标签了（内联模式写过了）就不再补，免得写两遍
    const body = String(liveCtx()?.chat?.[voiceFloor()]?.mes ?? '');
    const soundsOn = s.sounds?.enabled === true;
    const bgmOn = !!s.music?.bgm && s.music.bgm !== 'off';
    const hasSoundTag = /<(?:sfx|ambience)\b/i.test(body);
    const hasBgmTag = /<bgm\b/i.test(body);
    const wantSounds = OPTIONS.voiceExtras?.sounds !== false && soundsOn && !hasSoundTag;
    const wantBgm = OPTIONS.voiceExtras?.bgm !== false && bgmOn && !hasBgmTag;
    const notes = [];
    if (!wantSounds) notes.push(OPTIONS.voiceExtras?.sounds === false ? '音效：补丁面板里的开关关了'
      : !soundsOn ? '音效：扩展里的「音效」没开'
      : '音效：这层楼正文已经有音效标签，不再补');
    if (!wantBgm) notes.push(OPTIONS.voiceExtras?.bgm === false ? '配乐：补丁面板里的开关关了'
      : !bgmOn ? '配乐：扩展里的背景音乐设成了「关闭」'
      : '配乐：这层楼正文已经有配乐标签，不再补');
    if (!wantSounds && !wantBgm) { extrasNote = notes.join('；'); return ''; }
    const ok = [wantSounds && '音效', wantBgm && '配乐'].filter(Boolean).join(' + ');
    const nameCount = wantSounds ? '音效名单 ' + ((names?.sfx?.length || 0) + (names?.ambience?.length || 0)) + ' 个' : '';
    extrasNote = '这次补的是 ' + ok + '（' + [nameCount, ...notes.filter(Boolean)].filter(Boolean).join('；') + '）';
    const out = ['【另外两件事：只写标签，不写正文】', '每个标签都写成「原话 ⇒ 内容」：跟着台词的接在那行台词后面，旁白的另起一行、原话照抄正文；不重复、不改写台词行。哪一节没有内容就整节不写，不要写「无」或占位词。'];
    if (wantSounds) out.push('', patchSoundRule(names));
    if (wantBgm) out.push('', pluginBgmRule(s));
    return out.filter(Boolean).join('\n');
  }

/* ------------------------------------------------------------------ *
 * ⑦-2 音效写回：等插件把台词写进楼层 → 把音效/配乐标签插进去
 *    只认一个事实：这次配音的台词已经出现在某层楼的正文里（楼层就是这么认的，
 *    不猜、不等插件回调、不盯 DOM）。15 秒还找不到就放弃并说明原因。
 * ------------------------------------------------------------------ */
  let extrasTrace = [];

  /** 把这次写回的过程追加到页面底部的抓包框里（开着抓包时才有） */
  function appendCatchTrace() {
    try {
      const box = doc.getElementById('stipn-catch');
      if (!box?.__paint) return;
      const block = extrasTrace.length ? '\n\n【写回结果】\n' + extrasTrace.join('\n') : '';
      const strip = t => String(t || '').replace(/\n\n【写回结果】[\s\S]*$/, '');
      box.__text = strip(box.__text) + block;
      box.__alt = strip(box.__alt) + block;
      if (!box.__only) box.__paint();
    } catch { /* 忽略 */ }
  }

  /** 规则里要看“这层楼正文有没有标签”时用的楼层：最近的角色回复 */
  function voiceFloor() {
    const chat = liveCtx()?.chat || [];
    const isReply = i => !!chat[i] && !chat[i].is_user && !chat[i].is_system;
    if (Number.isFinite(lastMesid) && lastMesid >= 0 && isReply(lastMesid)) return lastMesid;
    for (let i = chat.length - 1; i >= 0; i--) if (isReply(i)) return i;
    return -1;
  }

  /** 插件的显示开关：音效 / 背景音乐 / 隐藏正文声波，任何一个关着，标签写进正文也不会显示 */
  function renderSwitches() {
    const s = ttsSettings() || {};
    return {
      sounds: s.sounds?.enabled === true,
      bgm: !!s.music?.bgm && s.music.bgm !== 'off',
      hidden: s.general?.hideStoryWaves === true,
    };
  }

  /**
   * 这一条台词算不算“这层楼已经写上了”：正文里出现配音行、或者出现它的原话，都算。
   * 只比配音行太脆：插件可能改写引号、去掉尾巴的标点，甚至只写了一半。
   */
  function rowIn(text, row) {
    const voiced = String(row?.voiced || '').trim();
    const said = String(row?.said || '').trim();
    if (!voiced && !said) return true;            // 没有内容的行不构成条件
    if (voiced && text.includes(voiced)) return true;
    const plain = normText(text);
    if (voiced && normText(voiced) && plain.includes(normText(voiced))) return true;
    if (said && normText(said).length >= 2 && plain.includes(normText(said))) return true;
    return false;
  }

  /**
   * 这次配音落到哪层楼：
   *   ① 点过这层的工具按钮 → 先看那一层（正文变了、还对得上台词才算写完）
   *   ② 没点过、或者那层没变 → 哪层楼的正文变了就是哪层
   * 认错楼层是以前最大的毛病（在别层随手点一下就当成“选了那层”），
   * 所以①只是优先，真正确认还得靠“正文变了 + 台词对得上”。
   */
  const WAIT_MS = 15000;
  function waitFloor(job, started) {
    const chat = liveCtx()?.chat || [];
    const t = extrasTarget;
    const all = Array.isArray(t?.all) ? t.all : [];
    let floor = -1, why = '不知道这次配音是哪一层';
    const looksVoiced = text => !job.rows.length || job.rows.some(r => rowIn(text, r));
    const changed = i => {
      const m = chat[i];
      return !!m && !m.is_user && !m.is_system && String(m.mes ?? '') !== String(all[i] ?? '');
    };
    if (t?.floor >= 0 && changed(t.floor)) {
      const text = String(chat[t.floor].mes ?? '');
      if (looksVoiced(text)) floor = t.floor;
      else why = `第 ${t.floor + 1} 层变了，但对不上这次配音的台词（可能被别的操作改了）`;
    }
    if (floor < 0 && all.length) {
      for (let i = chat.length - 1; i >= 0; i--) {
        if (!changed(i)) continue;
        if (looksVoiced(String(chat[i].mes ?? ''))) { floor = i; break; }
      }
      if (floor < 0 && why === '不知道这次配音是哪一层') why = '没有哪层楼的正文变了';
    }
    if (floor >= 0) {
      extrasTrace.push(`写到第 ${floor + 1} 楼`); appendCatchTrace();
      writeExtras(job, floor);
      return;
    }
    if (Date.now() - started >= WAIT_MS) {
      extrasTrace.push(`等了 ${WAIT_MS / 1000} 秒：${why}，这次不写`);
      appendCatchTrace();
      notice(job.summary + ` · 没写进去（${why}）`);
      return;
    }
    setTimeout(() => waitFloor(job, started), 400);
  }

  function maybeExtras(answer) {
    const {rows, sounds, bgm} = readExtras(answer);
    extrasTrace = [`解析：台词行 ${rows.length} 条，音效 ${sounds.length} 个，配乐 ${bgm ? 1 : 0}`];
    const sw = renderSwitches();
    extrasTrace.push(`插件开关：音效${sw.sounds ? '开' : '关'}，背景音乐${sw.bgm ? '开' : '关'}，隐藏正文声波${sw.hidden ? '开' : '关'}`);
    if (sw.hidden) extrasTrace.push('⚠ 插件里「隐藏正文声波」开着：音效和配乐写了也不会显示');
    else if (!sw.sounds && !sw.bgm) extrasTrace.push('⚠ 插件里音效和背景音乐都关着：写了也不会显示');
    else if (sounds.length && !sw.sounds) extrasTrace.push('⚠ 插件里音效关着：音效标签写了也不会显示');
    else if (bgm && !sw.bgm) extrasTrace.push('⚠ 插件里背景音乐关着：配乐标签写了也不会显示');
    if (!sounds.length && !bgm) {
      extrasTrace.push('没有可写的标签');
      appendCatchTrace();
      notice(`${rows.length} 台词 · 0 音效`);
      return;
    }
    const summary = `${rows.length} 台词 · ${sounds.length} 音效${bgm ? ' · 1 配乐' : ''}`;
    extrasTrace.push(`标签：${summary}`);
    appendCatchTrace();
    waitFloor({rows, sounds, bgm, summary}, Date.now());
  }

  function writeExtras(job, floor) {
    try {
      const c = liveCtx(), m = c?.chat?.[floor];
      if (!m) { extrasTrace.push(`第 ${floor + 1} 楼不存在，放弃`); appendCatchTrace(); return; }
      // 绝不往 user / 系统楼层写：转述局面下两边文字一样，认错就会写错地方
      if (m.is_user || m.is_system) { extrasTrace.push('目标楼层是 user 消息，放弃写入'); appendCatchTrace(); return; }
      const plan = planExtras(m.mes, job);
      if (!plan.added) {
        extrasTrace.push(`第 ${floor + 1} 楼：正文里已经有这些标签（${plan.skipped} 个），不用再写`);
        appendCatchTrace();
        notice(job.summary + ' · 正文里已经有了');
        return;
      }
      m.mes = plan.text;
      if (Array.isArray(m.swipes) && m.swipe_id != null) m.swipes[m.swipe_id] = plan.text;
      try { c.updateMessageBlock?.(floor, m); } catch (e) { warn('重画楼层', e); }
      try { Promise.resolve(c.saveChat?.()).catch(e => warn('保存聊天', e, {toast: true})); } catch (e) { warn('保存聊天', e); }
      extrasTrace.push(`第 ${floor + 1} 楼：新增 ${plan.added} 个标签，正文里已有 ${plan.skipped} 个`);
      appendCatchTrace();
      notice(job.summary + ` · 已写回 ${plan.added}`);
    } catch (e) { warn('写回标签', e, {toast: true}); }
  }

  /* ------------------------------------------------------------------ *
   * ⑦-0 正文请求里剪掉「音效 / 配乐 / 台词」规则
   *    插件把这三段随正文请求一起发（promptPlan / soundHost.promptPlan /
   *    musicHost.promptPlan），于是写故事那次就顺手写了标签。
   *    这里在发请求前把这三段从 messages 里剪掉（别的规则、正文原样不动），
   *    标签就只会在手动配音那一次请求里出现。
   *    规则原文从 context().extensionPrompts 里取（key 为 sttts.entry.*），
   *    并在 GENERATION_AFTER_COMMANDS 时留一份快照，免得发请求时它已经被清掉。
   * ------------------------------------------------------------------ */
  const RULE_TESTS = [
    t => /<ambience>/.test(t) && /<sfx>/.test(t),                       // 音效规则
    t => /<bgm>/.test(t) && /(歌名|背景音乐|配乐)/.test(t),               // 配乐规则
    t => /<(?:i-tts|tts)\b/.test(t) && /(台词|配音|朗读|角色\|情绪)/.test(t), // 台词/朗读规则
  ];
  let ruleSnapshot = [];

  /** 这次注入的规则里，属于“音效 / 配乐 / 台词”的那几段 */
  function storyRuleTexts() {
    const out = [];
    try {
      const prompts = liveCtx()?.extensionPrompts || {};
      const all = OPTIONS.storyPrompt?.all === true;
      for (const [key, value] of Object.entries(prompts)) {
        if (!key.startsWith('sttts.entry.') || key === 'sttts.entry.zz-keep') continue;
        const text = typeof value === 'string' ? value : value?.value;
        if (typeof text !== 'string') continue;
        const t = text.trim();
        if (t.length < 20) continue;
        if (all || RULE_TESTS.some(test => test(t)) || /^【(?:音效|配乐|背景音乐|台词|配音|朗读)/.test(t)) out.push(t);
      }
    } catch { /* 忽略 */ }
    return out;
  }

  /** 正文请求：把这几段规则从请求体里剪掉（返回新 body；没剪就不返回） */
  function stripStoryRules(body) {
    if (OPTIONS.storyPrompt?.strip === false) return null;
    if (typeof body !== 'string' || body.length < 40) return null;
    const texts = ruleSnapshot.length ? ruleSnapshot : storyRuleTexts();
    if (!texts.length) return null;
    let json;
    try { json = JSON.parse(body); } catch { return null; }
    let changed = false;
    if (Array.isArray(json?.messages)) {
      const kept = [];
      for (const m of json.messages) {
        if (typeof m?.content !== 'string' || !m.content) { kept.push(m); continue; }
        let content = m.content;
        for (const t of texts) if (content.includes(t)) content = content.split(t).join('');
        if (content === m.content) { kept.push(m); continue; }
        changed = true;
        content = content.replace(/\n{3,}/g, '\n\n').trim();
        if (content) kept.push({...m, content});
      }
      if (changed) json.messages = kept;
    } else if (typeof json?.prompt === 'string') {
      let prompt = json.prompt;
      for (const t of texts) if (prompt.includes(t)) prompt = prompt.split(t).join('');
      if (prompt !== json.prompt) { json.prompt = prompt.replace(/\n{3,}/g, '\n\n').trim(); changed = true; }
    }
    return changed ? JSON.stringify(json) : null;
  }

  /** 把补的规则接到这次请求最后一条 user 消息后面；改不了就返回 null（按原样发） */
  function injectExtras(body, rules) {
    try {
      if (typeof body !== 'string') return null;
      const json = JSON.parse(body);
      const messages = Array.isArray(json?.messages) ? json.messages : null;
      if (!messages?.length) return null;
      const last = [...messages].reverse().find(m => m?.role === 'user') || messages[messages.length - 1];
      if (typeof last?.content !== 'string') return null;
      last.content += '\n\n' + rules;
      return JSON.stringify(json);
    } catch { return null; }
  }

  /** 内容变长了，Content-Length 如果有就跟着改 */
  function withLength(headers, body) {
    try {
      if (!headers) return headers;
      const out = new Headers(headers);
      if (out.has('content-length')) out.set('content-length', String(new TextEncoder().encode(body).length));
      return out;
    } catch { return headers; }
  }

  /** 占位词（模型写「无」的时候不要当成标签） */

  /* ------------------------------------------------------------------ *
   * ⑧ 默认音源：GD音乐台
   *    插件不带任何音源，设置 → 音乐里要自己填地址。这里在缺这条音源时帮你加。
   *    实测 music-api.gdstudio.xyz 现在只有两个平台能用：网易云（netease）、
   *    JOOX（joox）；QQ/酷我/酷狗/咪咕/Tidal/Spotify 等返回 400。
   *    它的接口只有 search / url / lyric / pic / playlist(按 id)，没有 album、
   *    artist，也没有“按名字搜歌单”，所以插件的歌单搜索配不了。
   *    2025-12：它的 search 开始整个返回 []（任何平台、任何词），等于搜不到歌，
   *    所以另加落月API（api.vkeys.cn）两条音源兜底，排在它前面先试。
   *    只加一次：删掉以后不会自己长回来；要再加执行 __stiphoniePatch.addGdSource()
   * ------------------------------------------------------------------ */
  const GD_BASE = 'https://music-api.gdstudio.xyz/api.php?';
  const gdSource = (id, name, platform) => ({
    id, name, enabled: true,
    search: `${GD_BASE}types=search&source=${platform}&name={{query}}&count=30&pages=1`,
    url: `${GD_BASE}types=url&source=${platform}&id={{id}}&br=320`,
    lyric: `${GD_BASE}types=lyric&source=${platform}&id={{id}}`,
    listPath: '', idPath: 'id', titlePath: 'name', artistPath: 'artist',
    urlPath: 'url', lyricPath: 'lyric',
  });
  const GD_SOURCES = [
    gdSource('gd-music', 'GD音乐台', 'netease'),           // 网易云曲库
    gdSource('gd-joox', 'GD音乐台 · JOOX', 'joox'),        // 港台/东南亚曲库
  ];

  /* 落月API（api.vkeys.cn）：GD 的搜索接口时不时整体返回 []，加两个兜底音源。
     它把搜索和取链接合成一个接口（?word= 搜，?id= 取链接），字段都一样。 */
  const luoyueSource = (id, name, kind, quality) => ({
    id, name, enabled: true,
    search: `https://api.vkeys.cn/v2/music/${kind}?word={{query}}&num=30`,
    url: `https://api.vkeys.cn/v2/music/${kind}?id={{id}}&quality=${quality}`,
    lyric: `https://api.vkeys.cn/v2/music/${kind}/lyric?id={{id}}`,
    listPath: 'data', idPath: 'id', titlePath: 'song', artistPath: 'singer',
    urlPath: 'data.url', lyricPath: 'data.lrc',
  });
  /**
   * 验证过能稳定出链接的只有 QQ 这条（网易云走落月时同一首经常给空链接，
   * 而且 GD 那条也在搜网易云，同一首被搜两次更容易撞限流，所以不再加落月网易云）
   */
  const LUOYUE_SOURCES = [
    luoyueSource('ly-qq', '落月API · QQ音乐', 'tencent', 8),
  ];
  /** 以前加过、现在不该再留的音源 id（升上来的时候顺手收掉） */
  const RETIRED_IDS = ['ly-netease'];

  const ALL_SOURCES = () => [...LUOYUE_SOURCES, ...GD_SOURCES];

  /**
   * 写进 ST 存的设置（ctx.extensionSettings）。扩展在下一次 enable 时会读回来，
   * 所以**刷新一次页面**才一定出现在「设置 → 音乐」的音源列表里。
   * 注意：扩展运行中的那份设置是它自己的副本，这里改了它当场看不见（下面 seedLive 修这个）。
   */
  function seedMusicSource(quiet) {
    if (OPTIONS.defaultSource?.enabled === false) return 0;
    let added = 0;
    try {
      const music = ttsSettings()?.music;
      if (!music || !Array.isArray(music.sources)) return 0;
      let changed = false;
      // 以前版本加过、现在不再需要的音源：收掉（网易云由 GD 那条负责，免得同一首被搜两次）
      const kept = music.sources.filter(x => !RETIRED_IDS.includes(x?.id));
      if (kept.length !== music.sources.length) { music.sources = kept; changed = true; }
      // 落月放在前面：GD 的搜索接口坏了先试能用的那个
      for (const src of LUOYUE_SOURCES) {
        if (music.sources.some(x => x?.id === src.id)) continue;
        try { if (!quiet && top.localStorage.getItem('stipn.gdSource.' + src.id) === '1') continue; } catch { /* 无痕模式 */ }
        music.sources.unshift({...src});
        try { top.localStorage.setItem('stipn.gdSource.' + src.id, '1'); } catch { /* 忽略 */ }
        added++; changed = true;
      }
      for (const src of GD_SOURCES) {
        if (music.sources.some(x => x?.id === src.id)) continue;
        try { if (!quiet && top.localStorage.getItem('stipn.gdSource.' + src.id) === '1') continue; } catch { /* 无痕模式 */ }
        music.sources.push({...src});
        try { top.localStorage.setItem('stipn.gdSource.' + src.id, '1'); } catch { /* 忽略 */ }
        added++; changed = true;
      }
      if (!changed) return 0;
      Promise.resolve(liveCtx()?.saveSettingsDebounced?.()).catch(() => { /* 存不上就下次 */ });
      return added || (changed ? -1 : 0);   // -1 = 只是清理，没有新增
    } catch { return 0; }
  }

  /** 手机面板开着的时候，借扩展自己的设置接口存一次：不用刷新页面就能生效 */
  function seedLive() {
    try {
      const frame = doc.querySelector('#sttts-panel iframe');
      const win = frame?.contentWindow;
      if (!win || !top.__stIphoniePanelBridge?.connect) return false;
      const api = win.eval('parent.__stIphoniePanelBridge.connect(window)');
      const state = api?.getState?.();
      if (!state?.music) return false;
      const have = new Set((state.music.sources || []).map(x => x?.id));
      const add = ALL_SOURCES().filter(s => !have.has(s.id));
      if (!add.length) return true;
      state.music = {...state.music, sources: [...add, ...(state.music.sources || [])]};
      api.save(state);
      return true;
    } catch { return false; }
  }

  /** 音源列表里现在有几条（数 ST 存的那份，够判断了） */
  function sourceCount() {
    try { return new Set([...(ttsSettings()?.music?.sources || []), ...ALL_SOURCES()].map(x => x?.id)).size; } catch { return 0; }
  }

  const addGdSource = () => {
    for (const src of ALL_SOURCES()) { try { top.localStorage.removeItem('stipn.gdSource.' + src.id); } catch { /* 忽略 */ } }
    return seedMusicSource(false);
  };

  /* ------------------------------------------------------------------ *
   * ⑨ 控制面板：魔法棒菜单 →「手机补丁」（Vue 3，改完即时生效，存 localStorage）
   *    显示的是 OPTIONS 里的值；面板只改值，不碰插件。
   * ------------------------------------------------------------------ */
  const PANEL_KEY = 'stipn.panel';
  /** 出厂值：面板只存“和它不一样”的项 */
  const PANEL_DEFAULTS = JSON.parse(JSON.stringify(OPTIONS));
  const WAND_ID = 'stipn-wand-entry';
  const PANEL_TABS = ['现状', '外观', '菜单', '隐藏楼层', '注入', '音乐', '其他'];
  // parent：总开关关掉时，这一项变灰不可点
  const PANEL_ITEMS = [
    {tab:'外观', path:'waves.enabled', label:'接管声波', type:'switch', hint:"让补丁接管声波外观：缩小、平滑、颜色"},
    {tab:'外观', path:'waves.scale', label:'大小', type:'range', min:0.4, max:1.2, step:0.05, parent:'waves.enabled', hint:"整组声波的尺寸倍率，1 = 插件原样"},
    {tab:'外观', path:'waves.smoothMs', label:'起伏平滑', type:'range', min:0, max:400, step:20, unit:'ms', parent:'waves.enabled', hint:"柱子追音量用的过渡时间，0 = 插件那种一格一格跳"},
    {tab:'外观', path:'waves.staggerMs', label:'错峰', type:'range', min:0, max:40, step:2, unit:'ms', parent:'waves.enabled', hint:"每根柱子依次晚一点起步，看起来像波动"},
    {tab:'外观', path:'waves.color', label:'颜色', type:'color', parent:'waves.enabled', hint:"空着就跟主题；选了就固定这个颜色（柱子和两个小标记一起变）"},
    {tab:'外观', path:'waves.readyDot', label:'就绪圆点', type:'switch', parent:'waves.enabled', hint:"已生成但还没播过的台词，波下面一个小圆点"},
    {tab:'外观', path:'waves.playedLine', label:'播过横线', type:'switch', parent:'waves.enabled', hint:"已经播过的台词，波下面一条小横线"},
    {tab:'菜单', path:'tools.enabled', label:'按钮收进「更多」', type:'switch', hint:"把每层的「小手机工具」按钮收进酒馆原生的 ⋯ 菜单。纯净阅读这类主题会把 ⋯ 容器挪走，补丁发现按钮跑出楼层范围会自动留在原位"},
    {tab:'菜单', path:'tools.iconScale', label:'图标大小', type:'range', min:0.6, max:1, step:0.05, parent:'tools.enabled', hint:"收进 ⋯ 以后那个图标的尺寸倍率"},
    {tab:'菜单', path:'tools.hideDrawInMenu', label:'菜单里隐藏生图', type:'switch', hint:"去掉插件弹出菜单里的「生图 / 配图」那几行，和搬不搬家无关"},
    {tab:'隐藏楼层', path:'hiddenVoice.enabled', label:'补丁接管隐藏楼', type:'switch', hint:"不接管的话：隐藏楼的标签原样显示，也不能生成配音"},
    {tab:'隐藏楼层', path:'hiddenVoice.write', label:'允许生成配音', type:'switch', parent:'hiddenVoice.enabled', hint:"点配音时临时取消隐藏，写完自动改回；中途关页面下次打开补回"},
    {tab:'隐藏楼层', path:'hiddenVoice.render', label:'重画楼里的标签', type:'switch', parent:'hiddenVoice.enabled', hint:"把隐藏楼里的台词/音效/配乐标签重画成按钮，不存盘、模型看不到"},
    {tab:'注入', path:'voiceExtras.sounds', label:'配音时补音效', type:'switch', need:'sounds', hint:'手动配音那一次请求里加音效规则，写回的 <sfx>/<ambience> 插在对应台词后面'},
    {tab:'注入', path:'voiceExtras.soundRule', label:'音效规则文本', type:'text', rows:12, parent:'voiceExtras.sounds', hint:'补丁注入给模型的音效规则。点开可以改，空着＝用补丁内置那份；支持 {{氛围音}} {{音效}} {{名单}} 三个占位符，会被替换成音效库里的真实名字'},
    {tab:'注入', path:'voiceExtras.bgm', label:'配音时补配乐', type:'switch', need:'bgm', hint:'手动配音那一次请求里加配乐规则，写回的 <bgm> 放正文最前面'},
    {tab:'注入', path:'storyPrompt.strip', label:'正文不写音效配乐', type:'switch', hint:'把插件塞进正文请求的音效、配乐、台词规则剪掉，标签只从手动配音那一次出'},
    {tab:'注入', path:'storyPrompt.all', label:'连别的规则一起剪', type:'switch', parent:'storyPrompt.strip', hint:'连记忆、人设、知情范围、防截断也一起剪，正文会明显变差'},
    {tab:'音乐', path:'defaultSource.enabled', label:'自动添加音源', type:'switch', hint:"设置 → 音乐里缺音源时，自动加落月API（QQ音乐）和 GD 音乐台（网易云 / JOOX），刷新一次可见"},
    {tab:'音乐', action:'gd', label:'重新添加默认音源', type:'button', parent:'defaultSource.enabled', hint:"重新加一遍（删过也能加回来），刷新页面后出现在音源列表"},
    {tab:'其他', path:'extraSounds', label:'合并额外音效包', type:'switch', hint:"把补丁自带的那批声音（雨声、心跳、口交吮吸…共 95 个名字）并进插件的音效库，不用手动导入；播到哪个才从 CDN 下哪个，不占手机存储"},
    {tab:'其他', path:'publicApi', label:'目录插件接口', type:'switch', hint:"给目录/楼层管理类插件用的只读接口（apiVersion 5），关掉就还原插件原本的 window.stIphonie"},
    {tab:'其他', path:'captureVoice', label:'抓配音请求', type:'switch', hint:"手动配音那一次请求贴到页面底部，含①补丁加进去的规则 ②全部提示词 ③模型返回；点「只看重点」只看规则那几条。默认关；关掉时底部那个黑框会立刻收掉"},
    {tab:'其他', path:'debug', label:'调试日志', type:'switch', hint:"控制台打印补丁自己的日志"},
    {tab:'其他', action:'diagnose', label:'自检', type:'button', hint:"打印当前状态并弹一条提示，用来确认补丁有没有跑起来"},
  ];
  const PANEL_CSS_ID = 'stipn-panel-css';
  let panelApp = null, panelBox = null, vueLoading = null;

  const getPath = (obj, p) => p.split('.').reduce((o, k) => o?.[k], obj);
  const setPath = (obj, p, v) => {
    const keys = p.split('.'), last = keys.pop();
    let at = obj;
    for (const k of keys) { if (typeof at[k] !== 'object' || at[k] === null) at[k] = {}; at = at[k]; }
    at[last] = v;
  };
  /** 这两项还要插件自己开着才有效，面板里跟着一起变灰 */
  const PLUGIN_NEED = {
    sounds: () => ttsSettings()?.sounds?.enabled === true,
    bgm: () => { const m = ttsSettings()?.music; return !!(m?.bgm && m.bgm !== 'off'); },
  };
  const NEED_HINT = {sounds: '插件里「正文音效」没开', bgm: '插件里「背景音乐」是关的'};
  /** 只存和默认值不一样的那几项：以后改了默认值，用户那边不会卡在旧值上 */
  function savePanel() {
    try {
      const out = {};
      for (const item of PANEL_ITEMS) {
        if (!item.path) continue;
        const v = getPath(OPTIONS, item.path);
        if (v !== getPath(PANEL_DEFAULTS, item.path)) out[item.path] = v;
      }
      top.localStorage.setItem(PANEL_KEY, JSON.stringify(out));
    } catch { /* 无痕模式 */ }
  }
  function loadPanel() {
    try {
      const saved = JSON.parse(top.localStorage.getItem(PANEL_KEY) || '{}');
      for (const [p, v] of Object.entries(saved || {})) {
        if (typeof v !== typeof getPath(PANEL_DEFAULTS, p)) continue;
        setPath(OPTIONS, p, v);
      }
    } catch { /* 忽略 */ }
  }
  function resetPanel() {
    for (const item of PANEL_ITEMS) if (item.path) setPath(OPTIONS, item.path, getPath(PANEL_DEFAULTS, item.path));
    try { top.localStorage.removeItem(PANEL_KEY); } catch { /* 忽略 */ }
    afterPanelChange('waves.enabled');
  }

  /** 改了某个开关之后：该重画的马上重画 */
  function afterPanelChange(path) {
    try {
      if (String(path).startsWith('waves.')) { removeCSS(); injectCSS(); }
      if (/^(waves|tools|hiddenVoice)\./.test(path)) { needsFull = true; pass(true); }
      // 已经开着的菜单也跟着变（不用等下次点开）
      if (path === 'tools.hideDrawInMenu') {
        for (const el of doc.body?.children || []) if (el.classList?.contains('sttts-context-menu')) cleanMenu(el);
      }
      if (path === 'publicApi') { if (OPTIONS.publicApi === false) restorePublicApi(); else installPublicApi(); }
      if (path === 'captureVoice' && !OPTIONS.captureVoice) closeCatch();
      if (path === 'captureVoice' || String(path).startsWith('storyPrompt') || String(path).startsWith('voiceExtras')) refreshFetchHook();
      if (path === 'extraSounds') {
        try { top.localStorage.removeItem('stipn.soundNames5'); } catch { /* 忽略 */ }
        packNames = null;                      // 名单里那批额外名字跟着重算
        refreshFetchHook();
        installPackRows();                     // 开关一变，音效库跟着并/撤（撤的那一半要刷新页面才干净）
      }
      if (String(path).startsWith('defaultSource')) seedMusicSource();
    } catch { /* 忽略 */ }
  }
  function refreshFetchHook() {
    try { if (top.fetch?.__stipnCapture && originalFetch) top.fetch = originalFetch; } catch { /* 忽略 */ }
    originalFetch = null;
    installFetchHook();
  }

  /** 手动热更新：抓最新脚本就地替换（脚本自己会先 stop 旧版），带 cache-buster 绕开 CDN 缓存 */
  // api: GitHub 的 contents 接口不走 CDN 缓存，永远是最新提交（返回 base64）
  const PATCH_URLS = [
    'https://raw.githubusercontent.com/cone97218-alt/stiphonie-patch/main/dist/stiphonie-patch.js',
    {url: 'https://api.github.com/repos/cone97218-alt/stiphonie-patch/contents/dist/stiphonie-patch.js?ref=main', api: true},
    'https://cdn.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/dist/stiphonie-patch.js',
    'https://fastly.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/dist/stiphonie-patch.js',
    'https://cdn.statically.io/gh/cone97218-alt/stiphonie-patch/main/dist/stiphonie-patch.js',
  ];
  const patchVersionOf = code => /const VERSION = '([^']+)'/.exec(String(code || ''))?.[1] || '';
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
  async function hotUpdate() {
    const before = VERSION;
    const got = [];
    await Promise.all(PATCH_URLS.map(async src => {
      const url = typeof src === 'string' ? src : src.url;
      try {
        // 加时间戳 + no-store：尽量绕开浏览器和 CDN 的缓存
        const res = await (originalFetch || top.fetch).call(top, url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now(), {cache: 'no-store'});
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
    if (!got.length) throw Error('拉不到（网络或代理）');
    got.sort((a, b) => (isNewer(a.v, b.v) ? -1 : isNewer(b.v, a.v) ? 1 : 0));
    const best = got[0];
    if (!isNewer(best.v, before)) {
      if (best.v === before) return {before, now: before, stale: false};
      // 全部源都比本地旧：几乎都是 CDN 还没同步，不是“推送失败”
      return {before, now: before, stale: true, seen: best.v};
    }
    new Function(best.text)();
    return {before, now: top.__stiphoniePatch?.version || best.v, stale: false};
  }

  function panelCSS() {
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
/* 音效规则编辑框：默认折叠，展开后可编辑，大屏一层铺满 */
.stipn-text{display:block;padding:8px 0;border-bottom:1px solid var(--stipn-line,rgba(255,255,255,.14))}
.stipn-text:last-child{border-bottom:0}
.stipn-text.stipn-off{opacity:.35;cursor:default}
.stipn-text-head{display:flex;align-items:center;gap:12px;cursor:pointer;flex-wrap:nowrap}
.stipn-text-head .stipn-name{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stipn-text-head .stipn-val{flex:0 0 auto;white-space:nowrap;text-align:right;font-size:13px;opacity:.7}
.stipn-caret{flex:0 0 14px;opacity:.6;font-size:12px;text-align:center}
.stipn-text-body{margin-top:8px}
.stipn-text-body textarea{width:100%;box-sizing:border-box;font:12px/1.55 ui-monospace,Consolas,monospace;color:inherit;background:var(--stipn-field,rgba(128,128,128,.14));border:1px solid var(--stipn-line,rgba(255,255,255,.18));border-radius:8px;padding:8px;resize:vertical;min-height:120px}
.stipn-text-foot{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}
.stipn-text-foot .stipn-mini{flex:0 0 auto;width:auto;padding:4px 10px;border:1px solid var(--stipn-line,rgba(255,255,255,.18));border-radius:7px;font-size:12px}
.stipn-big{width:min(920px,96vw);height:min(86vh,900px);max-height:none}
.stipn-big-text{flex:1;width:100%;box-sizing:border-box;margin:0;padding:12px;font:13px/1.6 ui-monospace,Consolas,monospace;color:inherit;background:var(--stipn-field,rgba(128,128,128,.12));border:0;border-top:1px solid var(--stipn-line,rgba(255,255,255,.14));resize:none}

.stipn-foot button{flex:1;border:1px solid var(--stipn-line,rgba(255,255,255,.14));background:var(--stipn-chip,rgba(255,255,255,.06));color:inherit;font:inherit;font-size:13px;padding:8px;border-radius:9px;cursor:pointer}
.stipn-foot button:active{transform:scale(.98)}`;
    doc.head.append(style);
  }

  /* ---- 颜色：读酒馆主题，但把透明度去掉（主题是透明/照片壁纸时也能看清） ---- */
  function parseColor(value) {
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
  const colorLum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

  function applyPanelColors(target = panelBox) {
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

    panelBox.style.setProperty('--stipn-bg', `rgba(${base.r},${base.g},${base.b},.9)`);
    panelBox.style.setProperty('--stipn-fg', `rgb(${fg.r | 0},${fg.g | 0},${fg.b | 0})`);
    panelBox.style.setProperty('--stipn-line', `rgba(${ink},${ink},${ink},.14)`);
    panelBox.style.setProperty('--stipn-chip', `rgba(${ink},${ink},${ink},.1)`);
    panelBox.style.setProperty('--stipn-mask', dark ? 'rgba(0,0,0,.5)' : 'rgba(0,0,0,.28)');
  }

  /** 先拿到 Vue：CDN 两个源都试 */
  function loadVue() {
    if (top.Vue?.createApp) return Promise.resolve(top.Vue);
    if (vueLoading) return vueLoading;
    const urls = ['https://cdn.jsdelivr.net/npm/vue@3.5.13/dist/vue.global.prod.js', 'https://unpkg.com/vue@3.5.13/dist/vue.global.prod.js'];
    vueLoading = new Promise((resolve, reject) => {
      const next = i => {
        if (i >= urls.length) return reject(Error('Vue 没下载成功（检查网络或代理）'));
        const s = doc.createElement('script');
        s.src = urls[i];
        s.onload = () => (top.Vue?.createApp ? resolve(top.Vue) : next(i + 1));
        s.onerror = () => next(i + 1);
        doc.head.append(s);
      };
      next(0);
    });
    return vueLoading;
  }

  function buildPanel(Vue) {
    const {h, createApp, reactive} = Vue;
    const self = {tab: PANEL_TABS[0], open: true, version: VERSION};
    return createApp({
      data() { return {tab: self.tab, busy: false, openText: '', bigText: '', draft: '', state: reactive(Object.fromEntries(PANEL_ITEMS.filter(i => i.path).map(i => [i.path, getPath(OPTIONS, i.path)])))}; },
      methods: {
        toggleText(item) {
          this.openText = this.openText === item.path ? '' : item.path;
        },
        bigEdit(item) {
          this.bigText = item.path;
          this.draft = String(this.state[item.path] || '') || defaultSoundRule();
        },
        saveBig() {
          const path = this.bigText;
          this.bigText = '';
          const item = PANEL_ITEMS.find(i => i.path === path);
          if (item) this.set(item, this.draft === defaultSoundRule() ? '' : this.draft);
        },
        set(item, value) {
          if (item.parent && this.state[item.parent] === false) return;   // 总开关关着：子项改了也不认
          if (item.need && !(PLUGIN_NEED[item.need]?.() ?? true)) return;  // 插件那边没开：也不认
          this.state[item.path] = value;
          setPath(OPTIONS, item.path, value);
          savePanel();
          afterPanelChange(item.path);
        },
        run(item) {
          if (item.action === 'gd') {
            const n = Math.max(0, addGdSource());
            const live = seedLive();
            const total = sourceCount();
            top.toastr?.info?.(live
              ? `音源已就位，共 ${total} 条（设置 → 音乐 里能看到）`
              : `已写入 ${n} 条（共 ${total} 条），马上刷新页面让扩展读进去…`, '小手机·补丁', {timeOut: 5000});
            if (!live) setTimeout(() => { try { top.location.reload(); } catch { /* 忽略 */ } }, 1600);
          }
          else if (item.action === 'diagnose') diagnose();
        },
        reset() { resetPanel(); for (const i of PANEL_ITEMS) if (i.path) this.state[i.path] = getPath(OPTIONS, i.path); top.toastr?.info?.('已恢复默认', '小手机·补丁'); },
        /** 「现状」页：按当前开关，用大白话说清楚现在发生了什么、会有什么后果 */
        summary() {
          const on = p => this.state[p] !== false;
          const S = ttsSettings() || {};
          const voiceOn = S.general?.voiceEnabled !== false;
          const mode = S.general?.voiceMode || 'inline';
          const pluginSounds = S.sounds?.enabled === true;
          const pluginBgm = !!(S.music?.bgm && S.music.bgm !== 'off');
          const lines = [], warns = [];
          const pct = Math.round((Number(this.state['waves.scale']) || 1) * 100);
          const color = this.state['waves.color'] || '';

          // 外观
          lines.push(on('waves.enabled')
            ? `声波按钮缩到 ${pct}%，播放时平滑地跟着音量起伏${color ? `，颜色固定 ${color}` : '，颜色跟随主题'}${on('waves.readyDot') || on('waves.playedLine') ? '，还带已播/未播的小标记' : ''}`
            : '声波按钮保持插件原样：大一些、一格一格地跳');

          // 菜单
          lines.push((on('tools.enabled') ? '每层楼的小手机工具按钮收进了酒馆的 ⋯ 菜单' : '小手机工具按钮还在原来的位置')
            + (on('tools.hideDrawInMenu') ? '，点开看不到「生图 / 配图」' : '，点开能看到「生图 / 配图」'));

          // 隐藏楼层
          if (!on('hiddenVoice.enabled')) lines.push('隐藏楼层完全不接管：里面的标签会以 <i-tts>…</i-tts> 原文显示，也不能给它们生成配音');
          else lines.push((on('hiddenVoice.render') ? '隐藏楼层里的标签会正常显示成按钮' : '隐藏楼层里的标签仍然是原文')
            + '，' + (on('hiddenVoice.write') ? '可以给它们生成配音（过程中会临时取消隐藏一两秒，随后自动改回）' : '但不能给它们生成配音'));

          // 注入
          const strip = on('storyPrompt.strip'), all = strip && on('storyPrompt.all');
          lines.push(strip
            ? `写故事那一次请求里，音效、配乐、台词规则都会被剪掉，正文里不会出现任何标签${all ? '；连记忆、人设、知情范围、防截断也一起剪了，正文质量会明显掉' : ''}`
            : '写故事那一次请求保持插件原样，模型会在写正文时顺手写标签');
          const extras = [];
          if (on('voiceExtras.sounds') && pluginSounds) extras.push('音效');
          if (on('voiceExtras.bgm') && pluginBgm) extras.push('配乐');
          lines.push(extras.length
            ? `手动配音（点整楼生成语音 / 重新标注台词）时会顺带补上${extras.join('和')}，回来的标签自动插进正文`
            : '手动配音只会出台词标签，不会补音效或配乐');

          // 音乐
          lines.push(on('defaultSource.enabled')
            ? '如果设置 → 音乐里没有音源，会自动补落月API（QQ音乐 / 网易云）和 GD 音乐台'
            : '不碰设置里的音源');

          // 其他
          const other = [];
          if (on('extraSounds')) other.push('补丁带的 ' + EXTRA_SOUNDS.length + ' 个声音（' + new Set(EXTRA_SOUNDS.map(s => s.n)).size + ' 个名字）已并进音效库，在 设置 → 音效 里也能看到');
          if (on('publicApi')) other.push('目录类插件可以查询哪层楼有语音');
          if (on('captureVoice')) other.push('每次手动配音都会把请求和返回贴在页面底部');
          if (on('debug')) other.push('控制台会打印调试日志');
          if (other.length) lines.push(other.join('；'));

          // 需要提醒的冲突
          if (!voiceOn) warns.push('插件的「正文语音」是关的：声波、配音、写回都不会发生');
          if (strip && voiceOn && mode === 'inline') warns.push('插件现在是「正文里顺手写」，但正文请求的台词规则被剪掉了：正文不会有台词标签，只能靠手动配音补');
          if (on('voiceExtras.sounds') && !pluginSounds) warns.push('「配音时补音效」开着，但插件的「正文音效」是关的，实际不会补');
          if (on('voiceExtras.bgm') && !pluginBgm) warns.push('「配音时补配乐」开着，但插件的「背景音乐」是关的，实际不会补');
          if (strip && voiceOn && !on('voiceExtras.sounds') && !on('voiceExtras.bgm')) warns.push('正文不写标签、配音也不补：整条链上不会有任何标签');
          if (on('hiddenVoice.enabled') && !on('hiddenVoice.write')) warns.push('隐藏楼能看见标签，但配不了音（「允许生成配音」关着）');
          return {lines, warns};
        },
        summaryView() {
          const {lines, warns} = this.summary();
          const row = (text, cls, mark) => h('div', {class: 'stipn-note ' + cls}, [h('span', {class: 'stipn-mark'}, mark), h('span', {}, text)]);
          return [
            ...lines.map(t => row(t, '', '·')),
            ...warns.map(t => row(t, 'stipn-warn', '!')),
          ];
        },
        close() { hidePanel(); },
        async update() {
          if (this.busy) return;
          this.busy = true;
          try {
            const {before, now, stale, seen} = await hotUpdate();
            if (stale) {
              try { top.toastr?.warning?.(`CDN 还没同步（只拿到 v${seen}，当前 v${before}），等一两分钟再点一次`, '小手机·补丁', {timeOut: 7000}); } catch { /* 忽略 */ }
              return;
            }
            try { top.toastr?.info?.(now === before ? `已经是最新：v${now}` : `已更新到 v${now}`, '小手机·补丁', {timeOut: 4000}); } catch { /* 忽略 */ }
            // 新脚本会先停掉旧版（面板跟着关），再打开一次以便看到新版本号
            setTimeout(() => { try { top.__stiphoniePatch?.openPanel?.(); } catch { /* 忽略 */ } }, 700);
          } catch (error) {
            try { top.toastr?.error?.(error.message || '更新失败', '小手机·补丁', {timeOut: 6000}); } catch { /* 忽略 */ }
          } finally { this.busy = false; }
        },
        row(item) {
          const at = this.tab === item.tab;
          if (!at) return null;
          // 总开关关掉、或插件那边的开关没开 → 变灰、点不动
          const offParent = !!item.parent && this.state[item.parent] === false;
          const offPlugin = !!item.need && !(PLUGIN_NEED[item.need]?.() ?? true);
          const off = offParent || offPlugin;
          const cls = 'stipn-row' + (off ? ' stipn-off' : '');
          const hint = (offPlugin ? (NEED_HINT[item.need] || '') : '') || item.hint || '';
          if (item.type === 'button') {
            return h('div', {class: cls, title: hint, onClick: () => { if (!off) this.run(item); }}, [h('span', {class: 'stipn-name'}, item.label), h('span', {class: 'stipn-val'}, '›')]);
          }
          const value = this.state[item.path];
          if (item.type === 'text') {
            // 默认折叠：点标题展开，展开后是普通文本框；「大屏编辑」铺满整个面板
            const open = this.openText === item.path;
            const custom = String(value || '').trim();
            return h('div', {class: cls + ' stipn-text', title: hint, 'data-open': open ? '1' : '0'}, [
              h('div', {class: 'stipn-text-head', onClick: () => { if (!off) this.toggleText(item); }}, [
                h('span', {class: 'stipn-name'}, item.label),
                h('span', {class: 'stipn-val'}, custom ? '已改过' : '用默认的'),
                h('span', {class: 'stipn-caret'}, open ? '▾' : '▸'),
              ]),
              open ? h('div', {class: 'stipn-text-body'}, [
                h('textarea', {
                  rows: item.rows || 10, spellcheck: false, disabled: off,
                  value: custom || defaultSoundRule(),
                  onInput: e => this.set(item, e.target.value || ''),
                }),
                h('div', {class: 'stipn-text-foot'}, [
                  h('button', {type: 'button', class: 'stipn-mini', disabled: off, onClick: () => this.set(item, '')}, '恢复默认'),
                  h('button', {type: 'button', class: 'stipn-mini', disabled: off, onClick: () => this.bigEdit(item)}, '大屏编辑'),
                ]),
              ]) : null,
            ]);
          }
          if (item.type === 'color') {
            return h('label', {class: cls, title: hint}, [
              h('span', {class: 'stipn-name'}, item.label),
              h('span', {class: 'stipn-val'}, value ? value : '跟主题'),
              h('input', {
                type: 'color', value: value || '#7aa2f7', disabled: off,
                onInput: e => this.set(item, e.target.value),
                onChange: e => this.set(item, e.target.value),
              }),
              h('button', {
                type: 'button', class: 'stipn-mini', title: '跟主题', disabled: off,
                onClick: e => { e.preventDefault(); e.stopPropagation(); if (!off) this.set(item, ''); },
              }, '↺'),
            ]);
          }
          if (item.type === 'range') {
            return h('label', {class: cls, title: hint}, [
              h('span', {class: 'stipn-name'}, item.label),
              h('input', {type: 'range', min: item.min, max: item.max, step: item.step, value, disabled: off, onInput: e => this.set(item, Number(e.target.value))}),
              h('span', {class: 'stipn-val'}, String(value) + (item.unit || '')),
            ]);
          }
          return h('label', {class: cls, title: hint}, [
            h('span', {class: 'stipn-name'}, item.label),
            h('input', {type: 'checkbox', checked: !!value, disabled: off, onChange: e => this.set(item, e.target.checked)}),
          ]);
        },
      },
      render() {
        if (this.bigText) {
          return h('div', {class: 'stipn-mask'}, [
            h('div', {class: 'stipn-card stipn-big'}, [
              h('div', {class: 'stipn-head'}, ['大屏编辑：音效规则',
                h('button', {type: 'button', title: '关闭', onClick: () => { this.bigText = ''; }}, '×')]),
              h('textarea', {
                class: 'stipn-big-text', spellcheck: false,
                value: this.draft, onInput: e => { this.draft = e.target.value; },
              }),
              h('div', {class: 'stipn-foot'}, [
                h('button', {type: 'button', onClick: () => { this.draft = defaultSoundRule(); }}, '恢复默认'),
                h('button', {type: 'button', onClick: () => this.saveBig()}, '保存'),
                h('button', {type: 'button', onClick: () => { this.bigText = ''; }}, '取消'),
              ]),
            ]),
          ]);
        }
        return h('div', {class: 'stipn-mask', onClick: e => { if (e.target === e.currentTarget) this.close(); }}, [
          h('div', {class: 'stipn-card'}, [
            h('div', {class: 'stipn-head'}, [
              '手机补丁',
              h('small', 'v' + VERSION),
              h('button', {class: 'stipn-refresh', type: 'button', title: '检查更新', 'data-busy': this.busy ? '1' : '0', onClick: () => this.update()}, '↻'),
              h('button', {type: 'button', title: '关闭', onClick: () => this.close()}, '×'),
            ]),
            h('div', {class: 'stipn-tabs'}, PANEL_TABS.map(t => h('button', {type: 'button', 'data-on': t === this.tab ? '1' : '0', onClick: () => { this.tab = t; }}, t))),
            h('div', {class: 'stipn-body'}, this.tab === '现状' ? this.summaryView() : PANEL_ITEMS.map(item => this.row(item)).filter(Boolean)),
            h('div', {class: 'stipn-foot'}, [h('button', {type: 'button', onClick: () => this.reset()}, '恢复默认'), h('button', {type: 'button', onClick: () => this.close()}, '关闭')]),
          ]),
        ]);
      },
    });
  }

  function openPanel() {
    if (panelApp) { applyPanelColors(); panelBox.style.display = ''; return; }
    loadVue().then(Vue => {
      panelCSS();
      panelBox = doc.createElement('div');
      panelBox.id = 'stipn-panel-box';
      doc.body.append(panelBox);
      panelApp = buildPanel(Vue);
      panelApp.mount(panelBox);
      applyPanelColors();                       // 每次打开都按当前主题重算底色
    }).catch(error => {
      try { top.toastr?.error?.(error.message, '手机补丁'); } catch { /* 忽略 */ }
    });
  }
  function hidePanel() {
    if (!panelBox) return;
    panelBox.style.display = 'none';
  }
  function closePanel() {
    panelApp?.unmount?.();
    panelApp = null;
    panelBox?.remove();
    panelBox = null;
  }

  /** 魔法棒菜单里加一行「手机补丁」（酒馆的菜单可能还没画出来，等一会儿） */
  function mountWand() {
    let tries = 0;
    const mount = () => {
      if (doc.getElementById(WAND_ID)) return;
      const menu = doc.getElementById('extensionsMenu');
      if (!menu) { if (tries++ < 60) setTimeout(mount, 500); return; }
      const box = doc.createElement('div');
      box.className = 'extension_container';
      box.innerHTML = `<div id="${WAND_ID}" class="list-group-item flex-container flexGap5 interactable" tabindex="0"><div class="fa-solid fa-mobile-screen extensionsMenuExtensionButton"></div><span>手机补丁</span></div>`;
      box.firstElementChild.addEventListener('click', openPanel);
      menu.append(box);
    };
    mount();
  }

  /* ------------------------------------------------------------------ *
   * ⑥ 公开接口：按楼层查语音（给目录/楼层管理类插件用）
   *    纯数据：只读 context().chat[...].mes，不碰 DOM、不联网、不合成、不改记录。
   *    真相来源：动态 import 扩展自己的 core/protocol.js（同一份模块、同一个
   *    parseDialogue），所以“接口说有 / 渲染没打标”这种分叉不会出现。
   * ------------------------------------------------------------------ */
  const VOICE_EVENT = 'st-iphoni:voice-changed';
  const VOICE_EVENT_ALT = 'st-iphonie:voice-changed';
  const DEFAULT_FMT = '“{译文}”<tts>{角色}|{情绪}|{文本}</tts>';
  let proto = null;                 // 扩展的 core/protocol.js
  let voiceIndex = null;            // Map<mesId, true>
  let indexDirty = true;
  const readyFloors = new Set();    // 页面上已经出现“已生成/播放中/播完”的楼层（只用于 cached）

  function ttsSettings() {
    try { return liveCtx()?.extensionSettings?.stTtsDialogue || null; } catch { return null; }
  }

  /** 和扩展一致：语音关着、或正文的声波被隐藏时，楼层不会有语音标记 */
  let lastVoicesOn = null;
  function voicesOn() {
    const s = ttsSettings();
    const on = !!s && s.general?.voiceEnabled !== false && s.general?.hideStoryWaves !== true;
    // 开关变了（用户在设置里点的，不会有消息事件）→ 索引作废
    if (on !== lastVoicesOn) { lastVoicesOn = on; indexDirty = true; }
    return on;
  }

  function formatsNow() {
    const s = ttsSettings(), list = [];
    if (s?.presets?.length) {
      if (proto?.knownFormats) { try { return proto.knownFormats(s); } catch { /* 退回自己拼 */ } }
      const active = s.presets.find(p => p.id === s.activePreset);
      if (active?.format) list.push(active.format);
      for (const p of s.presets) if (p?.format) list.push(p.format);
    }
    list.push(DEFAULT_FMT);
    return [...new Set(list)];
  }

  /** 内置的简化判断：扩展模块拿不到时用（规则与 parseDialogue 对齐） */
  function fallbackLines(text) {
    const body = String(text).replace(/```[\s\S]*?(?:```|$)/g, ' ');
    for (const m of body.matchAll(/<(?:i-tts|tts)(?=[\s>])[^<>]*>([^<]{1,6000}?)<\/(?:i-tts|tts)\s*>/gi)) {
      const parts = m[1].replaceAll('｜', '|').split('|');
      if (parts.length < 2 || parts.length > 3) continue;
      const role = parts[0].trim(), said = parts[parts.length - 1].trim();
      if (!role || !said || role.length > 100) continue;
      if (/^\{\{?\s*(?:角色|角色名|role|speaker|char)\s*\}?\}$/iu.test(role)) continue;
      return true;
    }
    return false;
  }

  function textHasVoice(text) {
    if (typeof text !== 'string' || !text || !/<(?:i-tts|tts)(?=[\s>])/i.test(text)) return false;
    if (proto?.parseDialogue) {
      for (const format of formatsNow()) {
        try { if (proto.parseDialogue(text, format).length) return true; } catch { /* 这个格式不认，换下一个 */ }
      }
      return false;
    }
    return fallbackLines(text);
  }

  /** 批量建索引时把格式列表算一次，别每条消息都重算 */
  function textHasVoiceWith(text, formats) {
    if (typeof text !== 'string' || !text || !/<(?:i-tts|tts)(?=[\s>])/i.test(text)) return false;
    if (proto?.parseDialogue) {
      for (const format of formats) {
        try { if (proto.parseDialogue(text, format).length) return true; } catch { /* 换下一个 */ }
      }
      return false;
    }
    return fallbackLines(text);
  }

  const messageText = m => {
    const t = m?.extra?.display_text ?? m?.mes;
    return typeof t === 'string' ? t : '';
  };

  /**
   * 这一楼算不算“有语音”：扩展自己只会 decorate 非隐藏楼层，但补丁开着
   * 「隐藏层配音」（OPTIONS.hiddenVoice）时，隐藏楼层（is_system）照样能配音、
   * 声波也会画出来，所以对目录/楼层管理类插件也要算作有语音——否则它们在目录里
   * 看不到这一层，用户以为配丢了。
   */
  const plannedVoice = m => !!m && !m.is_user && (!m.is_system || hiddenOn()) && textHasVoice(messageText(m));

  function hasFloorVoice(mesId) {
    try {
      const n = Number(mesId);
      if (!Number.isFinite(n) || n < 0) return false;
      if (!voicesOn()) return false;
      const chat = liveCtx()?.chat;
      if (!Array.isArray(chat) || n >= chat.length) return false;
      return plannedVoice(chat[n]);
    } catch { return false; }
  }

  function broadcast(ids) {
    if (!ids.length) return;
    for (const name of [VOICE_EVENT, VOICE_EVENT_ALT]) {
      try { top.dispatchEvent(new top.CustomEvent(name, { detail: { mesIds: ids } })); } catch { /* 忽略 */ }
    }
  }

  function buildVoiceIndex() {
    const live = liveCtx();
    const chat = Array.isArray(live?.chat) ? live.chat : [];
    const next = new Map();
    if (voicesOn()) {
      const formats = formatsNow();                     // 整个索引只算一次
      for (let i = 0; i < chat.length; i++) {
        const m = chat[i];
        if (!m || m.is_user || m.is_system) continue;
        if (textHasVoiceWith(messageText(m), formats)) next.set(i, true);
      }
    }
    const before = voiceIndex;
    voiceIndex = next;
    indexDirty = false;
    if (before) {
      const changed = [];
      for (const id of next.keys()) if (!before.has(id)) changed.push(id);
      for (const id of before.keys()) if (!next.has(id)) changed.push(id);
      broadcast(changed);
    }
    return voiceIndex;
  }

  function markVoiceDirty(mesId) {
    const n = Number(mesId);
    if (voiceIndex && Number.isFinite(n) && n >= 0) {
      // 索引已经建好：只改这一楼，不用整本重扫
      const m = liveCtx()?.chat?.[n];
      if (voicesOn() && plannedVoice(m)) voiceIndex.set(n, true); else voiceIndex.delete(n);
    } else {
      indexDirty = true;
    }
    broadcast(Number.isFinite(n) && n >= 0 ? [n] : []);
  }

  function getVoicedFloors(options) {
    try {
      if (!voicesOn()) return [];
      if (indexDirty || !voiceIndex) buildVoiceIndex();
      let from = -Infinity, to = Infinity;
      if (options && typeof options === 'object') {
        const a = Number(options.from), b = Number(options.to);
        if (Number.isFinite(a)) from = a;
        if (Number.isFinite(b)) to = b;
      }
      return [...voiceIndex.keys()].filter(n => n >= from && n <= to).sort((x, y) => x - y);
    } catch { return []; }
  }

  function getFloorVoiceState(mesId) {
    const n = Number(mesId);
    const available = hasFloorVoice(n);
    return { available, cached: available && readyFloors.has(n) };
  }

  /* 往 window.stIphonie 上挂兼容层：原有字段全部保留，apiVersion 升到 5 */
  const wrappedCache = new WeakMap();      // 同一个原始对象只包一次，别每次读 window.stIphonie 都新建一个

  function wrapPublicApi(raw) {
    if (!raw || typeof raw !== 'object') return raw;
    if (raw.__stipnPublicV5) return raw;
    if (typeof raw.hasFloorVoice === 'function') return raw;   // 扩展哪天自己实现了 v5：用它的，不抢
    const cached = wrappedCache.get(raw);
    if (cached) return cached;
    const api = {
      ...raw,
      apiVersion: Math.max(5, Number(raw.apiVersion) || 0),
      hasFloorVoice,
      getVoicedFloors,
      getFloorVoiceState,
    };
    try { Object.defineProperty(api, '__stipnPublicV5', { value: true, enumerable: false }); } catch { /* 忽略 */ }
    try { Object.defineProperty(api, '__stipnRaw', { value: raw, enumerable: false }); } catch { /* 忽略 */ }
    const frozen = Object.freeze(api);
    wrappedCache.set(raw, frozen);
    return frozen;
  }

  let rawApi = null;
  function installPublicApi() {
    try {
      const desc = Object.getOwnPropertyDescriptor(top, 'stIphonie');
      if (desc?.get) return;                       // 已经是我们的兼容层
      if (desc && 'value' in desc) rawApi = desc.value;
      Object.defineProperty(top, 'stIphonie', {
        configurable: true,                        // 扩展停用时 delete 不会报错
        enumerable: true,
        get() { return rawApi ? wrapPublicApi(rawApi) : undefined; },
        set(value) { rawApi = value; },
      });
    } catch { /* 装不上就算了，不影响其它功能 */ }
  }

  function findExtensionBase() {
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

  async function loadProtocol() {
    try {
      const base = findExtensionBase();
      if (!base) return;
      proto = await import(base + 'core/protocol.js');
      indexDirty = true;
      log('公开接口已接上扩展的解析器：', base);
    } catch (error) {
      console.warn(TAG, '拿不到扩展的解析器，hasFloorVoice 退回内置判断（结果基本一致，但极端写法可能不同）', error?.message || error);
    }
  }

  function observe() {
    const chat = doc.querySelector('#chat');
    if (!chat) return false;
    const mo = new top.MutationObserver(records => {
      let any = false;
      for (const r of records) {
        const host = floorOfMutation(r);
        if (host) { markFloor(Number(host.getAttribute('mesid'))); any = true; continue; }
        for (const n of r.addedNodes || []) {
          if (n.nodeType !== 1) continue;
          if (n.matches?.('.mes[mesid]')) { markFloor(Number(n.getAttribute('mesid'))); any = true; continue; }
          const inside = n.querySelectorAll?.('.mes[mesid]');   // 一次插入多楼（懒加载/整段重画）
          if (inside?.length) {
            for (const mes of inside) markFloor(Number(mes.getAttribute('mesid')));
            any = true;
          }
        }
      }
      if (any) queue();
    });
    mo.observe(chat, { childList: true, subtree: true });
    cleanups.push(() => mo.disconnect());
    return true;
  }

  function start() {
    loadPanel();                               // 面板里存过的选择，先落到 OPTIONS 上
    injectCSS();
    listenEvents();
    watchMenus();
    installHiddenVoice();
    installFetchHook();
    installFloorWatch();
    // 插件可能在我们挂上 fetch 之前就读过 pack.json 了：直接接管它的 packAll，晚到也不会漏
    installPackRows().then(ok => { if (!ok) setTimeout(() => installPackRows(), 2500); });
    const seeded = seedMusicSource(false);
    seedLive();
    if (seeded > 0) setTimeout(() => { try { top.toastr?.info?.(`已加入 ${seeded} 条默认音源（落月API / GD音乐台），刷新一次页面出现在「设置 → 音乐」`, '小手机·补丁', {timeOut: 8000}); } catch { /* 忽略 */ } }, 1200);
    setTimeout(() => { if (seedMusicSource(false) !== 0) seedLive(); }, 4000);   // 插件设置可能还没加载好，再试一次
    if (OPTIONS.publicApi !== false) { installPublicApi(); loadProtocol(); }
    loadCoreRules();
    mountWand();
    let tries = 0;
    const boot = () => {
      if (!doc.head) { if (tries++ < 100) return setTimeout(boot, 100); return; }
      injectCSS();                                   // 一开始 head 还没解析出来时，这里补上
      if (!observe()) {
        if (tries++ < 100) return setTimeout(boot, 100);
        console.warn(TAG, '等不到 #chat：补丁没跑起来（脚本可能在 iframe 里，或这版酒馆的结构不一样）');
        return;
      }
      pass(true);
      setTimeout(() => pass(true), 400);
      setTimeout(() => pass(), 1200);
      console.info(TAG + ' v' + VERSION + ' 已生效：' + [
        OPTIONS.waves.enabled && '声波 ' + Math.round(OPTIONS.waves.scale * 100) + '%',
        OPTIONS.tools.enabled && ('工具按钮进「更多」' + (OPTIONS.tools.hideDrawInMenu ? '（菜单里去掉生图）' : '')),
        OPTIONS.hiddenVoice?.enabled !== false && '隐藏楼层可配音',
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
    // 第一件事就是把 fetch 包装拆掉：后面任何一步出错，都不能让它留在网络上继续抓
    unwrapFetch(top);
    try { clearTimeout(timer); } catch { /* 忽略 */ }
    for (const fn of cleanups.splice(0)) { try { fn(); } catch { /* 忽略 */ } }
    try { removeCSS(); } catch { /* 忽略 */ }
    try { closePanel(); } catch { /* 面板没开或已卸载 */ }
    try { doc.getElementById(PANEL_CSS_ID)?.remove(); } catch { /* 忽略 */ }
    try { doc.getElementById(WAND_ID)?.closest('.extension_container')?.remove(); } catch { /* 忽略 */ }
    try { doc.getElementById(WAND_ID)?.remove(); } catch { /* 忽略 */ }
    try { for (const el of doc.querySelectorAll('.stipn-in-extra')) el.classList.remove('stipn-in-extra'); } catch { /* 忽略 */ }
    try { restorePublicApi(); } catch { /* 忽略 */ }
    try { delete top.__stiphoniePatch; } catch { /* 忽略 */ }
    console.info(TAG + ' 已停用');
  }

  /** 把 window.stIphonie 还原成扩展原来的对象，别留一个空壳兼容层 */
  function restorePublicApi() {
    try {
      const desc = Object.getOwnPropertyDescriptor(top, 'stIphonie');
      if (desc?.get) {
        if (rawApi) Object.defineProperty(top, 'stIphonie', { value: rawApi, writable: true, configurable: true, enumerable: true });
        else delete top.stIphonie;
      }
    } catch { /* 忽略 */ }
  }

  // 热更新：同一页面里重新执行这份脚本时，先把上一版停掉，免得监听和样式叠在一起
  try { top.__stiphoniePatch?.stop?.(); } catch { /* 旧版没有 stop 也没关系 */ }

  top.__stiphoniePatch = { version: VERSION, options: OPTIONS, pass, start, stop, diagnose, hasFloorVoice, getVoicedFloors, getFloorVoiceState, addGdSource, openPanel, resetPanel, hotUpdate, protoReady: () => !!proto, soundNames, findExtensionBase, soundModules: () => ({soundMod: !!soundMod, musicMod: !!musicMod}) };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}
