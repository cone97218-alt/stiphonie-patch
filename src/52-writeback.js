/* ------------------------------------------------------------------ *
 * ⑦-2 音效写回：等插件把台词写进楼层 → 把音效/配乐标签插进去
 *    只认一个事实：这次配音的台词已经出现在某层楼的正文里（楼层就是这么认的，
 *    不猜、不等插件回调、不盯 DOM）。15 秒还找不到就放弃并说明原因。
 * ------------------------------------------------------------------ */
  let extrasTrace = [];
  let extrasJobInfo = null;      // {done,total}：菜单标签上显示配音进度

  /** 小胶囊上那个「日志」按钮：把这次的过程摊出来看 */
  function openExtrasLog() {
    try {
      const text = ['【本次配音 · 写回过程】', ...(extrasTrace.length ? extrasTrace : ['（这次还什么都没发生）'])].join('\n');
      showCatch(text, '', `配音日志 · v${VERSION}`);
    } catch { /* 忽略 */ }
  }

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
   *   ① 点过按钮 → 就是你点的那一层（请求发出时记下的那层，正文变了才算写完）
   *   ② 自动配音（没点按钮）→ 哪层楼的正文变了就是哪层
   * 不再从下往上扫全表、也不数命中条数。
   */
  const WAIT_MS = 15000;
  function waitFloor(job, started) {
    const chat = liveCtx()?.chat || [];
    const t = extrasTarget;
    let floor = -1, why = '不知道这次配音是哪一层';
    const looksVoiced = text => !job.rows.length || job.rows.some(r => rowIn(text, r));
    let done = 0;
    if (t?.floor >= 0) {
      const m = chat[t.floor];
      if (!m || m.is_user || m.is_system) why = '那一层不是角色回复';
      else {
        const text = String(m.mes ?? '');
        done = job.rows.filter(r => rowIn(text, r)).length;
        if (text === t.text) why = '正文还没变（插件还没写进去）';
        else if (!looksVoiced(text)) why = '正文变了，但对不上这次配音的台词（可能被别的操作改了）';
        else floor = t.floor;
      }
    } else if (t?.all) {
      for (let i = chat.length - 1; i >= 0; i--) {
        const m = chat[i];
        if (!m || m.is_user || m.is_system) continue;
        const text = String(m.mes ?? '');
        if (text === String(t.all[i] ?? '')) continue;
        if (looksVoiced(text)) { floor = i; done = job.rows.filter(r => rowIn(text, r)).length; break; }
      }
      if (floor < 0) why = '没有哪层楼的正文变了';
    }
    if (floor >= 0) {
      extrasTrace.push(`写到第 ${floor + 1} 楼`); appendCatchTrace();
      writeExtras(job, floor);
      return;
    }
    // 进度：这一层楼里已经落盘了几句台词
    if (job.rows.length && done !== job.done) {
      job.done = done;
      if (extrasJobInfo) extrasJobInfo.done = done;
      showChip(`${job.label} 在生成语音（${done}/${job.rows.length}）`);
    }
    if (Date.now() - started >= WAIT_MS) {
      extrasTrace.push(`等了 ${WAIT_MS / 1000} 秒：${why}，这次不写`);
      appendCatchTrace();
      voiceBusy = false;
      extrasJobInfo = null;
      showChip(`${job.label} 没写进去（${why}）`);
      return;
    }
    setTimeout(() => waitFloor(job, started), 400);
  }

  function maybeExtras(answer) {
    const {rows, sounds, bgm} = readExtras(answer);
    const label = floorLabel(extrasTarget?.floor ?? -1);
    extrasTrace = [`楼层：${label}`, `解析：台词行 ${rows.length} 条，音效 ${sounds.length} 个，配乐 ${bgm ? 1 : 0}`];
    const sw = renderSwitches();
    extrasTrace.push(`插件开关：音效${sw.sounds ? '开' : '关'}，背景音乐${sw.bgm ? '开' : '关'}，隐藏正文声波${sw.hidden ? '开' : '关'}`);
    if (sw.hidden) extrasTrace.push('⚠ 插件里「隐藏正文声波」开着：音效和配乐写了也不会显示');
    else if (!sw.sounds && !sw.bgm) extrasTrace.push('⚠ 插件里音效和背景音乐都关着：写了也不会显示');
    else if (sounds.length && !sw.sounds) extrasTrace.push('⚠ 插件里音效关着：音效标签写了也不会显示');
    else if (bgm && !sw.bgm) extrasTrace.push('⚠ 插件里背景音乐关着：配乐标签写了也不会显示');
    if (!sounds.length && !bgm) {
      extrasTrace.push('没有可写的标签');
      appendCatchTrace();
      showChip(`${label} 在生成语音（${rows.length} 台词 · 没有音效）`);
      return;
    }
    const summary = `${rows.length} 台词 · ${sounds.length} 音效${bgm ? ' · 1 配乐' : ''}`;
    extrasTrace.push(`标签：${summary}`);
    appendCatchTrace();
    showChip(`${label} 在生成语音（0/${rows.length}）`);
    extrasJobInfo = {done: 0, total: rows.length};
    waitFloor({rows, sounds, bgm, summary, label, done: -1}, Date.now());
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
        voiceBusy = false;
        extrasJobInfo = null;
        showChip(`${job.label} 已写回 · 正文里已经有这些标签`);
        return;
      }
      m.mes = plan.text;
      if (Array.isArray(m.swipes) && m.swipe_id != null) m.swipes[m.swipe_id] = plan.text;
      try { c.updateMessageBlock?.(floor, m); } catch (e) { warn('重画楼层', e); }
      try { Promise.resolve(c.saveChat?.()).catch(e => warn('保存聊天', e, {toast: true})); } catch (e) { warn('保存聊天', e); }
      extrasTrace.push(`第 ${floor + 1} 楼：新增 ${plan.added} 个标签，正文里已有 ${plan.skipped} 个`);
      appendCatchTrace();
      voiceBusy = false;
      extrasJobInfo = null;
      showChip(`${job.label} 已写回 ${plan.added}（${job.summary}）`);
    } catch (e) { warn('写回标签', e, {toast: true}); }
  }
