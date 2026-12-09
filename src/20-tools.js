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
   * ④-2 工具菜单整理：把「更多语音操作」里的东西提出来，按固定顺序排
   *    顺序：标注台词 / 台词小窗 / 整楼播放 / 整楼生成语音 / 从这层看视觉小说
   *    顺便把楼层号（和配音进度）写进标签里。
   * ------------------------------------------------------------------ */
  const TOOL_ORDER = ['重新标注台词', '台词小窗', '整楼播放', '整楼生成语音', '从这层看视觉小说'];
  const TOOL_NAME = {'重新标注台词': '标注台词'};

  function toolLabel(btn) {
    const raw = btn.dataset.stipnName || btn.textContent.trim();
    const name = TOOL_NAME[raw] || raw;
    if (!voiceBusy) return name;                       // 没在配音：后面什么都不挂
    if (raw === '重新标注台词') return `${name} · ${floorLabel(voiceTarget)}`;
    if (raw === '整楼生成语音') {
      const p = typeof extrasJobInfo === 'object' && extrasJobInfo ? ` ${extrasJobInfo.done}/${extrasJobInfo.total}` : '';
      return `${name} · ${floorLabel(voiceTarget)}${p}`;
    }
    return name;
  }

  function installToolsMenuMerge() {
    try {
      if (doc.__stipnToolMenu) return;
      doc.__stipnToolMenu = true;
      const style = doc.createElement('style');
      style.id = 'stipn-menu-guard';
      style.textContent = '.sttts-context-menu:not([data-stipn-ready]){visibility:hidden!important}';
      doc.head?.append(style);
      cleanups.push(() => { try { style.remove(); } catch { /* 忽略 */ } });
      const byName = (list, name) => list.find(b => (b.dataset.stipnName || b.textContent.trim()) === name);
      const merge = menu => {
        const btns = [...menu.querySelectorAll('button[role="menuitem"]')];
        const more = byName(btns, '更多语音操作');
        if (!more) return;
        btns.forEach(b => { if (!b.dataset.stipnName) b.dataset.stipnName = b.textContent.trim(); });
        more.click();                       // 展开子菜单（插件会把菜单内容换掉）
        setTimeout(() => {
          try {
            const sub = doc.querySelector('.sttts-context-menu');
            if (!sub) return;
            const subs = [...sub.querySelectorAll('button[role="menuitem"]')];
            if (!subs.length) return;
            subs.forEach(b => { if (!b.dataset.stipnName) b.dataset.stipnName = b.textContent.trim(); });
            const pool = [...subs, ...btns.filter(b => b !== more)];
            const ordered = [];
            for (const name of TOOL_ORDER) { const b = byName(pool, name); if (b && !ordered.includes(b)) ordered.push(b); }
            for (const b of pool) if (!ordered.includes(b)) ordered.push(b);
            sub.textContent = '';
            for (const b of ordered) { b.textContent = toolLabel(b); sub.append(b); }
            sub.dataset.stipnMerged = '1';
            sub.dataset.stipnReady = '1';
          } catch { /* 忽略 */ }
        }, 90);
      };
      const mo = new MutationObserver(() => {
        const menu = doc.querySelector('.sttts-context-menu');
        if (!menu || menu.dataset.stipnMerged === '1') return;
        const btns = [...menu.querySelectorAll('button[role="menuitem"]')];
        if (!btns.some(b => b.textContent.trim() === '更多语音操作')) {
          // 已经是合并后的菜单（或者没有更多语音操作）：只补标签并放出来
          btns.forEach(b => { if (b.dataset.stipnName) b.textContent = toolLabel(b); });
          menu.dataset.stipnReady = '1';
          return;
        }
        // 兜底：1.2 秒后无论如何放出来，别让菜单永远藏着
        setTimeout(() => { for (const m of doc.querySelectorAll('.sttts-context-menu')) m.dataset.stipnReady = '1'; }, 1200);
        merge(menu);
      });
      mo.observe(doc.body, {childList: true, subtree: true});
      cleanups.push(() => mo.disconnect());
    } catch { /* 忽略 */ }
  }
