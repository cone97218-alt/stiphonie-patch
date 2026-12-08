/* ------------------------------------------------------------------ *
 * ⑦-2 音效写回：认楼层 → 等插件写完台词 → 把标签插进正文
 *    楼层号只认插件自己报的（它写完正文会调 ctx.updateMessageBlock），
 *    包的是 SillyTavern.getContext 本身——酒馆每次都返回新对象，包实例没用。
 * ------------------------------------------------------------------ */
  let extrasJob = null;          // 当前正在等的这次写回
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