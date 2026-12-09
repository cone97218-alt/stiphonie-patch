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
