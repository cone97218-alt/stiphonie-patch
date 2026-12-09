  /* ------------------------------------------------------------------ *
   * ⑥ 公开接口：按楼层查语音（给目录/楼层管理类插件用）
   *    纯数据：只读 context().chat[...].mes，不碰 DOM、不联网、不合成、不改记录。
   *    真相来源：动态 import 扩展自己的 core/protocol.js（同一份模块、同一个
   *    parseDialogue），所以“接口说有 / 渲染没打标”这种分叉不会出现。
   * ------------------------------------------------------------------ */
  const VOICE_EVENT = 'st-iphoni:voice-changed';
  const VOICE_EVENT_ALT = 'st-iphonie:voice-changed';
  const DEFAULT_FMT = '“{译文}”<tts>{角色}|{情绪}|{文本}</tts>';
  let proto = null;                 // 扩展的 core/protocol.js
  let voiceIndex = null;            // Map<mesId, true>
  let indexDirty = true;
  const readyFloors = new Set();    // 页面上已经出现“已生成/播放中/播完”的楼层（只用于 cached）

  function ttsSettings() {
    try { return liveCtx()?.extensionSettings?.stTtsDialogue || null; } catch { return null; }
  }

  /** 和扩展一致：语音关着、或正文的声波被隐藏时，楼层不会有语音标记 */
  let lastVoicesOn = null;
  function voicesOn() {
    const s = ttsSettings();
    const on = !!s && s.general?.voiceEnabled !== false && s.general?.hideStoryWaves !== true;
    // 开关变了（用户在设置里点的，不会有消息事件）→ 索引作废
    if (on !== lastVoicesOn) { lastVoicesOn = on; indexDirty = true; }
    return on;
  }

  function formatsNow() {
    const s = ttsSettings(), list = [];
    if (s?.presets?.length) {
      if (proto?.knownFormats) { try { return proto.knownFormats(s); } catch { /* 退回自己拼 */ } }
      const active = s.presets.find(p => p.id === s.activePreset);
      if (active?.format) list.push(active.format);
      for (const p of s.presets) if (p?.format) list.push(p.format);
    }
    list.push(DEFAULT_FMT);
    return [...new Set(list)];
  }

  /** 内置的简化判断：扩展模块拿不到时用（规则与 parseDialogue 对齐） */
  function fallbackLines(text) {
    const body = String(text).replace(/```[\s\S]*?(?:```|$)/g, ' ');
    for (const m of body.matchAll(/<(?:i-tts|tts)(?=[\s>])[^<>]*>([^<]{1,6000}?)<\/(?:i-tts|tts)\s*>/gi)) {
      const parts = m[1].replaceAll('｜', '|').split('|');
      if (parts.length < 2 || parts.length > 3) continue;
      const role = parts[0].trim(), said = parts[parts.length - 1].trim();
      if (!role || !said || role.length > 100) continue;
      if (/^\{\{?\s*(?:角色|角色名|role|speaker|char)\s*\}?\}$/iu.test(role)) continue;
      return true;
    }
    return false;
  }

  function textHasVoice(text) {
    if (typeof text !== 'string' || !text || !/<(?:i-tts|tts)(?=[\s>])/i.test(text)) return false;
    if (proto?.parseDialogue) {
      for (const format of formatsNow()) {
        try { if (proto.parseDialogue(text, format).length) return true; } catch { /* 这个格式不认，换下一个 */ }
      }
      return false;
    }
    return fallbackLines(text);
  }

  /** 批量建索引时把格式列表算一次，别每条消息都重算 */
  function textHasVoiceWith(text, formats) {
    if (typeof text !== 'string' || !text || !/<(?:i-tts|tts)(?=[\s>])/i.test(text)) return false;
    if (proto?.parseDialogue) {
      for (const format of formats) {
        try { if (proto.parseDialogue(text, format).length) return true; } catch { /* 换下一个 */ }
      }
      return false;
    }
    return fallbackLines(text);
  }

  const messageText = m => {
    const t = m?.extra?.display_text ?? m?.mes;
    return typeof t === 'string' ? t : '';
  };

  /**
   * 这一楼算不算“有语音”：扩展自己只会 decorate 非隐藏楼层，但补丁开着
   * 「隐藏层配音」（OPTIONS.hiddenVoice）时，隐藏楼层（is_system）照样能配音、
   * 声波也会画出来，所以对目录/楼层管理类插件也要算作有语音——否则它们在目录里
   * 看不到这一层，用户以为配丢了。
   */
  const plannedVoice = m => !!m && !m.is_user && (!m.is_system || hiddenOn()) && textHasVoice(messageText(m));

  function hasFloorVoice(mesId) {
    try {
      const n = Number(mesId);
      if (!Number.isFinite(n) || n < 0) return false;
      if (!voicesOn()) return false;
      const chat = liveCtx()?.chat;
      if (!Array.isArray(chat) || n >= chat.length) return false;
      return plannedVoice(chat[n]);
    } catch { return false; }
  }

  function broadcast(ids) {
    if (!ids.length) return;
    for (const name of [VOICE_EVENT, VOICE_EVENT_ALT]) {
      try { top.dispatchEvent(new top.CustomEvent(name, { detail: { mesIds: ids } })); } catch { /* 忽略 */ }
    }
  }

  function buildVoiceIndex() {
    const live = liveCtx();
    const chat = Array.isArray(live?.chat) ? live.chat : [];
    const next = new Map();
    if (voicesOn()) {
      const formats = formatsNow();                     // 整个索引只算一次
      for (let i = 0; i < chat.length; i++) {
        const m = chat[i];
        if (!m || m.is_user || m.is_system) continue;
        if (textHasVoiceWith(messageText(m), formats)) next.set(i, true);
      }
    }
    const before = voiceIndex;
    voiceIndex = next;
    indexDirty = false;
    if (before) {
      const changed = [];
      for (const id of next.keys()) if (!before.has(id)) changed.push(id);
      for (const id of before.keys()) if (!next.has(id)) changed.push(id);
      broadcast(changed);
    }
    return voiceIndex;
  }

  function markVoiceDirty(mesId) {
    const n = Number(mesId);
    if (voiceIndex && Number.isFinite(n) && n >= 0) {
      // 索引已经建好：只改这一楼，不用整本重扫
      const m = liveCtx()?.chat?.[n];
      if (voicesOn() && plannedVoice(m)) voiceIndex.set(n, true); else voiceIndex.delete(n);
    } else {
      indexDirty = true;
    }
    broadcast(Number.isFinite(n) && n >= 0 ? [n] : []);
  }

  function getVoicedFloors(options) {
    try {
      if (!voicesOn()) return [];
      if (indexDirty || !voiceIndex) buildVoiceIndex();
      let from = -Infinity, to = Infinity;
      if (options && typeof options === 'object') {
        const a = Number(options.from), b = Number(options.to);
        if (Number.isFinite(a)) from = a;
        if (Number.isFinite(b)) to = b;
      }
      return [...voiceIndex.keys()].filter(n => n >= from && n <= to).sort((x, y) => x - y);
    } catch { return []; }
  }

  function getFloorVoiceState(mesId) {
    const n = Number(mesId);
    const available = hasFloorVoice(n);
    return { available, cached: available && readyFloors.has(n) };
  }

  /* 往 window.stIphonie 上挂兼容层：原有字段全部保留，apiVersion 升到 5 */
  const wrappedCache = new WeakMap();      // 同一个原始对象只包一次，别每次读 window.stIphonie 都新建一个

  function wrapPublicApi(raw) {
    if (!raw || typeof raw !== 'object') return raw;
    if (raw.__stipnPublicV5) return raw;
    if (typeof raw.hasFloorVoice === 'function') return raw;   // 扩展哪天自己实现了 v5：用它的，不抢
    const cached = wrappedCache.get(raw);
    if (cached) return cached;
    const api = {
      ...raw,
      apiVersion: Math.max(5, Number(raw.apiVersion) || 0),
      hasFloorVoice,
      getVoicedFloors,
      getFloorVoiceState,
    };
    try { Object.defineProperty(api, '__stipnPublicV5', { value: true, enumerable: false }); } catch { /* 忽略 */ }
    try { Object.defineProperty(api, '__stipnRaw', { value: raw, enumerable: false }); } catch { /* 忽略 */ }
    const frozen = Object.freeze(api);
    wrappedCache.set(raw, frozen);
    return frozen;
  }

  let rawApi = null;
  function installPublicApi() {
    try {
      const desc = Object.getOwnPropertyDescriptor(top, 'stIphonie');
      if (desc?.get) return;                       // 已经是我们的兼容层
      if (desc && 'value' in desc) rawApi = desc.value;
      Object.defineProperty(top, 'stIphonie', {
        configurable: true,                        // 扩展停用时 delete 不会报错
        enumerable: true,
        get() { return rawApi ? wrapPublicApi(rawApi) : undefined; },
        set(value) { rawApi = value; },
      });
    } catch { /* 装不上就算了，不影响其它功能 */ }
  }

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

  async function loadProtocol() {
    try {
      const base = findExtensionBase();
      if (!base) return;
      proto = await import(base + 'core/protocol.js');
      indexDirty = true;
      log('公开接口已接上扩展的解析器：', base);
    } catch (error) {
      console.warn(TAG, '拿不到扩展的解析器，hasFloorVoice 退回内置判断（结果基本一致，但极端写法可能不同）', error?.message || error);
    }
  }

  function observe() {
    const chat = doc.querySelector('#chat');
    if (!chat) return false;
    const mo = new top.MutationObserver(records => {
      let any = false;
      for (const r of records) {
        const host = floorOfMutation(r);
        if (host) { markFloor(Number(host.getAttribute('mesid'))); any = true; continue; }
        for (const n of r.addedNodes || []) {
          if (n.nodeType !== 1) continue;
          if (n.matches?.('.mes[mesid]')) { markFloor(Number(n.getAttribute('mesid'))); any = true; continue; }
          const inside = n.querySelectorAll?.('.mes[mesid]');   // 一次插入多楼（懒加载/整段重画）
          if (inside?.length) {
            for (const mes of inside) markFloor(Number(mes.getAttribute('mesid')));
            any = true;
          }
        }
      }
      if (any) queue();
    });
    mo.observe(chat, { childList: true, subtree: true });
    cleanups.push(() => mo.disconnect());
    return true;
  }