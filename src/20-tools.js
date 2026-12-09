  /* ------------------------------------------------------------------ *
   * ④ 工具按钮：搬进酒馆原生的「⋯ 更多」容器
   *    有的主题/纯净阅读模式会把这个容器挪到别处，搬过去按钮就跑到左边去了：
   *    搬完量一下位置，跑出这层楼的范围就搬回原位，并且这个主题下不再搬。
   * ------------------------------------------------------------------ */
  function extraHolder(mes) {
    const bar = mes.querySelector('.mes_buttons');
    if (!bar) return null;
    return bar.querySelector('.extraMesButtons')
      || bar.querySelector('[class*="extraMes"]')
      || bar.querySelector('[class*="mes_extra"]');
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
    // 量一下：按钮被容器带出这层楼的范围（左边一截、或跑到楼上楼下去了）就搬回来
    const b = btn.getBoundingClientRect(), m = mes.getBoundingClientRect();
    if (b.width && m.width && (b.left < m.left - 60 || b.right > m.right + 60 || b.top < m.top - 60 || b.top > m.bottom + 60)) {
      btn.classList.remove('stipn-in-extra');
      bar.prepend(btn);
      mes.dataset.stipnKeep = '1';
      log('「更多」容器把这个主题的按钮带偏了，改回原位');
    }
  }
