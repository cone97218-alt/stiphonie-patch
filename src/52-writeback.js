/* ------------------------------------------------------------------ *
 * ⑦-2 音效写回：等插件把台词写进楼层 → 把音效/配乐标签插进去
 *    只认一个事实：这次配音的台词已经出现在某层楼的正文里（楼层就是这么认的，
 *    不猜、不等插件回调、不盯 DOM）。15 秒还找不到就放弃并说明原因。
 * ------------------------------------------------------------------ */
  let extrasTrace = [];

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

  /** 这次配音落到哪层楼：按命中台词条数挑，从新到旧 */
  function bestFloor(job) {
    const chat = liveCtx()?.chat || [];
    const total = job.rows.length;
    let best = {i: -1, hit: 0, missed: []};
    for (let i = chat.length - 1; i >= 0; i--) {
      const m = chat[i];
      if (!m || m.is_user || m.is_system) continue;
      const text = String(m.mes ?? '');
      if (!total) { if (text.trim()) return {i, hit: 0, missed: []}; continue; }
      const missed = job.rows.filter(r => !rowIn(text, r));
      const hit = total - missed.length;
      if (hit > best.hit) best = {i, hit, missed};
      if (hit === total) break;                 // 全中，不用再看
    }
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
      showChip(`${rows.length} 台词 · 0 音效`);
      return;
    }
    const summary = `${rows.length} 台词 · ${sounds.length} 音效${bgm ? ' · 1 配乐' : ''}`;
    extrasTrace.push(`标签：${summary}`);
    appendCatchTrace();
    showChip(summary, {sticky: true});     // 回答已经回来了：先把数字亮出来，写不写得进去另算
    waitFloor({rows, sounds, bgm, summary}, Date.now());
  }

  /**
   * 插件写完正文就落盘了，等它（最多 15 秒）。
   * 判定不再要求“每条台词都出现”——16 条里只要有一条措辞对不上就整次判负太苛刻：
   * 命中过半就认，全中立刻用。
   */
  const WAIT_MS = 15000;
  function waitFloor(job, started) {
    const best = bestFloor(job);
    const total = job.rows.length;
    const need = total ? Math.max(1, Math.ceil(total * 0.5)) : 1;
    const waited = Date.now() - started;
    if (best.i >= 0 && (best.hit >= total || (best.hit >= need && waited > 3000))) {
      if (best.missed.length) {
        extrasTrace.push(`第 ${best.i + 1} 楼命中 ${best.hit}/${total} 条台词；没对上的：`
          + best.missed.slice(0, 3).map(r => (r.said || '').slice(0, 18)).join('｜'));
      } else {
        extrasTrace.push(`第 ${best.i + 1} 楼：${total ? total + ' 条台词全对上' : '正文里已出现这次配音'}`);
      }
      writeExtras(job, best.i);
      return;
    }
    if (waited >= WAIT_MS) {
      extrasTrace.push(total
        ? `等了 ${WAIT_MS / 1000} 秒，正文里最多只对上 ${best.hit}/${total} 条台词，这次不写`
        : `等了 ${WAIT_MS / 1000} 秒，正文里一直没出现这次配音的台词，这次不写`);
      appendCatchTrace();
      showChip(job.summary + ' · 没找到落盘的台词', {sticky: true});
      return;
    }
    setTimeout(() => waitFloor(job, started), 400);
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
        showChip(job.summary + ' · 正文里已经有了');
        return;
      }
      m.mes = plan.text;
      if (Array.isArray(m.swipes) && m.swipe_id != null) m.swipes[m.swipe_id] = plan.text;
      try { c.updateMessageBlock?.(floor, m); } catch (e) { warn('重画楼层', e); }
      try { Promise.resolve(c.saveChat?.()).catch(e => warn('保存聊天', e, {toast: true})); } catch (e) { warn('保存聊天', e); }
      extrasTrace.push(`第 ${floor + 1} 楼：新增 ${plan.added} 个标签，正文里已有 ${plan.skipped} 个`);
      appendCatchTrace();
      showChip(job.summary + ` · 已写回 ${plan.added}`);
    } catch (e) { warn('写回标签', e, {toast: true}); }
  }
