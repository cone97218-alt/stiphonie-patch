  /* ------------------------------------------------------------------ *
   * ⑦ 手动配音时顺手写音效 / 配歌
   *    插件只在“正文请求”（inline 模式）里带音效和配乐的规则；手动配音那次
   *    请求没有这两条，所以正文里永远不会有 <sfx>/<ambience>/<bgm>。
   *    做法：① 在这次请求上补两段规则（带音效库名单）；
   *         ② 读回模型答的标签，等插件把台词写进楼层后，把标签插到对应台词后面。
   *    只动“带 ⇒ 的配音请求”，读回用 response.clone()，不改插件自己的提示词。
   * ------------------------------------------------------------------ */

  /** 扩展自己的目录（sounds/pack.json、ui/index.html 都从这儿取） */
  function findExtensionBase() {
    try {
      const folders = [...(top.__stIphonieCopies || [])];
      for (const link of doc.querySelectorAll('link[rel="stylesheet"], link')) {
        const href = link.getAttribute('href') || '';
        const m = /^(.+\/)([^/]+)\/style\.css(?:[?#].*)?$/i.exec(href);
        if (!m) continue;
        if (/iphonie/i.test(m[2]) || folders.includes(m[2])) return new URL(m[1] + m[2] + '/', top.location.href).href;
      }
      const frame = doc.querySelector('#sttts-panel iframe');
      if (frame?.src) return new URL(frame.src).href.replace(/ui\/index\.html.*$/, '');
    } catch { /* 忽略 */ }
    return '';
  }
  /* @pure-begin 纯函数集中区：只吃字符串和普通对象，不碰 DOM/定时器/网络。测试脚本会把这一段整段抠出来在 Node 里跑 */  const SND_TAG = /<(sfx|ambience)\b[^>]*>([^<>]{0,300}?)<\/\1\s*>/gi;
  const BGM_TAG = /<bgm\b[^>]*>([^<>]{1,200}?)<\/bgm\s*>/gi;

  const normText = v => String(v ?? '').replace(/[“”「」『』"'\s]/g, '').replace(/[。！？!?…~～，,、.]+$/g, '');

  const PLACEHOLDER = /^(?:无|没有|none|null|n\/a|—+|－+|-+|\/|空)$/i;
  const cleanTagText = t => {
    const inner = String(t || '').replace(/^<\w+[^>]*>|<\/\w+>$/g, '').split('|')[0].trim();
    return PLACEHOLDER.test(inner);
  };

  /** 从模型返回里挑出配音行和音效 / 配乐标签 */
  function readExtras(answer) {
    const rows = [], sounds = [];
    let bgm = '';
    const text = String(answer ?? '');
    const NO_TAG = new RegExp(SND_TAG.source, 'gi');
    let anchor = null;   // 上一句：{said, n, row}；单独一行的标签挂到它上面
    const push = (tag, said, row) => {
      if (cleanTagText(tag)) return;
      sounds.push({said: said || '', n: normText(said || ''), tag, row: row || null});
    };
    for (const line of text.split(/\r?\n/)) {
      const m = /^\s*(?:[-*•·]|\d+[.、)）])?\s*(.+?)\s*(?:⇒|=>|→|➡)\s*(.+?)\s*$/.exec(line);
      if (m) {
        const said = m[1].replace(/^[“"「『‘'\s]+|[”"」』’'\s]+$/g, '').trim();
        const right = m[2].trim();
        // 右边有台词标签的才是配音行（插件的 voicedRows 也是这么判的）
        if (/<\/?(?:i-tts|tts)\b/i.test(right)) {
          // 配音行后面可能也跟了音效标签，写正文时要去掉（插件会自己把这一行整体换进正文）
          const voiced = right.replace(NO_TAG, '').trim();
          const row = {said, voiced};
          rows.push(row);
          for (const t of line.matchAll(SND_TAG)) push(t[0], said, row);
          anchor = {said, n: normText(said), row};
        } else {
          // 声音行：`原话 ⇒ <sfx>名字</sfx>`，原话是正文里那一句，补丁照着它回正文找位置
          for (const t of right.matchAll(SND_TAG)) push(t[0], said, null);
          anchor = {said, n: normText(said), row: null};
        }
        continue;
      }
      const tags = [...line.matchAll(SND_TAG)];
      if (!tags.length) {
        const plain = line.replace(/^\s*(?:[-*•·]|\d+[.、)）])?\s*/, '').trim();
        // 「【音效】」「配乐：」这种小节标题不是句子，不能当锚点
        if (plain && !/^【[^】]*】$/.test(plain) && !/[:：]$/.test(plain)) anchor = {said: plain, n: normText(plain), row: null};
        continue;
      }
      // 标签前面还有字（「他推开门。<sfx>开门</sfx>」）：就挂这句
      // 标签自己占一行：挂到上面那句（上面是台词行就用它的原句）
      const before = line.slice(0, tags[0].index).replace(/^(?:原句|原话|台词)\s*[:：]\s*/, '').trim();
      const host = before ? {said: before, n: normText(before), row: null} : anchor;
      for (const t of tags) push(t[0], host?.said || '', host?.row || null);
      if (before) anchor = host;
    }
    const found = [...text.matchAll(BGM_TAG)].filter(t => t[1] && !PLACEHOLDER.test(t[1].trim()));
    if (found.length) bgm = found[found.length - 1][0];
    return {rows, sounds, bgm};
  }

  /** 这次配音是哪一层楼：点过哪个菜单就是哪层，自动配音取最新一条角色回复 */
  /**
   * 这次配音是哪一层楼。
   * 只认**角色的回复楼层**：点过的那个（lastMesid）如果是 user 楼层就不算——
   * 「转述」玩法里 AI 会把 user 那段话原样复述一遍，两边文字一样，认错楼层就会把标签写进 user 消息里。
   */

  function planExtras(text, job) {
    let out = String(text ?? ''), cursor = 0, added = 0, skipped = 0;
    const rows = job?.rows || [], sounds = job?.sounds || [];
    // 原句和配音行的对应：精确 → 去标点 → 互相包含（至少 6 个字）
    const rowFor = said => {
      const n = normText(said);
      return rows.find(r => r.said === said)
        || rows.find(r => normText(r.said) === n)
        || rows.find(r => {
          const rn = normText(r.said);
          return n.length >= 6 && rn.length >= 6 && (rn.includes(n) || n.includes(rn));
        })
        || null;
    };
    for (const {said, n, tag, row: host} of sounds) {
      if (out.includes(tag)) { skipped++; continue; }
      // 标签自己占一行时，解析阶段已经把它挂到上面那句/那条台词上了
      const row = host || rowFor(n || normText(said));
      let at = -1;
      if (row) { at = out.indexOf(row.voiced, cursor); if (at < 0) at = out.indexOf(row.voiced); }
      if (at >= 0) { at += row.voiced.length; cursor = at; }
      // 对不上配音行：直接在正文里找到那句原话，插在它后面
      else if (said || n) {
        const probe = said || n;
        let hit = out.indexOf(probe, cursor);
        if (hit < 0) hit = out.indexOf(probe);
        at = hit >= 0 ? hit + probe.length : out.length;
        // 原话正好是引号里那一句时，别把标签塞进引号里；也跳过紧跟的句末标点
        if (hit >= 0) while (/[”」』"’。！？!?…~～]/.test(out[at] || '')) at++;
        if (hit >= 0) cursor = at;
      } else at = out.length;
      out = out.slice(0, at) + tag + out.slice(at);
      added++;
    }
    // 配乐一律提到最前面：模型把它写在中间、结尾还是根本没写位置，这里统一搬到开头
    if (job?.bgm) {
      const bgmRe = new RegExp(BGM_TAG.source, 'gi');
      const stripped = out.replace(bgmRe, '').replace(/^[ \t]+|[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
      const want = job.bgm + (stripped ? '\n' + stripped : '');
      if (want !== out) { out = want; added++; }
    }
    return {text: out, added, skipped};
  }
  const SOUND_RULE_TEXT = [
    '【音效】这次只输出「原话 ⇒ 内容」这样的行，不要重写正文。插件按你抄的原话把标签放回正文，标签本身不显示：',
    '· 跟着某句台词发生的声音：直接接在那一行台词后面，例：「门开了」 ⇒ “门开了”<tts>…</tts><sfx>开门</sfx>',
    '· 旁白里的声音：另起一行，原话照抄正文里那一句（一字不差，不要改写、不要缩到认不出来），例：他推开门，湿冷的风灌了进来。 ⇒ <sfx>开门</sfx>',
    '· 氛围音：同样用「原话 ⇒ <ambience>名字</ambience>」写在场景开始的那一句上，会一直循环到下一个氛围音；场景安静下来写 <ambience>停</ambience>。场景没变就不要再写。',
    '· 力度明显时写 <sfx>名字|轻</sfx> 或 <sfx>名字|重</sfx>；一条回复一般 0～4 个，一句一行，不要写进台词标签里面。',
    '· 名字里带「抽插 / 插入 / 拔出 / 射精 / 深喉 / 口爆 / 吮吸 / 打桩 / 指交 / 手淫 / 粘液 / 体内」的是亲密场景的声音：只在相应情节里写，普通场面不要用，拿不准就不写。',
    '· 名字从下面的列表里选：',
    '  氛围音：{{氛围音}}',
    '  音效：{{音效}}',
    '· 名字的意思（拿不准用哪个就先看这里）：{{说明}}',
  ].join('\n');
  const BGM_RULE_TEXT = [
    '在正文最开头单独一行写 <bgm>歌名 - 歌手</bgm>，歌名和歌手写原文（方便搜到）。场景和情绪没变时不写，继续放上一首。',
  ].join('\n');
  /** 面板「音效规则」编辑框里显示/恢复的那一份（占位符保留原样） */
  const defaultSoundRule = () => SOUND_RULE_TEXT;

  /** 音效包 / 音效库里写的说明，压成一行「名字=说明；…」（太长就截断，别把上下文吃光） */
  const NOTES_MAX = 520;
  function notesText(names) {
    const notes = names?.notes || {};
    const parts = [];
    let len = 0;
    for (const [name, text] of Object.entries(notes)) {
      const one = name + '＝' + String(text).replace(/\s+/g, ' ').slice(0, 60);
      if (len + one.length > NOTES_MAX) break;
      parts.push(one);
      len += one.length + 1;
    }
    return parts.join('；');
  }

  /** 把 {{氛围音}} / {{音效}} / {{说明}} 换成音效库里真实的名字（一个名字都没有时，连标题行一起删掉） */
  function fillSoundRule(names) {
    const amb = (names?.ambience || []).join('、'), sfx = (names?.sfx || []).join('、');
    return SOUND_RULE_TEXT.split('\n').map(line => {
      if (line.includes('{{氛围音}}')) return amb ? line.replace('{{氛围音}}', amb) : '';
      if (line.includes('{{音效}}')) return sfx ? line.replace('{{音效}}', sfx) : '';
      if (line.includes('{{说明}}')) { const notes = notesText(names); return notes ? line.replace('{{说明}}', notes) : ''; }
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

  /** 面板里改过就用面板那份（同样支持 {{氛围音}} / {{音效}} / {{名单}} / {{说明}}），没改过用补丁内置的 */
  function patchSoundRule(names) {
    const custom = String(OPTIONS.voiceExtras?.soundRule || '').trim();
    if (!custom) return fillSoundRule(names);
    const amb = (names?.ambience || []).join('、'), sfx = (names?.sfx || []).join('、');
    return custom
      .replaceAll('{{氛围音}}', amb)
      .replaceAll('{{音效}}', sfx)
      .replaceAll('{{名单}}', [...(names?.ambience || []), ...(names?.sfx || [])].join('、'))
      .replaceAll('{{说明}}', notesText(names))
      .trim();
  }

  /* @pure-end */

  let packNames = null;              // 音效名单缓存（拿到就不再取）

  /**
   * 音效名字：自带包 sounds/pack.json + 自己加的音效（插件存在浏览器 IndexedDB 里）。
   * 按插件要的形状分成 {sfx, ambience}，只取一次，缓存在 localStorage。
   * 注意 pack.json 的行在 json.sounds 下面（{format:'st-iphonie-pack', sounds:[{file,name,type}...]}），
   * 旧版读的是 json.files / json.rows，永远读不到 → 名单空 → 规则里那行「名字从下面的列表里选：」后面什么都没有。
   */
  async function soundNames() {
    if (packNames) return packNames;
    // 缓存里记着「音效库有多少个声音」：导入 / 删掉声音以后对不上就重算，
    // 不然导入完音效包，模型还是拿不到新名字（indexedDB 的 count 很便宜，getAll 里带着 30MB 音频）
    const count = await libraryCount();
    try {
      const cached = JSON.parse(top.localStorage.getItem('stipn.soundNames5') || 'null');
      if (cached && cached.c === count && (cached.sfx?.length || cached.ambience?.length)) {
        packNames = {sfx: cached.sfx, ambience: cached.ambience, notes: cached.n || {}};
        return packNames;
      }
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
    out.notes = notesOf(rows);               // 音效包里写的说明（导入的那批有）
    if (out?.sfx?.length || out?.ambience?.length) {
      packNames = out;
      try { top.localStorage.setItem('stipn.soundNames5', JSON.stringify({c: count, sfx: out.sfx, ambience: out.ambience, n: out.notes})); } catch { /* 忽略 */ }
    }
    return out;
  }

  /** 名字 → 说明（同上，去重后按名字排，最多 60 条） */
  function notesOf(rows) {
    const out = {};
    for (const r of rows || []) {
      const name = String(r?.name || '').trim(), text = String(r?.describe || '').replace(/\s+/g, ' ').trim();
      if (name && text && !out[name]) out[name] = text.slice(0, 60);
    }
    return Object.fromEntries(Object.entries(out).sort((a, b) => a[0].localeCompare(b[0], 'zh')).slice(0, 60));
  }

  /** 音效库里现在有几个声音（只 count，不读音频） */
  function libraryCount() {
    return new Promise(resolve => {
      try {
        const idb = top.indexedDB;
        if (!idb?.open) return resolve(-1);
        const req = idb.open('st-iphonie-sounds-v1');
        req.onupgradeneeded = () => { /* 空库 */ };
        req.onerror = () => resolve(-1);
        req.onsuccess = () => {
          const db = req.result;
          const done = n => { try { db.close(); } catch { /* 忽略 */ } resolve(n); };
          try {
            if (!db.objectStoreNames.contains('docs')) return done(0);
            const all = db.transaction('docs', 'readonly').objectStore('docs').count();
            all.onsuccess = () => done(Number(all.result) || 0);
            all.onerror = () => done(-1);
          } catch { done(-1); }
        };
        setTimeout(() => resolve(-1), 1500);
      } catch { resolve(-1); }
    });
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
              .map(r => ({
                name: r?.name ?? r?.data?.name,
                type: r?.type ?? r?.data?.type,
                describe: String(r?.describe ?? r?.data?.describe ?? ''),
              })));
            all.onerror = () => done([]);
          } catch { done([]); }
        };
        setTimeout(() => resolve([]), 2000);
      } catch { resolve([]); }
    });
  }

  /** 名单最多留多少个名字（插件自己那份是 150；导入音效包后会更多，抬到 300） */
  const NAME_LIMIT = 300;

  /** 拿不到插件模块时，自己按同样的规则整理（去重 + 按拼音排 + 最多 NAME_LIMIT 个） */
  function shapeNames(rows) {
    const out = {sfx: [], ambience: []};
    for (const r of rows || []) {
      const type = r?.type === 'ambience' ? 'ambience' : 'sfx';
      if (r?.name && !out[type].includes(r.name)) out[type].push(r.name);
    }
    for (const kind of ['sfx', 'ambience']) out[kind] = out[kind].sort((a, b) => a.localeCompare(b, 'zh')).slice(0, NAME_LIMIT);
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
   * 这次是单独的一次异步请求，模型不重写正文，只输出「原话 ⇒ 内容」的行：
   * 跟着台词的接在台词行后面（插件自己会写进正文），旁白的另起一行、原话照抄，
   * 由补丁写回时拿这句原话回正文里找位置插入（见 52-writeback.js）。
   */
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
