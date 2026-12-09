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
      隐藏层配音: OPTIONS.hiddenVoice?.enabled !== false,
      待恢复的隐藏: recGet(),
    };
    console.info(TAG + ' 自检', info);
    if (top.toastr) top.toastr.info('v' + VERSION + ' · 楼层 ' + info.楼层数 + ' · 按钮 ' + info.插件工具按钮 + ' · 已搬 ' + info.已搬进更多, '小手机补丁', { timeOut: 8000 });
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

  /** 盯着 #chat：懒加载、整段重画之后，只把真正变动的那几层重新过一遍 */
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

  function pass(force = false) {
    const chat = doc.querySelector('#chat');
    if (!chat) return;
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
    // DOM 那遍要不要全量
    for (const name of ['MESSAGE_RECEIVED', 'MESSAGE_EDITED', 'MESSAGE_SWIPED', 'MESSAGE_DELETED', 'CHAT_CHANGED']) {
      on(name, id => {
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