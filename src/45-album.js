  /* ------------------------------------------------------------------ *
   * ⑪ 柏宝绘相册：把柏宝绘出的图同步进小手机的相册
   *    只读 message.extra.bbiImage（柏宝绘自己写在消息上的记录），
   *    不写正文、不碰楼层、不调任何绘图接口。
   *    相册和图片查看器读的都是小手机自己的图库，所以要把字节存进来：
   *    按柏宝绘的文件路径去重，同一张图只会进相册一次。
   *    存进来之前压成 1400px / JPEG 0.85，手机里不用留两份原图。
   * ------------------------------------------------------------------ */
  const BB_KEY = 'stipn.bbAlbum';          // 已经导过的柏宝绘路径
  const BB_NAME = '柏宝绘_';                // 导进来的相册条目都用这个开头
  const BB_MAX_EDGE = 1400;
  const BB_QUALITY = 0.85;
  let bbBusy = false;

  /** 从一条消息里取出柏宝绘的图（只看当前这一页和已经画好的） */
  function bbPicturesOf(message) {
    const all = message?.extra?.bbiImage;
    if (!all || typeof all !== 'object') return [];
    const out = [];
    const swipeKeys = Object.keys(all);
    if (!swipeKeys.length) return out;
    // 同一条消息可能有好几页：优先当前页，没有就全要（去重靠路径，不会重复）
    const current = String(Number.isFinite(message?.swipe_id) ? message.swipe_id : 0);
    const order = [current, ...swipeKeys.filter(k => k !== current)];
    for (const key of order) {
      const byRole = all[key];
      if (!byRole || typeof byRole !== 'object') continue;
      for (const [role, list] of Object.entries(byRole)) {
        if (!Array.isArray(list)) continue;
        for (const item of list) {
          const path = String(item?.path || '').trim();
          if (!/^\/?user\/images\//.test(path)) continue;
          if (item?.status && item.status !== 'ready') continue;
          out.push({
            path: path.startsWith('/') ? path : '/' + path,
            role: String(role || '').trim(),
            prompt: String(item?.prompt || '').trim(),
            seed: Number.isFinite(item?.seed) ? item.seed : null,
            at: Number(item?.createdAt) || 0,
            floor: -1,
          });
        }
      }
    }
    return out;
  }

  /** 这个聊天里所有柏宝绘的图（按路径去重，楼层从 0 开始） */
  function bbPicturesIn(chat) {
    const seen = new Set(), out = [];
    (chat || []).forEach((message, floor) => {
      if (message?.is_user) return;
      for (const item of bbPicturesOf(message)) {
        if (seen.has(item.path)) continue;
        seen.add(item.path);
        out.push({...item, floor});
      }
    });
    return out;
  }

  function bbDone() {
    try { const raw = JSON.parse(top.localStorage.getItem(BB_KEY) || '{}'); return raw && typeof raw === 'object' ? raw : {}; } catch { return {}; }
  }
  function bbMark(path) {
    try {
      const done = bbDone();
      done[path] = 1;
      const keys = Object.keys(done);
      if (keys.length > 3000) for (const k of keys.slice(0, keys.length - 3000)) delete done[k];
      top.localStorage.setItem(BB_KEY, JSON.stringify(done));
    } catch { /* 无痕模式 */ }
  }

  /** 面板桥：小手机的相册就在那个 iframe 里，加图要走它自己的接口 */
  function bbPanelApi() {
    try {
      const frame = doc.querySelector('#sttts-panel iframe');
      const win = frame?.contentWindow;
      const bridge = top.__stIphoniePanelBridge;
      if (!win || !bridge?.connect) return null;
      const api = bridge.connect(win);
      return api && typeof api.addPhoto === 'function' && typeof api.listPhotos === 'function' ? api : null;
    } catch { return null; }
  }

  /** 压成 1400px 的 JPEG（压不了就用原图） */
  async function bbShrink(blob) {
    try {
      if (!blob?.size) return null;
      const bitmap = await createImageBitmap(blob);
      const scale = Math.min(1, BB_MAX_EDGE / Math.max(bitmap.width || 1, bitmap.height || 1));
      const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = doc.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h);
      try { bitmap.close?.(); } catch { /* 忽略 */ }
      const out = await new Promise(resolve => { try { canvas.toBlob(b => resolve(b), 'image/jpeg', BB_QUALITY); } catch { resolve(null); } });
      return out && out.size ? out : null;
    } catch { return null; }
  }

  function bbTitleOf(item, stamp) {
    const role = (item.role || context()?.name2 || '柏宝绘').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 24);
    const tail = item.seed != null ? item.seed : stamp;
    return `${BB_NAME}${role}_${tail}.jpg`;
  }

  /** 同步一次：把聊天里还没进相册的柏宝绘图存进小手机相册 */
  async function syncBaiBaiAlbum({ manual = false, limit = 30 } = {}) {
    if (OPTIONS.bbAlbum === false && !manual) return { skipped: '关着' };
    if (bbBusy) return { skipped: '正在同步' };
    const api = bbPanelApi();
    if (!api) return { skipped: '手机没打开（相册在手机里，打开手机再同步）' };
    bbBusy = true;
    try {
      const chat = chatNow();
      const todo = bbPicturesIn(chat);
      if (!todo.length) { if (manual) notice('这个聊天里没有柏宝绘的图'); return { added: 0, total: 0 }; }
      const done = bbDone();
      let known = new Set();
      try { known = new Set((await api.listPhotos()).map(row => String(row?.name || ''))); } catch { /* 读不到就只靠本地记录 */ }
      let added = 0, failed = 0;
      for (const item of todo) {
        if (added >= limit) break;
        if (done[item.path]) continue;
        const stamp = item.at || Date.now();
        const name = bbTitleOf(item, stamp);
        if (known.has(name)) { bbMark(item.path); continue; }
        try {
          const res = await (originalFetch || top.fetch).call(top, item.path, {credentials: 'omit'});
          if (!res.ok) throw Error('HTTP ' + res.status);
          const raw = await res.blob();
          const blob = await bbShrink(raw) || raw;
          await api.addPhoto({name, blob, info: [
            ['来源', '柏宝绘'],
            ['角色', item.role || ''],
            ['种子', item.seed != null ? String(item.seed) : ''],
            ['提示词', item.prompt ? String(item.prompt).slice(0, 300) : ''],
            ['楼层', item.floor >= 0 ? String(item.floor + 1) : ''],
          ].filter(row => row[1] !== '')});
          known.add(name);
          bbMark(item.path);
          added++;
        } catch (e) { failed++; warn('同步柏宝绘相册', e); }
      }
      if (added || manual) notice(added ? `柏宝绘的图已存进相册：${added} 张` + (failed ? `（${failed} 张没取到）` : '') : '相册里已经是最新的了');
      return {added, failed, total: todo.length};
    } finally { bbBusy = false; }
  }

  /** 手机开着的时候顺手同步（没开着就什么都不做，不占流量） */
  function installAlbumSync() {
    try {
      const timer = setInterval(() => {
        if (OPTIONS.bbAlbum === false || bbBusy) return;
        if (!bbPanelApi()) return;
        syncBaiBaiAlbum({limit: 6}).catch(() => { /* 忽略 */ });
      }, 8000);
      cleanups.push(() => clearInterval(timer));
    } catch { /* 忽略 */ }
  }
