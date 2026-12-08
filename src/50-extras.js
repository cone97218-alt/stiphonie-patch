  /* ------------------------------------------------------------------ *
   * ⑦ 手动配音时顺手写音效 / 配歌
   *    插件只在“正文请求”（inline 模式）里带音效和配乐的规则；手动配音那次
   *    请求没有这两条，所以正文里永远不会有 <sfx>/<ambience>/<bgm>。
   *    做法：① 在这次请求上补两段规则（带音效库名单）；
   *         ② 读回模型答的标签，等插件把台词写进楼层后，把标签插到对应台词后面。
   *    只动“带 ⇒ 的配音请求”，读回用 response.clone()，不改插件自己的提示词。
   * ------------------------------------------------------------------ */
  /* @pure-begin 纯函数集中区：只吃字符串和普通对象，不碰 DOM/定时器/网络。测试脚本会把这一段整段抠出来在 Node 里跑 */
  const SND_TAG = /<(sfx|ambience)\b[^>]*>([^<>]{0,300}?)<\/\1\s*>/gi;
  const BGM_TAG = /<bgm\b[^>]*>([^<>]{1,200}?)<\/bgm\s*>/gi;
  let packNames = null, extrasJob = null;

  const normText = v => String(v ?? '').replace(/[“”「」『』"'\s]/g, '').replace(/[。！？!?…~～，,、.]+$/g, '');

  /**
   * 音效名字：自带包 sounds/pack.json + 自己加的音效（插件存在浏览器 IndexedDB 里）。
   * 按插件要的形状分成 {sfx, ambience}，只取一次，缓存在 localStorage。
   * 注意 pack.json 的行在 json.sounds 下面（{format:'st-iphonie-pack', sounds:[{file,name,type}...]}），
   * 旧版读的是 json.files / json.rows，永远读不到 → 名单空 → 规则里那行「名字从下面的列表里选：」后面什么都没有。
   */
  async function soundNames() {
    if (packNames) return packNames;
    try {
      const cached = JSON.parse(top.localStorage.getItem('stipn.soundNames3') || 'null');
      if (cached?.sfx?.length || cached?.ambience?.length) { packNames = cached; return packNames; }
    } catch { /* 无痕模式 */ }
    const rows = [];
    try {
      const base = findExtensionBase();
      if (base) {
        const res = await (originalFetch || top.fetch).call(top, new URL('sounds/pack.json', base).href);
        if (res.ok) rows.push(...packRowsOf(await res.json(), new URL('sounds/', base).href));
      }
    } catch { /* 没有自带包就只用自己的 */ }
    try { rows.push(...await libraryRows()); } catch { /* 忽略 */ }
    const out = soundMod?.soundNames?.(rows) || shapeNames(rows);
    if (out?.sfx?.length || out?.ambience?.length) {
      packNames = out;
      try { top.localStorage.setItem('stipn.soundNames3', JSON.stringify(out)); } catch { /* 忽略 */ }
    }
    return out;
  }

  /** pack.json 的行：优先让插件自己的 packRows 解析，读不懂再自己挑 */
  function packRowsOf(json, base) {
    try {
      const rows = soundMod?.packRows?.(json, base);
      if (Array.isArray(rows) && rows.length) return rows;
    } catch { /* 忽略 */ }
    const list = Array.isArray(json?.sounds) ? json.sounds
      : Array.isArray(json) ? json
      : json?.files || json?.rows || [];
    return (Array.isArray(list) ? list : [])
      .filter(r => r && typeof r === 'object' && r.name)
      .map(r => ({name: r.name, type: r.type === 'ambience' ? 'ambience' : 'sfx'}));
  }

  /** 自己加的音效：插件存在 IndexedDB 的 st-iphonie-sounds-v1 / docs 里，这里只读名字 */
  function libraryRows() {
    return new Promise(resolve => {
      try {
        const idb = top.indexedDB;
        if (!idb?.open) return resolve([]);
        const req = idb.open('st-iphonie-sounds-v1');
        req.onupgradeneeded = () => { /* 没装过音效包：空库，当没有 */ };
        req.onerror = () => resolve([]);
        req.onsuccess = () => {
          const db = req.result;
          const done = rows => { try { db.close(); } catch { /* 忽略 */ } resolve(rows); };
          try {
            if (!db.objectStoreNames.contains('docs')) return done([]);
            const all = db.transaction('docs', 'readonly').objectStore('docs').getAll();
            all.onsuccess = () => done((all.result || [])
              .filter(r => !r?.kind || r.kind === 'sound')
              .map(r => ({name: r?.name ?? r?.data?.name, type: r?.type ?? r?.data?.type})));
            all.onerror = () => done([]);
          } catch { done([]); }
        };
        setTimeout(() => resolve([]), 2000);
      } catch { resolve([]); }
    });
  }

  /** 拿不到插件模块时，自己按同样的规则整理（去重 + 按拼音排 + 最多 150 个） */
  function shapeNames(rows) {
    const out = {sfx: [], ambience: []};
    for (const r of rows || []) {
      const type = r?.type === 'ambience' ? 'ambience' : 'sfx';
      if (r?.name && !out[type].includes(r.name)) out[type].push(r.name);
    }
    for (const kind of ['sfx', 'ambience']) out[kind] = out[kind].sort((a, b) => a.localeCompare(b, 'zh')).slice(0, 150);
    return out;
  }

  /** 插件自己的规则模块（core/sounds.js、core/music.js）：规则文字直接用它生成的，不自己另写一套 */
  let soundMod = null, musicMod = null;   // 插件自己的规则模块
  async function loadCoreRules() {
    const base = findExtensionBase();
    if (!base) return;
    const [s, m] = await Promise.allSettled([import(base + 'core/sounds.js'), import(base + 'core/music.js')]);
    if (s.status === 'fulfilled') soundMod = s.value;
    if (m.status === 'fulfilled') musicMod = m.value;
    if (soundMod?.soundRule || musicMod?.bgmRule) log('已接上插件的音效/配乐规则');
  }

  /**
   * 音效规则：插件那份写死在 core/sounds.js 里，设置里改不了；补丁自带一份**覆盖**它。
   * 关键：这次请求是**单独的一次异步调用**，模型不重写正文，只输出台词行 + 标签，
   * 所以不能说“贴在正文那句话后面”——它得先把那句原文**照抄一遍**当锚点，
   * 补丁再拿这句原文回正文里找位置插入（commitExtras 就是这么干的）。
   */
  const SOUND_RULE_TEXT = [
    '【音效】这次只输出「原话 ⇒ 内容」这样的行，不要重写正文。插件按你抄的原话把标签放回正文，标签本身不显示：',
    '· 跟着某句台词发生的声音：直接接在那一行台词后面，例：「门开了」 ⇒ “门开了”<tts>…</tts><sfx>开门</sfx>',
    '· 旁白里的声音：另起一行，原话照抄正文里那一句（一字不差，不要改写、不要缩到认不出来），例：他推开门，湿冷的风灌了进来。 ⇒ <sfx>开门</sfx>',
    '· 氛围音：同样用「原话 ⇒ <ambience>名字</ambience>」写在场景开始的那一句上，会一直循环到下一个氛围音；场景安静下来写 <ambience>停</ambience>。场景没变就不要再写。',
    '· 力度明显时写 <sfx>名字|轻</sfx> 或 <sfx>名字|重</sfx>；一条回复一般 0～4 个，一句一行，不要写进台词标签里面。',
    '· 名字从下面的列表里选：',
    '  氛围音：{{氛围音}}',
    '  音效：{{音效}}',
  ].join('\n');
  const BGM_RULE_TEXT = [
    '在正文最开头单独一行写 <bgm>歌名 - 歌手</bgm>，歌名和歌手写原文（方便搜到）。场景和情绪没变时不写，继续放上一首。',
  ].join('\n');
  /** 面板「音效规则」编辑框里显示/恢复的那一份（占位符保留原样） */
  const defaultSoundRule = () => SOUND_RULE_TEXT;

  /** 把 {{氛围音}} / {{音效}} 换成音效库里真实的名字（一个名字都没有时，连标题行一起删掉） */
  function fillSoundRule(names) {
    const amb = (names?.ambience || []).join('、'), sfx = (names?.sfx || []).join('、');
    return SOUND_RULE_TEXT.split('\n').map(line => {
      if (line.includes('{{氛围音}}')) return amb ? line.replace('{{氛围音}}', amb) : '';
      if (line.includes('{{音效}}')) return sfx ? line.replace('{{音效}}', sfx) : '';
      if (line.includes('{{名单}}')) {
        const all = [...(names?.ambience || []), ...(names?.sfx || [])].join('、');
        if (!all) return '';
        return line.replace('{{名单}}', all);
      }
      if (line.includes('名字从下面的列表里选') && !amb && !sfx) return '';
      return line;
    }).filter(line => line !== '').join('\n');
  }
  const fillRule = (custom, fallback) => String(custom ?? '').trim() || fallback;

  /** 面板里改过就用面板那份（同样支持 {{氛围音}} / {{音效}} / {{名单}}），没改过用补丁内置的 */
  function patchSoundRule(names) {
    const custom = String(OPTIONS.voiceExtras?.soundRule || '').trim();
    if (!custom) return fillSoundRule(names);
    const amb = (names?.ambience || []).join('、'), sfx = (names?.sfx || []).join('、');
    return custom
      .replaceAll('{{氛围音}}', amb)
      .replaceAll('{{音效}}', sfx)
      .replaceAll('{{名单}}', [...(names?.ambience || []), ...(names?.sfx || [])].join('、'))
      .trim();
  }
  function pluginBgmRule(s) {
    try {
      const user = String(liveCtx()?.name1 || '我');
      const text = musicMod?.bgmRule?.(s.music, {prompts: s.promptRules || {}, recent: [], library: [], user});
      if (text) return text;
    } catch { /* 忽略 */ }
    return fillRule('', BGM_RULE_TEXT);
  }

  /** 这次配音要额外写给模型的两段规则（跟着插件里的开关：正文音效 / 背景音乐） */
  /** 上一次 extrasRules 为什么加 / 为什么没加（抓配音请求里原样显示） */
  let extrasNote = '';

  function extrasRules(names) {
    const s = ttsSettings() || {};
    // 这层楼正文里已经有标签了（内联模式写过了）就不再补，免得写两遍
    const body = String(liveCtx()?.chat?.[voiceFloor()]?.mes ?? '');
    const soundsOn = s.sounds?.enabled === true;
    const bgmOn = !!s.music?.bgm && s.music.bgm !== 'off';
    const hasSoundTag = /<(?:sfx|ambience)\b/i.test(body);
    const hasBgmTag = /<bgm\b/i.test(body);
    const wantSounds = OPTIONS.voiceExtras?.sounds !== false && soundsOn && !hasSoundTag;
    const wantBgm = OPTIONS.voiceExtras?.bgm !== false && bgmOn && !hasBgmTag;
    const notes = [];
    if (!wantSounds) notes.push(OPTIONS.voiceExtras?.sounds === false ? '音效：补丁面板里的开关关了'
      : !soundsOn ? '音效：扩展里的「音效」没开'
      : '音效：这层楼正文已经有音效标签，不再补');
    if (!wantBgm) notes.push(OPTIONS.voiceExtras?.bgm === false ? '配乐：补丁面板里的开关关了'
      : !bgmOn ? '配乐：扩展里的背景音乐设成了「关闭」'
      : '配乐：这层楼正文已经有配乐标签，不再补');
    if (!wantSounds && !wantBgm) { extrasNote = notes.join('；'); return ''; }
    const ok = [wantSounds && '音效', wantBgm && '配乐'].filter(Boolean).join(' + ');
    const nameCount = wantSounds ? '音效名单 ' + ((names?.sfx?.length || 0) + (names?.ambience?.length || 0)) + ' 个' : '';
    extrasNote = '这次补的是 ' + ok + '（' + [nameCount, ...notes.filter(Boolean)].filter(Boolean).join('；') + '）';
    const out = ['【另外两件事：只写标签，不写正文】', '每个标签都写成「原话 ⇒ 内容」：跟着台词的接在那行台词后面，旁白的另起一行、原话照抄正文；不重复、不改写台词行。哪一节没有内容就整节不写，不要写「无」或占位词。'];
    if (wantSounds) out.push('', patchSoundRule(names));
    if (wantBgm) out.push('', pluginBgmRule(s));
    return out.filter(Boolean).join('\n');
  }