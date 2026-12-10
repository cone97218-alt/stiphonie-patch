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
  // 插件自己写正文不会拖这么久：过了这个时间正文还"没变"，就按内容对不对上来认楼层
  const GRACE_MS = 2800;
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
    // 排查用：把"哪层楼真的变了"记下来（只有开着抓包时才看得见）
    if (!job.seen) job.seen = new Set();
    for (let i = 0; i < chat.length; i++) {
      if (!changed(i) || job.seen.has(i)) continue;
      job.seen.add(i);
      extrasTrace.push(`第 ${i + 1} 楼变了：${String(all[i] ?? '').length} → ${String(chat[i]?.mes ?? '').length} 字`);
      appendCatchTrace();
    }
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
    // ③ 正文"没变"也算写完：重新标注同一段正文时，插件写回去的常常和原来一模一样
    //    （同样的台词、同样的标签），字数不变 → 靠"变了"永远等不到。
    //    这时按"这层楼里能和这次回答对上的台词有多少"来认楼层，够 60% 才算。
    if (floor < 0 && Date.now() - started >= GRACE_MS) {
      const guess = floorByMatch(chat, job, t);
      if (guess >= 0) {
        floor = guess;
        extrasTrace.push(`第 ${guess + 1} 楼正文没变，但这次的台词有 ${Math.round(job.score * 100)}% 对得上（插件重标后内容一样）→ 直接写`);
        appendCatchTrace();
      }
    }
    if (floor >= 0) {
      extrasTrace.push(`写到第 ${floor + 1} 楼`); appendCatchTrace();
      if (writeExtras(job, floor)) watchFloor(job, floor);
      return;
    }
    if (Date.now() - started >= WAIT_MS) {
      extrasTrace.push(`等了 ${WAIT_MS / 1000} 秒：${why}，这次不写`);
      extrasTrace.push(`现在各层长度：${chat.map((m, i) => `${i + 1}:${String(m?.mes ?? '').length}`).join(' ')}`);
      extrasTrace.push(`台词行 ${job.rows.length} 条；点过的楼层：${t?.floor >= 0 ? t.floor + 1 : '无'}`);
      appendCatchTrace();
      notice(job.summary + ` · 没写进去（${why}）`);
      return;
    }
    setTimeout(() => waitFloor(job, started), 400);
  }

  /**
   * 写进去以后再盯 30 秒：有些流程在合成阶段还会再写一次正文，把刚插进去的标签冲掉。
   * 发现被冲掉就悄悄再插一次，最多两次。
   */
  function watchFloor(job, floor) {
    const since = Date.now();
    let tries = 0;
    const timer = setInterval(() => {
      try {
        if (Date.now() - since > 30000 || tries >= 2) { clearInterval(timer); return; }
        const c = liveCtx(), m = c?.chat?.[floor];
        if (!m || m.is_user || m.is_system) { clearInterval(timer); return; }
        const plan = planExtras(String(m.mes ?? ''), job);
        if (!plan.added) return;                 // 标签还在，什么都不用做
        tries++;
        m.mes = plan.text;
        if (Array.isArray(m.swipes) && m.swipe_id != null) m.swipes[m.swipe_id] = plan.text;
        try { c.updateMessageBlock?.(floor, m); } catch { /* 忽略 */ }
        try { Promise.resolve(c.saveChat?.()).catch(() => { /* 忽略 */ }); } catch { /* 忽略 */ }
        extrasTrace.push(`⚠ 第 ${floor + 1} 楼又被改写、标签被冲掉了 → 已重新插入（第 ${tries} 次）`);
        appendCatchTrace();
      } catch { try { clearInterval(timer); } catch { /* 忽略 */ } }
    }, 900);
    cleanups.push(() => { try { clearInterval(timer); } catch { /* 忽略 */ } });
  }

  /**
   * 正文没变时认楼层：这层楼里能和这次回答对上的台词占多少。
   * 点过的那层优先；否则只在最近 6 层里找（够 60% 才算），绝不乱写到别处。
   */
  function floorByMatch(chat, job, t) {
    const score = text => {
      if (job.rows.length) {
        const hit = job.rows.filter(r => rowIn(text, r)).length;
        return hit / job.rows.length;
      }
      const plain = normText(text);
      const ok = job.sounds.filter(s => {
        const said = normText(String(s?.said || ''));
        return said.length >= 4 && plain.includes(said);
      }).length;
      return job.sounds.length ? ok / job.sounds.length : 0;
    };
    const fits = i => {
      const m = chat[i];
      if (!m || m.is_user || m.is_system) return -1;
      const s = score(String(m.mes ?? ''));
      return s >= 0.6 ? s : -1;
    };
    let best = -1, bestScore = 0;
    if (t?.floor >= 0) {
      const s = fits(t.floor);
      if (s >= 0) { job.score = s; return t.floor; }
    }
    for (let i = chat.length - 1; i >= Math.max(0, chat.length - 6); i--) {
      const s = fits(i);
      if (s > bestScore) { bestScore = s; best = i; }
    }
    job.score = bestScore;
    return best;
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
    // 排查用：请求这一刻每层楼多长、当时点过哪层（只有开着抓包时才看得见）
    const snapAll = Array.isArray(extrasTarget?.all) ? extrasTarget.all : [];
    extrasTrace.push(`请求时快照：共 ${snapAll.length} 层（长度：${snapAll.slice(0, 40).map((t, i) => `${i + 1}:${String(t ?? '').length}`).join(' ')}${snapAll.length > 40 ? ' …' : ''}）`);
    extrasTrace.push(`点过的楼层：${extrasTarget?.floor >= 0 ? extrasTarget.floor + 1 : '无'}`);
    // 最近几层长什么样：能不能看出哪一层是这次要写的那层
    try {
      const chat = liveCtx()?.chat || [];
      const tail = [];
      for (let i = Math.max(0, chat.length - 8); i < chat.length; i++) {
        const m = chat[i];
        const kind = m?.is_user ? 'user' : m?.is_system ? '隐藏' : '回复';
        const text = String(m?.mes ?? '');
        tail.push(`${i + 1}:${kind} ${text.length} 字「${text.replace(/[\r\n]+/g, ' ').slice(0, 14)}」`);
      }
      extrasTrace.push(`最近 8 层：${tail.join(' · ') || '（没有）'}`);
    } catch { /* 忽略 */ }
    extrasTrace.push(`标签：${summary}`);
    appendCatchTrace();
    waitFloor({rows, sounds, bgm, summary}, Date.now());
  }

  function writeExtras(job, floor) {
    try {
      const c = liveCtx(), m = c?.chat?.[floor];
      if (!m) { extrasTrace.push(`第 ${floor + 1} 楼不存在，放弃`); appendCatchTrace(); return; }
      // 绝不往 user / 系统楼层写：转述局面下两边文字一样，认错就会写错地方
      if (m.is_user || m.is_system) { extrasTrace.push('目标楼层是 user 消息，放弃写入'); appendCatchTrace(); return false; }
      const plan = planExtras(m.mes, job);
      if (!plan.added) {
        extrasTrace.push(`第 ${floor + 1} 楼：正文里已经有这些标签（${plan.skipped} 个），不用再写`);
        appendCatchTrace();
        notice(job.summary + ' · 正文里已经有了');
        return false;
      }
      m.mes = plan.text;
      if (Array.isArray(m.swipes) && m.swipe_id != null) m.swipes[m.swipe_id] = plan.text;
      try { c.updateMessageBlock?.(floor, m); } catch (e) { warn('重画楼层', e); }
      try { Promise.resolve(c.saveChat?.()).catch(e => warn('保存聊天', e, {toast: true})); } catch (e) { warn('保存聊天', e); }
      extrasTrace.push(`第 ${floor + 1} 楼：新增 ${plan.added} 个标签，正文里已有 ${plan.skipped} 个`);
      appendCatchTrace();
      notice(job.summary + ` · 已写回 ${plan.added}`);
      return true;
    } catch (e) { warn('写回标签', e, {toast: true}); return false; }
  }
