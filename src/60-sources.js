  /* ------------------------------------------------------------------ *
   * ⑧ 默认音源：GD音乐台
   *    插件不带任何音源，设置 → 音乐里要自己填地址。这里在缺这条音源时帮你加。
   *    实测 music-api.gdstudio.xyz 现在只有两个平台能用：网易云（netease）、
   *    JOOX（joox）；QQ/酷我/酷狗/咪咕/Tidal/Spotify 等返回 400。
   *    它的接口只有 search / url / lyric / pic / playlist(按 id)，没有 album、
   *    artist，也没有“按名字搜歌单”，所以插件的歌单搜索配不了。
   *    2025-12：它的 search 开始整个返回 []（任何平台、任何词），等于搜不到歌，
   *    所以另加落月API（api.vkeys.cn）两条音源兜底，排在它前面先试。
   *    只加一次：删掉以后不会自己长回来；要再加执行 __stiphoniePatch.addGdSource()
   * ------------------------------------------------------------------ */
  const GD_BASE = 'https://music-api.gdstudio.xyz/api.php?';
  const gdSource = (id, name, platform) => ({
    id, name, enabled: true,
    search: `${GD_BASE}types=search&source=${platform}&name={{query}}&count=30&pages=1`,
    url: `${GD_BASE}types=url&source=${platform}&id={{id}}&br=320`,
    lyric: `${GD_BASE}types=lyric&source=${platform}&id={{id}}`,
    listPath: '', idPath: 'id', titlePath: 'name', artistPath: 'artist',
    urlPath: 'url', lyricPath: 'lyric',
  });
  const GD_SOURCES = [
    gdSource('gd-music', 'GD音乐台', 'netease'),           // 网易云曲库
    gdSource('gd-joox', 'GD音乐台 · JOOX', 'joox'),        // 港台/东南亚曲库
  ];

  /* 落月API（api.vkeys.cn）：GD 的搜索接口时不时整体返回 []，加两个兜底音源。
     它把搜索和取链接合成一个接口（?word= 搜，?id= 取链接），字段都一样。 */
  const luoyueSource = (id, name, kind, quality) => ({
    id, name, enabled: true,
    search: `https://api.vkeys.cn/v2/music/${kind}?word={{query}}&num=30`,
    url: `https://api.vkeys.cn/v2/music/${kind}?id={{id}}&quality=${quality}`,
    lyric: `https://api.vkeys.cn/v2/music/${kind}/lyric?id={{id}}`,
    listPath: 'data', idPath: 'id', titlePath: 'song', artistPath: 'singer',
    urlPath: 'data.url', lyricPath: 'data.lrc',
  });
  /**
   * 验证过能稳定出链接的只有 QQ 这条（网易云走落月时同一首经常给空链接，
   * 而且 GD 那条也在搜网易云，同一首被搜两次更容易撞限流，所以不再加落月网易云）
   */
  const LUOYUE_SOURCES = [
    luoyueSource('ly-qq', '落月API · QQ音乐', 'tencent', 8),
  ];
  /** 以前加过、现在不该再留的音源 id（升上来的时候顺手收掉） */
  const RETIRED_IDS = ['ly-netease'];

  const ALL_SOURCES = () => [...LUOYUE_SOURCES, ...GD_SOURCES];

  /**
   * 写进 ST 存的设置（ctx.extensionSettings）。扩展在下一次 enable 时会读回来，
   * 所以**刷新一次页面**才一定出现在「设置 → 音乐」的音源列表里。
   * 注意：扩展运行中的那份设置是它自己的副本，这里改了它当场看不见（下面 seedLive 修这个）。
   */
  function seedMusicSource(quiet) {
    if (OPTIONS.defaultSource?.enabled === false) return 0;
    let added = 0;
    try {
      const music = ttsSettings()?.music;
      if (!music || !Array.isArray(music.sources)) return 0;
      let changed = false;
      // 以前版本加过、现在不再需要的音源：收掉（网易云由 GD 那条负责，免得同一首被搜两次）
      const kept = music.sources.filter(x => !RETIRED_IDS.includes(x?.id));
      if (kept.length !== music.sources.length) { music.sources = kept; changed = true; }
      // 落月放在前面：GD 的搜索接口坏了先试能用的那个
      for (const src of LUOYUE_SOURCES) {
        if (music.sources.some(x => x?.id === src.id)) continue;
        try { if (!quiet && top.localStorage.getItem('stipn.gdSource.' + src.id) === '1') continue; } catch { /* 无痕模式 */ }
        music.sources.unshift({...src});
        try { top.localStorage.setItem('stipn.gdSource.' + src.id, '1'); } catch { /* 忽略 */ }
        added++; changed = true;
      }
      for (const src of GD_SOURCES) {
        if (music.sources.some(x => x?.id === src.id)) continue;
        try { if (!quiet && top.localStorage.getItem('stipn.gdSource.' + src.id) === '1') continue; } catch { /* 无痕模式 */ }
        music.sources.push({...src});
        try { top.localStorage.setItem('stipn.gdSource.' + src.id, '1'); } catch { /* 忽略 */ }
        added++; changed = true;
      }
      if (!changed) return 0;
      Promise.resolve(liveCtx()?.saveSettingsDebounced?.()).catch(() => { /* 存不上就下次 */ });
      return added || (changed ? -1 : 0);   // -1 = 只是清理，没有新增
    } catch { return 0; }
  }

  /** 手机面板开着的时候，借扩展自己的设置接口存一次：不用刷新页面就能生效 */
  function seedLive() {
    try {
      const frame = doc.querySelector('#sttts-panel iframe');
      const win = frame?.contentWindow;
      if (!win || !top.__stIphoniePanelBridge?.connect) return false;
      const api = win.eval('parent.__stIphoniePanelBridge.connect(window)');
      const state = api?.getState?.();
      if (!state?.music) return false;
      const have = new Set((state.music.sources || []).map(x => x?.id));
      const add = ALL_SOURCES().filter(s => !have.has(s.id));
      if (!add.length) return true;
      state.music = {...state.music, sources: [...add, ...(state.music.sources || [])]};
      api.save(state);
      return true;
    } catch { return false; }
  }

  /** 音源列表里现在有几条（数 ST 存的那份，够判断了） */
  function sourceCount() {
    try { return new Set([...(ttsSettings()?.music?.sources || []), ...ALL_SOURCES()].map(x => x?.id)).size; } catch { return 0; }
  }

  const addGdSource = () => {
    for (const src of ALL_SOURCES()) { try { top.localStorage.removeItem('stipn.gdSource.' + src.id); } catch { /* 忽略 */ } }
    return seedMusicSource(false);
  };