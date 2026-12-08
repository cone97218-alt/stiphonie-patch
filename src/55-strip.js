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
  let extrasTrace = [];

  /** 把这次音效写回的过程追加到页面底部的抓包框里（开着的时候才有） */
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

  /** 配乐/音效规则里要看“这层楼正文有没有标签”时用的楼层：最近的角色回复 */
  function voiceFloor() {
    const chat = liveCtx()?.chat || [];
    const isReply = i => !!chat[i] && !chat[i].is_user && !chat[i].is_system;
    if (Number.isFinite(lastMesid) && lastMesid >= 0 && isReply(lastMesid)) return lastMesid;
    for (let i = chat.length - 1; i >= 0; i--) if (isReply(i)) return i;
    return -1;
  }

  /**
   * 插件写完某层楼的正文时会调 ctx.updateMessageBlock(id, message)（host-pictures 的 redrawMessage）。
   * 包一层就能拿到**确切楼层号**，不用猜。
   */
  let lastBlockId = -1, lastBlockAt = 0;
  const noteBlock = id => {
    const n = Number(id);
    if (!Number.isFinite(n) || n < 0) return;
    lastBlockId = n;
    lastBlockAt = Date.now();
  };

  /**
   * 酒馆的 SillyTavern.getContext() 每调一次都返回**新对象**，所以不能包返回值的某个实例；
   * 要包 getContext 本身，让每次返回的对象里那个 updateMessageBlock 都换成我们的。
   * 插件 redrawMessage 里写的是 context().updateMessageBlock(...)，每次调用都会经过这里。
   */
  function installBlockWatch() {
    try {
      const st = top.SillyTavern;
      if (!st || typeof st.getContext !== 'function') return false;
      if (st.getContext.__stipnWatch) return true;
      const orig = st.getContext;
      const wrapped = function (...args) {
        const ctx = orig.apply(this, args);
        try {
          if (ctx && typeof ctx.updateMessageBlock === 'function' && !ctx.updateMessageBlock.__stipnWatch) {
            const fn = ctx.updateMessageBlock;
            const mine = function (id, message, ...rest) {
              noteBlock(id);
              return fn.call(this, id, message, ...rest);
            };
            mine.__stipnWatch = true;
            ctx.updateMessageBlock = mine;
          }
        } catch { /* 对象冻住就算了 */ }
        return ctx;
      };
      wrapped.__stipnWatch = true;
      st.getContext = wrapped;
      log('已接管 SillyTavern.getContext，能直接拿到写入的楼层号');
      return true;
    } catch { return false; }
  }

  /** 万一 getContext 包不上（对象被冻住）：退一步看 DOM，哪个 .mes 被整个重画了就是哪层 */
  function installDomWatch() {
    try {
      if (installBlockWatch()) return;
      const chat = doc.getElementById('chat');
      if (!chat || chat.__stipnBlockWatch) return;
      chat.__stipnBlockWatch = true;
      const mo = new MutationObserver(records => {
        for (const r of records) {
          const host = r.target?.closest?.('.mes[mesid]') || r.target?.parentElement?.closest?.('.mes[mesid]');
          if (host) noteBlock(host.getAttribute('mesid'));
        }
      });
      mo.observe(chat, {childList: true, subtree: true});
      cleanups.push(() => { mo.disconnect(); try { delete chat.__stipnBlockWatch; } catch { /* 忽略 */ } });
      log('没能接管 getContext，改用 DOM 观察楼层变化');
    } catch { /* 忽略 */ }
  }
  /** 最近这一分钟内插件刚重画过的那层楼（配音写完就在这儿） */
  const recentBlock = () => (lastBlockId >= 0 && Date.now() - lastBlockAt < 120000 ? lastBlockId : -1);

  /** 插件的显示开关：音效 / 背景音乐 / 隐藏正文声波，任何一个关着，标签写进正文也不会显示 */
  function renderSwitches() {
    const s = ttsSettings() || {};
    return {
      sounds: s.sounds?.enabled === true,
      bgm: !!s.music?.bgm && s.music.bgm !== 'off',
      hidden: s.general?.hideStoryWaves === true,
    };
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
    if (!sounds.length && !bgm) { extrasTrace.push('没有可写的标签'); appendCatchTrace(); return; }
    // 楼层号等插件自己报（updateMessageBlock）；报之前先等着，不猜
    extrasJob = {floor: -1, floors: [], rows, sounds, bgm, before: '', last: 0};
    appendCatchTrace();
    waitExtras(extrasJob, Date.now());
  }

  /** 在候选楼层里找“插件已经把台词写进去”的那一层 */
  function findWritten(job) {
    const chat = liveCtx()?.chat || [];
    for (const i of job.floors) {
      const m = chat[i];
      if (!m || m.is_user || m.is_system) continue;
      const text = String(m.mes ?? '');
      if (job.rows.length ? job.rows.every(r => text.includes(r.voiced)) : text) return i;
    }
    return -1;
  }

  /** 等插件报楼层号并写完正文（写完会调 updateMessageBlock，那一行拿到的是确切楼层） */
  function waitExtras(job, started) {
    if (extrasJob !== job) return;
    try { waitExtrasTick(job, started); } catch (e) { extrasJob = null; warn('等待台词落盘', e); }
  }

  function waitExtrasTick(job, started) {
    const chat = liveCtx()?.chat || [];
    // 这次开始之后插件报的号才算数；报的是 user/系统楼层就不认
    if (lastBlockId >= 0 && lastBlockAt >= started - 1000 && chat[lastBlockId] && !chat[lastBlockId].is_user && !chat[lastBlockId].is_system) {
      if (job.floor !== lastBlockId) {
        job.floor = lastBlockId;
        job.floors = [lastBlockId];
        job.before = '';
        job.last = 0;
        extrasTrace.push(`插件报来第 ${lastBlockId + 1} 楼`); appendCatchTrace();
      }
    }
    const hit = findWritten(job);
    if (hit >= 0) {
      job.floor = hit;
      const text = String(chat[hit]?.mes ?? '');
      if (text !== job.before) { job.last = Date.now(); job.before = text; }
    }
    const done = job.rows.length
      ? hit >= 0 && job.last && Date.now() - job.last > 500
      // 只有标签、没有台词行：等插件报号就够了
      : job.floor >= 0 && Date.now() - started > 1500;
    if (done) {
      extrasTrace.push(`写到第 ${job.floor + 1} 楼（角色回复）`); appendCatchTrace();
      extrasJob = null; commitExtras(job); return;
    }
    if (Date.now() - started > 90000) {
      extrasTrace.push(job.floor >= 0 ? '等台词落盘超时（90 秒），仍然试着写' : '等了 90 秒也没收到插件的楼层号，这次不写');
      appendCatchTrace();
      extrasJob = null;
      if (job.floor >= 0) commitExtras(job);
      return;
    }
    setTimeout(() => waitExtras(job, started), 300);
  }

  /**
   * 把音效标签排进正文（纯函数，不写任何东西）。
   * job: {rows: [{said, voiced}], sounds: [{said, n, tag, row}], bgm: string}
   * 返回 {text, added, skipped}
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
  /* @pure-end */

  function commitExtras(job) {
    try {
      const c = liveCtx(), m = c?.chat?.[job.floor];
      if (!m) return;
      // 绝不往 user / 系统楼层写：转述局面下两边文字一样，认错就会写错地方
      if (m.is_user || m.is_system) { extrasTrace.push('目标楼层是 user 消息，放弃写入'); appendCatchTrace(); return; }
      const plan = planExtras(m.mes, job);
      const text = plan.text, added = plan.added, skipped = plan.skipped;
      extrasTrace.push(`写入：新增 ${added} 个，正文里已有 ${skipped} 个`); appendCatchTrace();
      if (!added) return;
      m.mes = text;
      if (Array.isArray(m.swipes) && m.swipe_id != null) m.swipes[m.swipe_id] = text;
      try { c.updateMessageBlock?.(job.floor, m); } catch (e) { warn('重画楼层', e); }
      Promise.resolve(c.saveChat?.()).catch(e => warn('保存聊天', e, {toast: true}));
      // 写完回头看一眼：插件如果又用自己的版本覆盖回去，这里会显示“被覆盖”
      setTimeout(() => {
        try {
          const now = String(liveCtx()?.chat?.[job.floor]?.mes ?? '');
          const mine = [...job.sounds.map(s => s.tag), job.bgm].filter(t => t && now.includes(t)).length;
          extrasTrace.push(`复核：正文里还有 ${mine} 个标签${mine ? '' : '（被插件覆盖回去了）'}`); appendCatchTrace();
        } catch (e) { warn('复核正文', e); }
      }, 1500);
      try { top.toastr?.info?.(added > 1 ? `顺手写进 ${added} 个音效/配乐标签` : '顺手写进 1 个音效/配乐标签', '小手机·补丁', {timeOut: 5000}); } catch { /* 没装 toastr 就算了 */ }
    } catch (e) { warn('写回标签', e, {toast: true}); }
  }