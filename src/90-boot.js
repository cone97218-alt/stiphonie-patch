  function start() {
    loadPanel();                               // 面板里存过的选择，先落到 OPTIONS 上
    injectCSS();
    listenEvents();
    watchMenus();
    installHiddenVoice();
    installFetchHook();
    installFloorWatch();
    muteToasts(true);
    watchNativeToasts();
    installToolsMenuMerge();                 // 原生 info/success 弹窗一律不弹：补丁自己的走小胶囊，别人的直接压掉
    const seeded = seedMusicSource(false);
    seedLive();
    if (seeded > 0) setTimeout(() => { try { top.toastr?.info?.(`已加入 ${seeded} 条默认音源（落月API / GD音乐台），刷新一次页面出现在「设置 → 音乐」`, '小手机·补丁', {timeOut: 8000}); } catch { /* 忽略 */ } }, 1200);
    setTimeout(() => { if (seedMusicSource(false) !== 0) seedLive(); }, 4000);   // 插件设置可能还没加载好，再试一次
    if (OPTIONS.publicApi !== false) { installPublicApi(); loadProtocol(); }
    loadCoreRules();
    mountWand();
    let tries = 0;
    const boot = () => {
      if (!doc.head) { if (tries++ < 100) return setTimeout(boot, 100); return; }
      injectCSS();                                   // 一开始 head 还没解析出来时，这里补上
      if (!observe()) {
        if (tries++ < 100) return setTimeout(boot, 100);
        console.warn(TAG, '等不到 #chat：补丁没跑起来（脚本可能在 iframe 里，或这版酒馆的结构不一样）');
        return;
      }
      pass(true);
      setTimeout(() => pass(true), 400);
      setTimeout(() => pass(), 1200);
      console.info(TAG + ' v' + VERSION + ' 已生效：' + [
        OPTIONS.waves.enabled && '声波 ' + Math.round(OPTIONS.waves.scale * 100) + '%',
        OPTIONS.tools.enabled && ('工具按钮进「更多」' + (OPTIONS.tools.hideDrawInMenu ? '（菜单里去掉生图）' : '')),
        OPTIONS.hiddenVoice?.enabled !== false && '隐藏楼层可配音',
      ].filter(Boolean).join(' · '));
      try {
        const seen = top.localStorage.getItem('stipn.patch.version');
        top.localStorage.setItem('stipn.patch.version', VERSION);
        if (seen && seen !== VERSION && top.toastr) top.toastr.info('补丁已更新到 v' + VERSION, '小手机');
      } catch { /* 无痕模式之类，忽略 */ }
    };
    boot();
  }

  function stop() {
    // 第一件事就是把 fetch 包装拆掉：后面任何一步出错，都不能让它留在网络上继续抓
    unwrapFetch(top);
    try { clearTimeout(timer); } catch { /* 忽略 */ }
    for (const fn of cleanups.splice(0)) { try { fn(); } catch { /* 忽略 */ } }
    try { removeCSS(); } catch { /* 忽略 */ }
    try { closePanel(); } catch { /* 面板没开或已卸载 */ }
    try { doc.getElementById(PANEL_CSS_ID)?.remove(); } catch { /* 忽略 */ }
    try { doc.getElementById(WAND_ID)?.closest('.extension_container')?.remove(); } catch { /* 忽略 */ }
    try { doc.getElementById(WAND_ID)?.remove(); } catch { /* 忽略 */ }
    try { for (const el of doc.querySelectorAll('.stipn-in-extra')) el.classList.remove('stipn-in-extra'); } catch { /* 忽略 */ }
    try { restorePublicApi(); } catch { /* 忽略 */ }
    try { muteToasts(false); } catch { /* 忽略 */ }
    try { hideChip(); } catch { /* 忽略 */ }
    try { delete top.__stiphoniePatch; } catch { /* 忽略 */ }
    console.info(TAG + ' 已停用');
  }

  /** 把 window.stIphonie 还原成扩展原来的对象，别留一个空壳兼容层 */
  function restorePublicApi() {
    try {
      const desc = Object.getOwnPropertyDescriptor(top, 'stIphonie');
      if (desc?.get) {
        if (rawApi) Object.defineProperty(top, 'stIphonie', { value: rawApi, writable: true, configurable: true, enumerable: true });
        else delete top.stIphonie;
      }
    } catch { /* 忽略 */ }
  }

  // 热更新：同一页面里重新执行这份脚本时，先把上一版停掉，免得监听和样式叠在一起
  try { top.__stiphoniePatch?.stop?.(); } catch { /* 旧版没有 stop 也没关系 */ }

  top.__stiphoniePatch = { version: VERSION, options: OPTIONS, pass, start, stop, diagnose, hasFloorVoice, getVoicedFloors, getFloorVoiceState, addGdSource, openPanel, resetPanel, hotUpdate, protoReady: () => !!proto, soundNames, findExtensionBase, soundModules: () => ({soundMod: !!soundMod, musicMod: !!musicMod}) };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}