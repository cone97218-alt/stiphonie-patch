  /* ------------------------------------------------------------------ *
   * ⑨ 控制面板：魔法棒菜单 →「手机补丁」（Vue 3，改完即时生效，存 localStorage）
   *    显示的是 OPTIONS 里的值；面板只改值，不碰插件。
   * ------------------------------------------------------------------ */
  const PANEL_KEY = 'stipn.panel';
  /** 出厂值：面板只存“和它不一样”的项 */
  const PANEL_DEFAULTS = JSON.parse(JSON.stringify(OPTIONS));
  const WAND_ID = 'stipn-wand-entry';
  const PANEL_TABS = ['现状', '外观', '菜单', '隐藏楼层', '注入', '音乐', '其他', '日志'];
  // parent：总开关关掉时，这一项变灰不可点
  const PANEL_ITEMS = [
    {tab:'外观', path:'waves.enabled', label:'接管声波', type:'switch', hint:"让补丁接管声波外观：缩小、平滑、颜色"},
    {tab:'外观', path:'waves.scale', label:'大小', type:'range', min:0.4, max:1.2, step:0.05, parent:'waves.enabled', hint:"整组声波的尺寸倍率，1 = 插件原样"},
    {tab:'外观', path:'waves.smoothMs', label:'起伏平滑', type:'range', min:0, max:400, step:20, unit:'ms', parent:'waves.enabled', hint:"柱子追音量用的过渡时间，0 = 插件那种一格一格跳"},
    {tab:'外观', path:'waves.staggerMs', label:'错峰', type:'range', min:0, max:40, step:2, unit:'ms', parent:'waves.enabled', hint:"每根柱子依次晚一点起步，看起来像波动"},
    {tab:'外观', path:'waves.color', label:'颜色', type:'color', parent:'waves.enabled', hint:"空着就跟主题；选了就固定这个颜色（柱子和两个小标记一起变）"},
    {tab:'外观', path:'waves.readyDot', label:'就绪圆点', type:'switch', parent:'waves.enabled', hint:"已生成但还没播过的台词，波下面一个小圆点"},
    {tab:'外观', path:'waves.playedLine', label:'播过横线', type:'switch', parent:'waves.enabled', hint:"已经播过的台词，波下面一条小横线"},
    {tab:'菜单', path:'tools.enabled', label:'按钮收进「更多」', type:'switch', hint:"把每层的「小手机工具」按钮收进酒馆原生的 ⋯ 菜单。纯净阅读这类主题会把 ⋯ 容器挪走，补丁发现按钮跑出楼层范围会自动留在原位"},
    {tab:'菜单', path:'tools.iconScale', label:'图标大小', type:'range', min:0.6, max:1, step:0.05, parent:'tools.enabled', hint:"收进 ⋯ 以后那个图标的尺寸倍率"},
    {tab:'菜单', path:'tools.hideDrawInMenu', label:'菜单里隐藏生图', type:'switch', hint:"去掉插件弹出菜单里的「生图 / 配图」那几行，和搬不搬家无关"},
    {tab:'隐藏楼层', path:'hiddenVoice.enabled', label:'补丁接管隐藏楼', type:'switch', hint:"不接管的话：隐藏楼的标签原样显示，也不能生成配音"},
    {tab:'隐藏楼层', path:'hiddenVoice.write', label:'允许生成配音', type:'switch', parent:'hiddenVoice.enabled', hint:"点配音时临时取消隐藏，写完自动改回；中途关页面下次打开补回"},
    {tab:'隐藏楼层', path:'hiddenVoice.render', label:'重画楼里的标签', type:'switch', parent:'hiddenVoice.enabled', hint:"把隐藏楼里的台词/音效/配乐标签重画成按钮，不存盘、模型看不到"},
    {tab:'注入', path:'voiceExtras.sounds', label:'配音时补音效', type:'switch', need:'sounds', hint:'手动配音那一次请求里加音效规则，写回的 <sfx>/<ambience> 插在对应台词后面'},
    {tab:'注入', path:'voiceExtras.soundRule', label:'音效规则文本', type:'text', rows:12, parent:'voiceExtras.sounds', hint:'补丁注入给模型的音效规则。点开可以改，空着＝用补丁内置那份；支持 {{氛围音}} {{音效}} {{名单}} 三个占位符，会被替换成音效库里的真实名字'},
    {tab:'注入', path:'voiceExtras.bgm', label:'配音时补配乐', type:'switch', need:'bgm', hint:'手动配音那一次请求里加配乐规则，写回的 <bgm> 放正文最前面'},
    {tab:'注入', path:'storyPrompt.strip', label:'正文不写音效配乐', type:'switch', hint:'把插件塞进正文请求的音效、配乐、台词规则剪掉，标签只从手动配音那一次出'},
    {tab:'注入', path:'storyPrompt.all', label:'连别的规则一起剪', type:'switch', parent:'storyPrompt.strip', hint:'连记忆、人设、知情范围、防截断也一起剪，正文会明显变差'},
    {tab:'音乐', path:'defaultSource.enabled', label:'自动添加音源', type:'switch', hint:"设置 → 音乐里缺音源时，自动加落月API（QQ音乐）和 GD 音乐台（网易云 / JOOX），刷新一次可见"},
    {tab:'音乐', action:'gd', label:'重新添加默认音源', type:'button', parent:'defaultSource.enabled', hint:"重新加一遍（删过也能加回来），刷新页面后出现在音源列表"},
    {tab:'其他', path:'publicApi', label:'目录插件接口', type:'switch', hint:"给目录/楼层管理类插件用的只读接口（apiVersion 5），关掉就还原插件原本的 window.stIphonie"},
    {tab:'其他', path:'captureVoice', label:'抓配音请求', type:'switch', hint:"手动配音那一次请求贴到页面底部，含①补丁加进去的规则 ②全部提示词 ③模型返回；点「只看重点」只看规则那几条。默认关；关掉时底部那个黑框会立刻收掉"},
    {tab:'其他', path:'debug', label:'调试日志', type:'switch', hint:"控制台打印补丁自己的日志"},
    {tab:'其他', action:'diagnose', label:'自检', type:'button', hint:"打印当前状态并弹一条提示，用来确认补丁有没有跑起来"},
  ];
  const PANEL_CSS_ID = 'stipn-panel-css';
  let panelApp = null, panelBox = null, vueLoading = null;

  const getPath = (obj, p) => p.split('.').reduce((o, k) => o?.[k], obj);
  const setPath = (obj, p, v) => {
    const keys = p.split('.'), last = keys.pop();
    let at = obj;
    for (const k of keys) { if (typeof at[k] !== 'object' || at[k] === null) at[k] = {}; at = at[k]; }
    at[last] = v;
  };
  /** 这两项还要插件自己开着才有效，面板里跟着一起变灰 */
  const PLUGIN_NEED = {
    sounds: () => ttsSettings()?.sounds?.enabled === true,
    bgm: () => { const m = ttsSettings()?.music; return !!(m?.bgm && m.bgm !== 'off'); },
  };
  const NEED_HINT = {sounds: '插件里「正文音效」没开', bgm: '插件里「背景音乐」是关的'};
  /** 只存和默认值不一样的那几项：以后改了默认值，用户那边不会卡在旧值上 */
  function savePanel() {
    try {
      const out = {};
      for (const item of PANEL_ITEMS) {
        if (!item.path) continue;
        const v = getPath(OPTIONS, item.path);
        if (v !== getPath(PANEL_DEFAULTS, item.path)) out[item.path] = v;
      }
      top.localStorage.setItem(PANEL_KEY, JSON.stringify(out));
    } catch { /* 无痕模式 */ }
  }
  function loadPanel() {
    try {
      const saved = JSON.parse(top.localStorage.getItem(PANEL_KEY) || '{}');
      for (const [p, v] of Object.entries(saved || {})) {
        if (typeof v !== typeof getPath(PANEL_DEFAULTS, p)) continue;
        setPath(OPTIONS, p, v);
      }
    } catch { /* 忽略 */ }
  }
  function resetPanel() {
    for (const item of PANEL_ITEMS) if (item.path) setPath(OPTIONS, item.path, getPath(PANEL_DEFAULTS, item.path));
    try { top.localStorage.removeItem(PANEL_KEY); } catch { /* 忽略 */ }
    afterPanelChange('waves.enabled');
  }

  /** 改了某个开关之后：该重画的马上重画 */
  function afterPanelChange(path) {
    try {
      if (String(path).startsWith('waves.')) { removeCSS(); injectCSS(); }
      if (/^(waves|tools|hiddenVoice)\./.test(path)) { needsFull = true; pass(true); }
      // 已经开着的菜单也跟着变（不用等下次点开）
      if (path === 'tools.hideDrawInMenu') {
        for (const el of doc.body?.children || []) if (el.classList?.contains('sttts-context-menu')) cleanMenu(el);
      }
      if (path === 'publicApi') { if (OPTIONS.publicApi === false) restorePublicApi(); else installPublicApi(); }
      if (path === 'captureVoice' && !OPTIONS.captureVoice) closeCatch();
      if (path === 'captureVoice' || String(path).startsWith('storyPrompt') || String(path).startsWith('voiceExtras')) refreshFetchHook();
      if (String(path).startsWith('defaultSource')) seedMusicSource();
    } catch { /* 忽略 */ }
  }
  function refreshFetchHook() {
    try { if (top.fetch?.__stipnCapture && originalFetch) top.fetch = originalFetch; } catch { /* 忽略 */ }
    originalFetch = null;
    installFetchHook();
  }

  /** 手动热更新：抓最新脚本就地替换（脚本自己会先 stop 旧版），带 cache-buster 绕开 CDN 缓存 */
  // api: GitHub 的 contents 接口不走 CDN 缓存，永远是最新提交（返回 base64）
  const PATCH_URLS = [
    'https://raw.githubusercontent.com/cone97218-alt/stiphonie-patch/main/dist/stiphonie-patch.js',
    {url: 'https://api.github.com/repos/cone97218-alt/stiphonie-patch/contents/dist/stiphonie-patch.js?ref=main', api: true},
    'https://cdn.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/dist/stiphonie-patch.js',
    'https://fastly.jsdelivr.net/gh/cone97218-alt/stiphonie-patch@main/dist/stiphonie-patch.js',
    'https://cdn.statically.io/gh/cone97218-alt/stiphonie-patch/main/dist/stiphonie-patch.js',
  ];
  const patchVersionOf = code => /const VERSION = '([^']+)'/.exec(String(code || ''))?.[1] || '';
  const versionRank = v => String(v).split('.').map(n => parseInt(n, 10) || 0);
  /** a 比 b 新？ */
  function isNewer(a, b) {
    const x = versionRank(a), y = versionRank(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
    return false;
  }
  /** base64 的 UTF-8 文本（GitHub contents 接口给的就是这个） */
  function b64Text(value) {
    try {
      const bytes = Uint8Array.from(top.atob(String(value || '').replace(/\s+/g, '')), c => c.charCodeAt(0));
      return new TextDecoder('utf-8').decode(bytes);
    } catch { return ''; }
  }
  /** 几个源并行取，挑版本号最高的那份就地替换（CDN 之间不同步也不会拿到旧的） */
  async function hotUpdate() {
    const before = VERSION;
    const got = [];
    await Promise.all(PATCH_URLS.map(async src => {
      const url = typeof src === 'string' ? src : src.url;
      try {
        // 加时间戳 + no-store：尽量绕开浏览器和 CDN 的缓存
        const res = await (originalFetch || top.fetch).call(top, url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now(), {cache: 'no-store'});
        if (!res.ok) throw Error('HTTP ' + res.status);
        let text;
        if (typeof src === 'object' && src.api) {
          const json = await res.json();
          text = b64Text(json?.content);
        } else text = await res.text();
        if (!/__stiphoniePatch/.test(text) || !/ST-iPhonie/.test(text)) throw Error('内容不对');
        const v = patchVersionOf(text);
        if (!v) throw Error('没有版本号');
        got.push({v, text});
      } catch { /* 这个源算了 */ }
    }));
    if (!got.length) throw Error('拉不到（网络或代理）');
    got.sort((a, b) => (isNewer(a.v, b.v) ? -1 : isNewer(b.v, a.v) ? 1 : 0));
    const best = got[0];
    if (!isNewer(best.v, before)) {
      if (best.v === before) return {before, now: before, stale: false};
      // 全部源都比本地旧：几乎都是 CDN 还没同步，不是“推送失败”
      return {before, now: before, stale: true, seen: best.v};
    }
    new Function(best.text)();
    return {before, now: top.__stiphoniePatch?.version || best.v, stale: false};
  }

  function panelCSS() {
    if (doc.getElementById(PANEL_CSS_ID)) return;
    const style = doc.createElement('style');
    style.id = PANEL_CSS_ID;
    style.textContent = `
.stipn-mask{position:fixed;inset:0;z-index:2147483200;background:var(--stipn-mask,rgba(0,0,0,.45));display:flex;align-items:center;justify-content:center;padding:16px;font:14px/1.5 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-tap-highlight-color:transparent}
/* 毛玻璃：底色一定是实色（酒馆主题给透明色时会算一个不透明底色），后面再模糊一层 */
.stipn-card{width:min(420px,100%);max-height:82vh;display:flex;flex-direction:column;border-radius:16px;overflow:hidden;
  background:var(--stipn-bg,rgba(28,28,36,.9));color:var(--stipn-fg,#e9e9f2);border:1px solid var(--stipn-line,rgba(255,255,255,.14));
  backdrop-filter:blur(20px) saturate(150%);-webkit-backdrop-filter:blur(20px) saturate(150%);
  box-shadow:0 24px 60px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.08)}
.stipn-head{display:flex;align-items:center;gap:8px;padding:12px 14px;font-weight:600;border-bottom:1px solid var(--stipn-line,rgba(255,255,255,.14))}
.stipn-head small{margin-left:auto;font-weight:400;opacity:.55;font-size:12px}
.stipn-head button{border:0;background:none;color:inherit;font-size:20px;line-height:1;padding:0 4px;cursor:pointer;opacity:.7}
.stipn-head .stipn-refresh{font-size:16px;opacity:.65;padding:2px 6px}
.stipn-head .stipn-refresh[data-busy="1"]{opacity:1;animation:stipn-spin .9s linear infinite}
@keyframes stipn-spin{to{transform:rotate(360deg)}}
.stipn-tabs{display:flex;gap:2px;padding:8px 10px 0;flex-wrap:wrap}
.stipn-tabs button{border:0;background:none;color:inherit;opacity:.55;font:inherit;font-size:13px;padding:5px 10px;border-radius:8px;cursor:pointer}
.stipn-tabs button[data-on="1"]{opacity:1;background:var(--stipn-chip,rgba(128,128,128,.22))}
.stipn-body{overflow:auto;padding:6px 14px 10px}
.stipn-row{display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--stipn-line,rgba(255,255,255,.14));cursor:pointer}
.stipn-row:last-child{border-bottom:0}
.stipn-row.stipn-off{opacity:.35;cursor:default}
.stipn-row.stipn-off input,.stipn-row.stipn-off button{pointer-events:none}
.stipn-note{display:flex;gap:9px;padding:9px 0;border-bottom:1px solid var(--stipn-line,rgba(255,255,255,.14));line-height:1.55}
.stipn-note:last-child{border-bottom:0}
.stipn-mark{flex:0 0 12px;text-align:center;opacity:.5;font-weight:700}
.stipn-note.stipn-warn{color:#f0b46a}
.stipn-note.stipn-warn .stipn-mark{opacity:1}
.stipn-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.stipn-row input[type=checkbox]{appearance:none;flex:0 0 38px;width:38px;height:22px;border-radius:99px;background:var(--stipn-chip,rgba(128,128,128,.4));position:relative;cursor:pointer;transition:background .15s}
.stipn-row input[type=checkbox]::after{content:'';position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .15s}
.stipn-row input[type=checkbox]:checked{background:#4c9aff}
.stipn-row input[type=checkbox]:checked::after{transform:translateX(16px)}
.stipn-row input[type=range]{flex:0 0 120px;accent-color:#4c9aff}
.stipn-row input[type=color]{flex:0 0 34px;width:34px;height:24px;padding:0;border:1px solid var(--stipn-line,rgba(255,255,255,.14));border-radius:7px;background:none;cursor:pointer;appearance:none;-webkit-appearance:none}
.stipn-row input[type=color]::-webkit-color-swatch-wrapper{padding:2px}
.stipn-row input[type=color]::-webkit-color-swatch{border:0;border-radius:5px}
.stipn-mini{white-space:nowrap!important;flex:0 0 24px;width:24px;height:24px;line-height:1;border:0;background:none;color:inherit;opacity:.55;font-size:14px;cursor:pointer;padding:0}
.stipn-mini:hover{opacity:1}
.stipn-val{flex:0 0 48px;text-align:right;font-variant-numeric:tabular-nums;opacity:.7;font-size:13px}
.stipn-foot{display:flex;gap:8px;padding:10px 14px;border-top:1px solid var(--stipn-line,rgba(255,255,255,.14))}
/* 音效规则编辑框：默认折叠，展开后可编辑，大屏一层铺满 */
.stipn-text{display:block;padding:8px 0;border-bottom:1px solid var(--stipn-line,rgba(255,255,255,.14))}
.stipn-text:last-child{border-bottom:0}
.stipn-text.stipn-off{opacity:.35;cursor:default}
.stipn-text-head{display:flex;align-items:center;gap:12px;cursor:pointer;flex-wrap:nowrap}
.stipn-text-head .stipn-name{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stipn-text-head .stipn-val{flex:0 0 auto;white-space:nowrap;text-align:right;font-size:13px;opacity:.7}
.stipn-caret{flex:0 0 14px;opacity:.6;font-size:12px;text-align:center}
.stipn-text-body{margin-top:8px}
.stipn-text-body textarea{width:100%;box-sizing:border-box;font:12px/1.55 ui-monospace,Consolas,monospace;color:inherit;background:var(--stipn-field,rgba(128,128,128,.14));border:1px solid var(--stipn-line,rgba(255,255,255,.18));border-radius:8px;padding:8px;resize:vertical;min-height:120px}
.stipn-text-foot{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}
.stipn-text-foot .stipn-mini{flex:0 0 auto;width:auto;padding:4px 10px;border:1px solid var(--stipn-line,rgba(255,255,255,.18));border-radius:7px;font-size:12px}
.stipn-big{width:min(920px,96vw);height:min(86vh,900px);max-height:none}
.stipn-big-text{flex:1;width:100%;box-sizing:border-box;margin:0;padding:12px;font:13px/1.6 ui-monospace,Consolas,monospace;color:inherit;background:var(--stipn-field,rgba(128,128,128,.12));border:0;border-top:1px solid var(--stipn-line,rgba(255,255,255,.14));resize:none}

.stipn-foot button{flex:1;border:1px solid var(--stipn-line,rgba(255,255,255,.14));background:var(--stipn-chip,rgba(255,255,255,.06));color:inherit;font:inherit;font-size:13px;padding:8px;border-radius:9px;cursor:pointer}
.stipn-foot button:active{transform:scale(.98)}`;
    doc.head.append(style);
  }

  /* ---- 颜色：读酒馆主题，但把透明度去掉（主题是透明/照片壁纸时也能看清） ---- */
  function parseColor(value) {
    const s = String(value || '').trim();
    let m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i.exec(s);
    if (m) {
      const raw = m[4];
      const a = raw === undefined ? 1 : (raw.endsWith('%') ? parseFloat(raw) / 100 : parseFloat(raw));
      return {r: +m[1], g: +m[2], b: +m[3], a: Number.isFinite(a) ? a : 1};
    }
    m = /^#([0-9a-f]{3,8})$/i.exec(s);
    if (m) {
      const h = m[1];
      const hex = h.length <= 4 ? h.split('').map(x => x + x).join('') : h;
      return {
        r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16),
        a: hex.length >= 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
      };
    }
    return null;
  }
  const colorLum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

  function applyPanelColors(target = panelBox) {
    const box = target;
    if (!box) return;
    let tint = null, body = null;
    try {
      const probe = doc.createElement('div');
      probe.style.cssText = 'position:absolute;left:-9999px;top:0;width:1px;height:1px;pointer-events:none';
      doc.body.append(probe);
      const read = name => {
        probe.style.backgroundColor = 'transparent';
        probe.style.backgroundColor = `var(${name})`;
        return parseColor(getComputedStyle(probe).backgroundColor);
      };
      tint = read('--SmartThemeBlurTintColor');
      body = read('--SmartThemeBodyColor');
      probe.remove();
    } catch { /* 读不到就用默认 */ }

    const tintUsable = !!tint && tint.a >= 0.15;
    const bodyUsable = !!body && body.a >= 0.5;
    // 底色：主题给了不透明色就用它；透明（照片壁纸/透明主题）就按正文颜色判断亮暗
    const base = tintUsable ? {r: tint.r, g: tint.g, b: tint.b} : (bodyUsable && colorLum(body) < 128 ? {r: 246, g: 246, b: 250} : {r: 26, g: 26, b: 34});
    const dark = colorLum(base) < 140;
    const fgOk = bodyUsable && Math.abs(colorLum(body) - colorLum(base)) > 70;
    const fg = fgOk ? body : (dark ? {r: 233, g: 233, b: 242} : {r: 27, g: 27, b: 34});
    const ink = dark ? 255 : 0;

    panelBox.style.setProperty('--stipn-bg', `rgba(${base.r},${base.g},${base.b},.9)`);
    panelBox.style.setProperty('--stipn-fg', `rgb(${fg.r | 0},${fg.g | 0},${fg.b | 0})`);
    panelBox.style.setProperty('--stipn-line', `rgba(${ink},${ink},${ink},.14)`);
    panelBox.style.setProperty('--stipn-chip', `rgba(${ink},${ink},${ink},.1)`);
    panelBox.style.setProperty('--stipn-mask', dark ? 'rgba(0,0,0,.5)' : 'rgba(0,0,0,.28)');
  }

  /** 先拿到 Vue：CDN 两个源都试 */
  function loadVue() {
    if (top.Vue?.createApp) return Promise.resolve(top.Vue);
    if (vueLoading) return vueLoading;
    const urls = ['https://cdn.jsdelivr.net/npm/vue@3.5.13/dist/vue.global.prod.js', 'https://unpkg.com/vue@3.5.13/dist/vue.global.prod.js'];
    vueLoading = new Promise((resolve, reject) => {
      const next = i => {
        if (i >= urls.length) return reject(Error('Vue 没下载成功（检查网络或代理）'));
        const s = doc.createElement('script');
        s.src = urls[i];
        s.onload = () => (top.Vue?.createApp ? resolve(top.Vue) : next(i + 1));
        s.onerror = () => next(i + 1);
        doc.head.append(s);
      };
      next(0);
    });
    return vueLoading;
  }

  function buildPanel(Vue) {
    const {h, createApp, reactive} = Vue;
    const self = {tab: PANEL_TABS[0], open: true, version: VERSION};
    return createApp({
      data() { return {tab: self.tab, busy: false, openText: '', bigText: '', draft: '', state: reactive(Object.fromEntries(PANEL_ITEMS.filter(i => i.path).map(i => [i.path, getPath(OPTIONS, i.path)])))}; },
      methods: {
        toggleText(item) {
          this.openText = this.openText === item.path ? '' : item.path;
        },
        bigEdit(item) {
          this.bigText = item.path;
          this.draft = String(this.state[item.path] || '') || defaultSoundRule();
        },
        saveBig() {
          const path = this.bigText;
          this.bigText = '';
          const item = PANEL_ITEMS.find(i => i.path === path);
          if (item) this.set(item, this.draft === defaultSoundRule() ? '' : this.draft);
        },
        set(item, value) {
          if (item.parent && this.state[item.parent] === false) return;   // 总开关关着：子项改了也不认
          if (item.need && !(PLUGIN_NEED[item.need]?.() ?? true)) return;  // 插件那边没开：也不认
          this.state[item.path] = value;
          setPath(OPTIONS, item.path, value);
          savePanel();
          afterPanelChange(item.path);
        },
        run(item) {
          if (item.action === 'gd') {
            const n = Math.max(0, addGdSource());
            const live = seedLive();
            const total = sourceCount();
            top.toastr?.info?.(live
              ? `音源已就位，共 ${total} 条（设置 → 音乐 里能看到）`
              : `已写入 ${n} 条（共 ${total} 条），马上刷新页面让扩展读进去…`, '小手机·补丁', {timeOut: 5000});
            if (!live) setTimeout(() => { try { top.location.reload(); } catch { /* 忽略 */ } }, 1600);
          }
          else if (item.action === 'diagnose') diagnose();
        },
        reset() { resetPanel(); for (const i of PANEL_ITEMS) if (i.path) this.state[i.path] = getPath(OPTIONS, i.path); top.toastr?.info?.('已恢复默认', '小手机·补丁'); },
        /** 「现状」页：按当前开关，用大白话说清楚现在发生了什么、会有什么后果 */
        summary() {
          const on = p => this.state[p] !== false;
          const S = ttsSettings() || {};
          const voiceOn = S.general?.voiceEnabled !== false;
          const mode = S.general?.voiceMode || 'inline';
          const pluginSounds = S.sounds?.enabled === true;
          const pluginBgm = !!(S.music?.bgm && S.music.bgm !== 'off');
          const lines = [], warns = [];
          const pct = Math.round((Number(this.state['waves.scale']) || 1) * 100);
          const color = this.state['waves.color'] || '';

          // 外观
          lines.push(on('waves.enabled')
            ? `声波按钮缩到 ${pct}%，播放时平滑地跟着音量起伏${color ? `，颜色固定 ${color}` : '，颜色跟随主题'}${on('waves.readyDot') || on('waves.playedLine') ? '，还带已播/未播的小标记' : ''}`
            : '声波按钮保持插件原样：大一些、一格一格地跳');

          // 菜单
          lines.push((on('tools.enabled') ? '每层楼的小手机工具按钮收进了酒馆的 ⋯ 菜单' : '小手机工具按钮还在原来的位置')
            + (on('tools.hideDrawInMenu') ? '，点开看不到「生图 / 配图」' : '，点开能看到「生图 / 配图」'));

          // 隐藏楼层
          if (!on('hiddenVoice.enabled')) lines.push('隐藏楼层完全不接管：里面的标签会以 <i-tts>…</i-tts> 原文显示，也不能给它们生成配音');
          else lines.push((on('hiddenVoice.render') ? '隐藏楼层里的标签会正常显示成按钮' : '隐藏楼层里的标签仍然是原文')
            + '，' + (on('hiddenVoice.write') ? '可以给它们生成配音（过程中会临时取消隐藏一两秒，随后自动改回）' : '但不能给它们生成配音'));

          // 注入
          const strip = on('storyPrompt.strip'), all = strip && on('storyPrompt.all');
          lines.push(strip
            ? `写故事那一次请求里，音效、配乐、台词规则都会被剪掉，正文里不会出现任何标签${all ? '；连记忆、人设、知情范围、防截断也一起剪了，正文质量会明显掉' : ''}`
            : '写故事那一次请求保持插件原样，模型会在写正文时顺手写标签');
          const extras = [];
          if (on('voiceExtras.sounds') && pluginSounds) extras.push('音效');
          if (on('voiceExtras.bgm') && pluginBgm) extras.push('配乐');
          lines.push(extras.length
            ? `手动配音（点整楼生成语音 / 重新标注台词）时会顺带补上${extras.join('和')}，回来的标签自动插进正文`
            : '手动配音只会出台词标签，不会补音效或配乐');

          // 音乐
          lines.push(on('defaultSource.enabled')
            ? '如果设置 → 音乐里没有音源，会自动补落月API（QQ音乐 / 网易云）和 GD 音乐台'
            : '不碰设置里的音源');

          // 其他
          const other = [];
          if (on('publicApi')) other.push('目录类插件可以查询哪层楼有语音');
          if (on('captureVoice')) other.push('每次手动配音都会把请求和返回贴在页面底部');
          if (on('debug')) other.push('控制台会打印调试日志');
          if (other.length) lines.push(other.join('；'));

          // 需要提醒的冲突
          if (!voiceOn) warns.push('插件的「正文语音」是关的：声波、配音、写回都不会发生');
          if (strip && voiceOn && mode === 'inline') warns.push('插件现在是「正文里顺手写」，但正文请求的台词规则被剪掉了：正文不会有台词标签，只能靠手动配音补');
          if (on('voiceExtras.sounds') && !pluginSounds) warns.push('「配音时补音效」开着，但插件的「正文音效」是关的，实际不会补');
          if (on('voiceExtras.bgm') && !pluginBgm) warns.push('「配音时补配乐」开着，但插件的「背景音乐」是关的，实际不会补');
          if (strip && voiceOn && !on('voiceExtras.sounds') && !on('voiceExtras.bgm')) warns.push('正文不写标签、配音也不补：整条链上不会有任何标签');
          if (on('hiddenVoice.enabled') && !on('hiddenVoice.write')) warns.push('隐藏楼能看见标签，但配不了音（「允许生成配音」关着）');
          return {lines, warns};
        },
        logView() {
          const list = logBook.slice(-150).reverse();
          const row = e => h('div', {class: 'stipn-note'}, [
            h('span', {class: 'stipn-mark'}, String(e.kind || '信').slice(0, 1)),
            h('span', {}, new Date(e.t).toTimeString().slice(0, 8) + '  ' + e.text),
          ]);
          return [
            h('div', {class: 'stipn-note ' + 'stipn-warn'}, [h('span', {class: 'stipn-mark'}, '·'), h('span', {}, '共 ' + logBook.length + ' 条，新的在上面')]),
            h('button', {type: 'button', class: 'stipn-mini', onClick: () => { logBook.length = 0; this.tab = '现状'; setTimeout(() => { this.tab = '日志'; }, 30); }}, '清空'),
            ...list.map(row),
          ];
        },
        summaryView() {
          const {lines, warns} = this.summary();
          const row = (text, cls, mark) => h('div', {class: 'stipn-note ' + cls}, [h('span', {class: 'stipn-mark'}, mark), h('span', {}, text)]);
          return [
            ...lines.map(t => row(t, '', '·')),
            ...warns.map(t => row(t, 'stipn-warn', '!')),
          ];
        },
        close() { hidePanel(); },
        async update() {
          if (this.busy) return;
          this.busy = true;
          try {
            const {before, now, stale, seen} = await hotUpdate();
            if (stale) {
              try { top.toastr?.warning?.(`CDN 还没同步（只拿到 v${seen}，当前 v${before}），等一两分钟再点一次`, '小手机·补丁', {timeOut: 7000}); } catch { /* 忽略 */ }
              return;
            }
            try { top.toastr?.info?.(now === before ? `已经是最新：v${now}` : `已更新到 v${now}`, '小手机·补丁', {timeOut: 4000}); } catch { /* 忽略 */ }
            // 新脚本会先停掉旧版（面板跟着关），再打开一次以便看到新版本号
            setTimeout(() => { try { top.__stiphoniePatch?.openPanel?.(); } catch { /* 忽略 */ } }, 700);
          } catch (error) {
            try { top.toastr?.error?.(error.message || '更新失败', '小手机·补丁', {timeOut: 6000}); } catch { /* 忽略 */ }
          } finally { this.busy = false; }
        },
        row(item) {
          const at = this.tab === item.tab;
          if (!at) return null;
          // 总开关关掉、或插件那边的开关没开 → 变灰、点不动
          const offParent = !!item.parent && this.state[item.parent] === false;
          const offPlugin = !!item.need && !(PLUGIN_NEED[item.need]?.() ?? true);
          const off = offParent || offPlugin;
          const cls = 'stipn-row' + (off ? ' stipn-off' : '');
          const hint = (offPlugin ? (NEED_HINT[item.need] || '') : '') || item.hint || '';
          if (item.type === 'button') {
            return h('div', {class: cls, title: hint, onClick: () => { if (!off) this.run(item); }}, [h('span', {class: 'stipn-name'}, item.label), h('span', {class: 'stipn-val'}, '›')]);
          }
          const value = this.state[item.path];
          if (item.type === 'text') {
            // 默认折叠：点标题展开，展开后是普通文本框；「大屏编辑」铺满整个面板
            const open = this.openText === item.path;
            const custom = String(value || '').trim();
            return h('div', {class: cls + ' stipn-text', title: hint, 'data-open': open ? '1' : '0'}, [
              h('div', {class: 'stipn-text-head', onClick: () => { if (!off) this.toggleText(item); }}, [
                h('span', {class: 'stipn-name'}, item.label),
                h('span', {class: 'stipn-val'}, custom ? '已改过' : '用默认的'),
                h('span', {class: 'stipn-caret'}, open ? '▾' : '▸'),
              ]),
              open ? h('div', {class: 'stipn-text-body'}, [
                h('textarea', {
                  rows: item.rows || 10, spellcheck: false, disabled: off,
                  value: custom || defaultSoundRule(),
                  onInput: e => this.set(item, e.target.value || ''),
                }),
                h('div', {class: 'stipn-text-foot'}, [
                  h('button', {type: 'button', class: 'stipn-mini', disabled: off, onClick: () => this.set(item, '')}, '恢复默认'),
                  h('button', {type: 'button', class: 'stipn-mini', disabled: off, onClick: () => this.bigEdit(item)}, '大屏编辑'),
                ]),
              ]) : null,
            ]);
          }
          if (item.type === 'color') {
            return h('label', {class: cls, title: hint}, [
              h('span', {class: 'stipn-name'}, item.label),
              h('span', {class: 'stipn-val'}, value ? value : '跟主题'),
              h('input', {
                type: 'color', value: value || '#7aa2f7', disabled: off,
                onInput: e => this.set(item, e.target.value),
                onChange: e => this.set(item, e.target.value),
              }),
              h('button', {
                type: 'button', class: 'stipn-mini', title: '跟主题', disabled: off,
                onClick: e => { e.preventDefault(); e.stopPropagation(); if (!off) this.set(item, ''); },
              }, '↺'),
            ]);
          }
          if (item.type === 'range') {
            return h('label', {class: cls, title: hint}, [
              h('span', {class: 'stipn-name'}, item.label),
              h('input', {type: 'range', min: item.min, max: item.max, step: item.step, value, disabled: off, onInput: e => this.set(item, Number(e.target.value))}),
              h('span', {class: 'stipn-val'}, String(value) + (item.unit || '')),
            ]);
          }
          return h('label', {class: cls, title: hint}, [
            h('span', {class: 'stipn-name'}, item.label),
            h('input', {type: 'checkbox', checked: !!value, disabled: off, onChange: e => this.set(item, e.target.checked)}),
          ]);
        },
      },
      render() {
        if (this.bigText) {
          return h('div', {class: 'stipn-mask'}, [
            h('div', {class: 'stipn-card stipn-big'}, [
              h('div', {class: 'stipn-head'}, ['大屏编辑：音效规则',
                h('button', {type: 'button', title: '关闭', onClick: () => { this.bigText = ''; }}, '×')]),
              h('textarea', {
                class: 'stipn-big-text', spellcheck: false,
                value: this.draft, onInput: e => { this.draft = e.target.value; },
              }),
              h('div', {class: 'stipn-foot'}, [
                h('button', {type: 'button', onClick: () => { this.draft = defaultSoundRule(); }}, '恢复默认'),
                h('button', {type: 'button', onClick: () => this.saveBig()}, '保存'),
                h('button', {type: 'button', onClick: () => { this.bigText = ''; }}, '取消'),
              ]),
            ]),
          ]);
        }
        return h('div', {class: 'stipn-mask', onClick: e => { if (e.target === e.currentTarget) this.close(); }}, [
          h('div', {class: 'stipn-card'}, [
            h('div', {class: 'stipn-head'}, [
              '手机补丁',
              h('small', 'v' + VERSION),
              h('button', {class: 'stipn-refresh', type: 'button', title: '检查更新', 'data-busy': this.busy ? '1' : '0', onClick: () => this.update()}, '↻'),
              h('button', {type: 'button', title: '关闭', onClick: () => this.close()}, '×'),
            ]),
            h('div', {class: 'stipn-tabs'}, PANEL_TABS.map(t => h('button', {type: 'button', 'data-on': t === this.tab ? '1' : '0', onClick: () => { this.tab = t; }}, t))),
            h('div', {class: 'stipn-body'}, this.tab === '日志' ? this.logView() : (this.tab === '现状' ? this.summaryView() : PANEL_ITEMS.map(item => this.row(item)).filter(Boolean))),
            h('div', {class: 'stipn-foot'}, [h('button', {type: 'button', onClick: () => this.reset()}, '恢复默认'), h('button', {type: 'button', onClick: () => this.close()}, '关闭')]),
          ]),
        ]);
      },
    });
  }

  function openPanel() {
    if (panelApp) { applyPanelColors(); panelBox.style.display = ''; return; }
    loadVue().then(Vue => {
      panelCSS();
      panelBox = doc.createElement('div');
      panelBox.id = 'stipn-panel-box';
      doc.body.append(panelBox);
      panelApp = buildPanel(Vue);
      panelApp.mount(panelBox);
      applyPanelColors();                       // 每次打开都按当前主题重算底色
    }).catch(error => {
      try { top.toastr?.error?.(error.message, '手机补丁'); } catch { /* 忽略 */ }
    });
  }
  function hidePanel() {
    if (!panelBox) return;
    panelBox.style.display = 'none';
  }
  function closePanel() {
    panelApp?.unmount?.();
    panelApp = null;
    panelBox?.remove();
    panelBox = null;
  }

  /** 魔法棒菜单里加一行「手机补丁」（酒馆的菜单可能还没画出来，等一会儿） */
  function mountWand() {
    let tries = 0;
    const mount = () => {
      if (doc.getElementById(WAND_ID)) return;
      const menu = doc.getElementById('extensionsMenu');
      if (!menu) { if (tries++ < 60) setTimeout(mount, 500); return; }
      const box = doc.createElement('div');
      box.className = 'extension_container';
      box.innerHTML = `<div id="${WAND_ID}" class="list-group-item flex-container flexGap5 interactable" tabindex="0"><div class="fa-solid fa-mobile-screen extensionsMenuExtensionButton"></div><span>手机补丁</span></div>`;
      box.firstElementChild.addEventListener('click', openPanel);
      menu.append(box);
    };
    mount();
  }