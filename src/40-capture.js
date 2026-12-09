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
   * 这次配音是哪一层：你点的那颗「小手机工具」按钮就长在那层楼里，
   * 点下去的时候记下它所在的 .mes[mesid] 就够了，不用去猜、也不用扫全表。
   * 自动配音（没点按钮）时才退回到“哪层楼的正文变了”。
   */
  let voiceTarget = -1;
  let voiceBusy = false;         // 一次配音进行中：这期间别的提示不要盖掉小胶囊
  let extrasTarget = null;
  function installFloorWatch() {
    try {
      if (doc.__stipnFloorWatch) return;
      doc.__stipnFloorWatch = true;
      const pick = e => {
        const mes = e.target?.closest?.('.mes[mesid]');
        if (mes) voiceTarget = Number(mes.getAttribute('mesid'));
      };
      top.addEventListener('click', pick, true);
      top.addEventListener('pointerdown', pick, true);
      cleanups.push(() => { try { delete doc.__stipnFloorWatch; } catch { /* 忽略 */ } });
    } catch { /* 忽略 */ }
  }
  /** 请求发出去的那一刻，把这层楼现在的正文记下来，回来时“变了”就说明插件写完了 */
  function noteVoiceTarget() {
    try {
      const chat = liveCtx()?.chat || [];
      const t = Number.isFinite(voiceTarget) && voiceTarget >= 0 && chat[voiceTarget] ? voiceTarget : -1;
      extrasTarget = t >= 0
        ? {floor: t, text: String(chat[t].mes ?? ''), all: null}
        : {floor: -1, text: '', all: chat.map(m => String(m?.mes ?? ''))};
    } catch { extrasTarget = null; }
  }

  /* ------------------------------------------------------------------ *
   * 状态条：页面左上角一个小胶囊，说“配音在跑 / 这次出了多少标签”
   *    配音那一次请求会持续很久，它常驻；点 × 可以收起（不影响请求）。
   *    只在真的有事要说的时候出现，不再用 toastr 刷屏。
   * ------------------------------------------------------------------ */
  let chipTimer = 0;
  function chipBox() {
    let el = doc.getElementById('stipn-chip');
    if (el) return el;
    // 酒馆主题会给 button / div 加 min-height、大内边距（移动端 44px 触控区），
    // 所以这里全部用 !important 钉死成一条，不受主题影响。
    el = doc.createElement('div');
    el.id = 'stipn-chip';
    el.style.cssText = 'position:fixed!important;left:8px!important;top:calc(env(safe-area-inset-top,0px) + 56px)!important;z-index:2147482900!important;display:none;box-sizing:border-box!important;align-items:center!important;gap:6px!important;max-width:calc(100vw - 16px)!important;width:auto!important;height:22px!important;min-height:0!important;max-height:22px!important;padding:0 6px!important;margin:0!important;border-radius:8px!important;background:rgba(18,18,26,.92)!important;color:#e8e8ef!important;border:1px solid #4a4a5e!important;box-shadow:0 4px 12px rgba(0,0,0,.3)!important;font:11.5px/22px system-ui,-apple-system,"PingFang SC",sans-serif!important;white-space:nowrap!important;overflow:hidden!important';
    const text = doc.createElement('span');
    text.setAttribute('data-text', '');
    text.style.cssText = 'display:inline-block!important;height:22px!important;line-height:22px!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;max-width:calc(100vw - 120px)!important;padding:0!important;margin:0!important;font:11.5px/22px system-ui,-apple-system,"PingFang SC",sans-serif!important;color:#e8e8ef!important';
    const log = doc.createElement('button');
    log.type = 'button';
    log.setAttribute('data-log', '');
    log.textContent = '日志';
    log.title = '看这次配音的详细过程';
    log.style.cssText = 'all:unset!important;box-sizing:border-box!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:0 0 auto!important;height:16px!important;min-height:0!important;padding:0 5px!important;border:0!important;border-radius:5px!important;background:#2a2a38!important;color:#e8e8ef!important;font:10px/1 system-ui!important;cursor:pointer!important';
    log.addEventListener('click', () => { try { openExtrasLog(); } catch { /* 忽略 */ } });
    const close = doc.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('data-close', '');
    close.title = '收起（不影响这次请求）';
    close.style.cssText = 'all:unset!important;box-sizing:border-box!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:0 0 auto!important;width:16px!important;height:16px!important;min-height:0!important;padding:0!important;border:0!important;background:none!important;color:#a9a9bd!important;font:14px/1 system-ui!important;cursor:pointer!important';
    close.addEventListener('click', () => hideChip());
    el.append(text, log, close);
    doc.body.append(el);
    // 位置：上次拖到哪就还在哪
    try {
      const saved = JSON.parse(top.localStorage.getItem('stipn.chip.pos') || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        el.style.setProperty('left', Math.max(0, Math.min(saved.left, top.innerWidth - 80)) + 'px', 'important');
        el.style.setProperty('top', Math.max(0, Math.min(saved.top, top.innerHeight - 40)) + 'px', 'important');
      }
    } catch { /* 忽略 */ }
    // 拖动：按住胶囊空白处（不是按钮）拖动，松手后记住位置
    let drag = null;
    el.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      const r = el.getBoundingClientRect();
      drag = {dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId};
      try { el.setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
      e.preventDefault();
    });
    el.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const left = Math.max(0, Math.min(e.clientX - drag.dx, top.innerWidth - el.offsetWidth - 4));
      const topY = Math.max(0, Math.min(e.clientY - drag.dy, top.innerHeight - el.offsetHeight - 4));
      el.style.setProperty('left', left + 'px', 'important');
      el.style.setProperty('top', topY + 'px', 'important');
      e.preventDefault();
    });
    el.addEventListener('pointerup', e => {
      if (!drag) return;
      drag = null;
      try { top.localStorage.setItem('stipn.chip.pos', JSON.stringify({left: el.offsetLeft, top: el.offsetTop})); } catch { /* 忽略 */ }
    });
    return el;
  }

  /** 原生 info/success 弹窗：DOM 一出现就摘掉（别人用 bind 存了 toastr 引用也拦得住） */
  function watchNativeToasts() {
    try {
      const kill = root => {
        for (const el of root.querySelectorAll ? root.querySelectorAll('.toast-info,.toast-success') : []) el.remove();
        if (root.classList && (root.classList.contains('toast-info') || root.classList.contains('toast-success'))) root.remove();
      };
      const mo = new MutationObserver(records => {
        for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) kill(n);
      });
      mo.observe(doc.body, {childList: true, subtree: true});
      cleanups.push(() => mo.disconnect());
    } catch { /* 忽略 */ }
  }

  /**
   * 小胶囊在的时候，把那些“信息类”弹窗全部压掉（info / success）：
   * 插件自己的「正在标注这层的台词」「正在给这条回复配音」「已隐藏…」都在里面。
   * 出错（warning / error）照旧弹，不然出问题就看不见了。
   */
  let toastOrig = null;
  function muteToasts(on) {
    try {
      const t = top.toastr;
      if (!t) return;
      if (on) {
        if (toastOrig) return;
        toastOrig = {info: t.info, success: t.success};
        t.info = function (msg, ...rest) {
          // 补丁自己的提示改走小胶囊；别的（插件/其它扩展）的信息类弹窗直接不弹
          if (String(rest[0] || '') !== '小手机·补丁' || voiceBusy) return;
          try { showChip(String(msg ?? '').replace(/<[^>]+>/g, '')); } catch { /* 忽略 */ }
        };
        t.success = () => undefined;
      } else if (toastOrig) {
        t.info = toastOrig.info;
        t.success = toastOrig.success;
        toastOrig = null;
      }
    } catch { /* 忽略 */ }
  }

  /** 楼层说法：第 N 楼 / 本次配音（没有楼层信息时） */
  const floorLabel = n => (Number.isFinite(n) && n >= 0) ? `第 ${n + 1} 楼` : '本次配音';

  /** 一直挂着，直到点 ×（成功也不自动消失，方便回头看） */
  function showChip(text) {
    try {
      const el = chipBox();
      el.querySelector('[data-text]').textContent = text;
      clearTimeout(chipTimer);
      el.querySelector('[data-close]').style.display = '';
      el.style.display = 'flex';
    } catch { /* 忽略 */ }
  }
  function hideChip() {
    try {
      clearTimeout(chipTimer);
      muteToasts(false);
      doc.getElementById('stipn-chip')?.remove();
    } catch { /* 忽略 */ }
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
      const voicing = isVoicing(url, init?.body);
      if (voicing) { voiceBusy = true; showChip(`${floorLabel(voiceTarget)} 在标注台词`); noteVoiceTarget(); }   // 先亮出来：取音效名单可能要等一下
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
      catch (e) { if (voicing) showChip(`${floorLabel(voiceTarget)} 请求出错（${e && e.message || '网络错误'}）`); throw e; }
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