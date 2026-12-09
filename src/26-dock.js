  /* ------------------------------------------------------------------ *
   * ④-3 楼层工具：原生那颗「小手机工具」藏起来，魔法棒里放一个入口，
   *      点开是我们自己画的菜单（样式照抄插件），每一项转发给插件原生按钮执行。
   * ------------------------------------------------------------------ */
  const DOCK_ID = 'stipn-dock-entry';
  const DOCK_ITEMS = [
    ['标注台词', '重新标注台词'],
    ['台词小窗', '台词小窗'],
    ['整楼播放', '整楼播放'],
    ['整楼生成语音', '整楼生成语音'],
    ['从这层看视觉小说', '从这层看视觉小说'],
  ];
  let dockMenu = null;
  let dockRect = null;
  let floorChatId = '';
  function currentFloor() {
    try {
      const c = liveCtx(), chat = c?.chat || [];
      const id = c?.chatId || '';
      if (id !== floorChatId) { floorChatId = id; voiceTarget = -1; }        // 换聊天：作废
      // 一律用“现在所在的那一层”（屏幕中间），不再用以前点过的旧号
      const els = [...doc.querySelectorAll('#chat .mes[mesid]')];
      if (els.length) {                                                      // 没点过：取屏幕中间那层
        const cy = top.innerHeight / 2;
        let best = null, bestD = Infinity;
        for (const el of els) {
          const r = el.getBoundingClientRect();
          if (r.bottom < 0 || r.top > top.innerHeight) continue;
          const d = Math.abs((r.top + r.bottom) / 2 - cy);
          if (d < bestD) { bestD = d; best = el; }
        }
        if (best) return Number(best.getAttribute('mesid'));
      }
      return chat.length ? chat.length - 1 : -1;
    } catch { return voiceTarget; }
  }      // 最后一次真实的按钮位置

  function closeDockMenu() { try { dockMenu?.remove(); } catch { /* 忽略 */ } dockMenu = null; }

  /** 点我们自己菜单的某一项：等于依次点插件那两个按钮 */
  function dockRun(target, floor) {
    if (target === '重新标注台词') {
      voiceTarget = floor;
      voiceBusy = true;
      extrasJobInfo = {floor, done: 0, total: 0};
      pushLog('配音', '#' + floor + ' 开始标注台词');
      setTimeout(() => { if (voiceBusy && extrasJobInfo && !extrasJobInfo.total) { voiceBusy = false; extrasJobInfo = null; } }, 120000);
    }
    const btn = doc.querySelector(`#chat .mes[mesid="${floor}"] [data-sttts-tools]`);
    if (!btn) { pushLog('错误', '找不到这层的原生工具按钮（先点一下那层楼）'); return; }
    closeDockMenu();
    try { doc.body.classList.add('stipn-forwarding'); } catch { /* 忽略 */ }
    setTimeout(() => { try { doc.body.classList.remove('stipn-forwarding'); } catch { /* 忽略 */ } }, 500);
    btn.click();
    const step = (text, next) => setTimeout(() => {
      try {
        const menu = doc.querySelector('.sttts-context-menu');
        const hit = menu && [...menu.querySelectorAll('button[role="menuitem"]')].find(b => b.textContent.trim() === text);
        if (!hit) { pushLog('错误', '菜单里没找到：' + text); return; }
        hit.click();
        if (next) next();
      } catch { /* 忽略 */ }
    }, 90);
    if (target === '重新标注台词' || target === '台词小窗') step('更多语音操作', () => step(target));
    else step(target);
  }

  function openDockMenu(rect) {
    closeDockMenu();
    if (!rect || !Number.isFinite(rect.left)) {
      rect = dockRect;
      if (!rect) { try { rect = JSON.parse(top.localStorage.getItem('stipn.dock.rect') || 'null'); } catch { /* 忽略 */ } }
      if (!rect) { const w = top.innerWidth, h = top.innerHeight; rect = {left: w / 2 - 40, right: w / 2 + 40, top: h / 2, bottom: h / 2 + 20}; }
    }
    const menu = doc.createElement('div');
    menu.className = 'sttts-context-menu';
    menu.setAttribute('role', 'menu');
    for (const [label, target] of DOCK_ITEMS) {
      const item = doc.createElement('button');
      item.type = 'button';
      item.setAttribute('role', 'menuitem');
      const job = extrasJobInfo;
      const running = voiceBusy && job && Number.isFinite(job.floor) && job.floor >= 0;
      let text = label;
      if (running && target === '重新标注台词') text = label + '中 · #' + job.floor + (job.total ? ' ' + job.done + '/' + job.total : '');
      else if (running && target === '整楼生成语音') text = label + ' · #' + job.floor + ' ' + job.done + '/' + job.total;
      item.textContent = text;
      item.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); dockRun(target, currentFloor()); });
      menu.append(item);
    }
    doc.body.append(menu);
    const saved = (() => { try { return JSON.parse(top.localStorage.getItem('stipn.dock.pos') || 'null'); } catch { return null; } })();
    const place = () => {
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        menu.style.setProperty('position', 'fixed', 'important');
        menu.style.setProperty('left', Math.max(0, Math.min(saved.left, top.innerWidth - 60)) + 'px', 'important');
        menu.style.setProperty('top', Math.max(0, Math.min(saved.top, top.innerHeight - 40)) + 'px', 'important');
        menu.style.setProperty('right', 'auto', 'important');
        menu.style.setProperty('bottom', 'auto', 'important');
        menu.style.setProperty('transform', 'none', 'important');
        return;
      }
      try {
        const r = rect || {left: 8, right: 8, top: 8, bottom: 8};
        const w = menu.offsetWidth || 160, h = menu.offsetHeight || 200;
        const left = Math.max(8, Math.min((r.left + r.right) / 2 - w / 2, top.innerWidth - w - 8));
        let topY = r.top - h - 6;
        if (topY < 8) topY = Math.min(r.bottom + 6, top.innerHeight - h - 8);
        menu.style.setProperty('left', Math.max(8, left) + 'px', 'important');
        menu.style.setProperty('top', Math.max(8, topY) + 'px', 'important');
        menu.style.setProperty('right', 'auto', 'important');
        menu.style.setProperty('bottom', 'auto', 'important');
        menu.style.setProperty('transform', 'none', 'important');
        menu.style.setProperty('position', 'fixed', 'important');
      } catch { /* 忽略 */ }
    };
    place();
    top.requestAnimationFrame?.(place);
    // 拖到哪就记到哪：之后打开都在这个位置
    let drag = null;
    menu.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      const r = menu.getBoundingClientRect();
      drag = {dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId};
      try { menu.setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
      e.preventDefault();
    });
    menu.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const left = Math.max(0, Math.min(e.clientX - drag.dx, top.innerWidth - menu.offsetWidth - 4));
      const topY = Math.max(0, Math.min(e.clientY - drag.dy, top.innerHeight - menu.offsetHeight - 4));
      menu.style.setProperty('position', 'fixed', 'important');
      menu.style.setProperty('left', left + 'px', 'important');
      menu.style.setProperty('top', topY + 'px', 'important');
      e.preventDefault();
    });
    menu.addEventListener('pointerup', e => {
      if (!drag) return;
      drag = null;
      try { top.localStorage.setItem('stipn.dock.pos', JSON.stringify({left: menu.offsetLeft, top: menu.offsetTop})); } catch { /* 忽略 */ }
    });
    dockMenu = menu;
    setTimeout(() => {
      const off = e => { if (!menu.contains(e.target)) { closeDockMenu(); doc.removeEventListener('pointerdown', off, true); } };
      doc.addEventListener('pointerdown', off, true);
    }, 0);
  }

  function mountDock() {
    try {
      const css = doc.createElement('style');
      css.id = 'stipn-dock-css';
      css.textContent = '#chat [data-sttts-tools]{opacity:0!important;pointer-events:none!important}'
        + 'body.stipn-forwarding .sttts-context-menu{visibility:hidden!important}';
      doc.head?.append(css);
      cleanups.push(() => { try { css.remove(); } catch { /* 忽略 */ } });

      let tries = 0;
      const mount = () => {
        if (doc.getElementById(DOCK_ID)) return;
        const menu = doc.getElementById('extensionsMenu');
        if (!menu) { if (tries++ < 60) setTimeout(mount, 500); return; }
        const box = doc.createElement('div');
        box.className = 'extension_container';
        box.innerHTML = `<div id="${DOCK_ID}" class="list-group-item flex-container flexGap5 interactable" tabindex="0"><div class="fa-solid fa-sliders extensionsMenuExtensionButton"></div><span>楼层工具</span></div>`;

        menu.append(box);
      };
      mount();
      // 委托到 document：酒馆重画魔法棒菜单也不会失效
      let rect = null;
      // pointerdown 时先把位置记下来：酒馆一点就把菜单收起来了，之后量到的是 0
      const onDown = e => {
        const hit = e.target?.closest?.('#stipn-dock-entry');
        if (hit) {
          const r = hit.getBoundingClientRect();
          rect = {left: r.left, right: r.right, top: r.top, bottom: r.bottom};
          if (r.width) { dockRect = rect; try { top.localStorage.setItem('stipn.dock.rect', JSON.stringify(rect)); } catch { /* 忽略 */ } }
          // 按下去就开菜单：比等 click 稳（酒馆点一下就把自己的菜单收起来了）
          setTimeout(() => { try { openDockMenu(rect); } catch (e) { pushLog('错误', '楼层工具打不开：' + (e && e.message)); } }, 0);
        }
      };
      try { top.__dockOpen = () => openDockMenu(rect || {left: 40, right: 120, top: 200, bottom: 220}); } catch { /* 忽略 */ }
      top.addEventListener('pointerdown', onDown, true);
      cleanups.push(() => top.removeEventListener('pointerdown', onDown, true));
      const onTap = e => {
        const hit = e.target?.closest?.('#stipn-dock-entry');
        if (!hit) return;
        e.preventDefault();
        e.stopPropagation();
        try {
          const r = hit.getBoundingClientRect();
          const box = (r.width ? {left: r.left, right: r.right, top: r.top, bottom: r.bottom} : rect);
          openDockMenu(box);
        } catch (err) { pushLog('错误', '楼层工具打不开：' + (err && err.message)); }
      };
      doc.addEventListener('click', onTap, true);
      cleanups.push(() => doc.removeEventListener('click', onTap, true));
    } catch { /* 忽略 */ }
  }
