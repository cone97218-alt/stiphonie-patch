/* ============================================================================
 * 小手机（ST-iPhonie）补丁 · 热更新加载器 v3
 * ----------------------------------------------------------------------------
 * 粘进「酒馆助手 → 脚本」一次，之后每次打开/刷新酒馆自动取最新版。
 *
 * 取不到时的顺序：本机缓存 → raw.githubusercontent → jsDelivr（三条线）
 *                 → 酒馆自己的转发（/proxy/，需要开着 enableCorsProxy）
 * 一条成功就把代码存进本机缓存，下次网络不通也能用最后一版。
 *
 * 排查：控制台执行 __stiphoniePatch.diagnose()，会把“找没找到酒馆/聊天区/
 *      工具按钮”列出来。
 * ========================================================================== */
{
  const OWNER = 'cone97218-alt';
  const REPO = 'stiphonie-patch';
  const BRANCH = 'main';
  const FILE = 'dist/stiphonie-patch.js';

  const TAG = '[小手机·补丁]';
  const CACHE = 'stipn.patch.code';
  const RAW = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${FILE}`;
  const SOURCES = [
    RAW,
    `https://cdn.jsdelivr.net/gh/${OWNER}/${REPO}@${BRANCH}/${FILE}`,
    `https://fastly.jsdelivr.net/gh/${OWNER}/${REPO}@${BRANCH}/${FILE}`,
    `https://gcore.jsdelivr.net/gh/${OWNER}/${REPO}@${BRANCH}/${FILE}`,
    `https://cdn.statically.io/gh/${OWNER}/${REPO}/${BRANCH}/${FILE}`,
    `/proxy/${RAW}`,                       // 酒馆自己的转发（要开 enableCorsProxy）
  ];

  const top = (() => {
    try {
      if (window.parent && window.parent !== window) {
        const p = window.parent;
        if (p.SillyTavern || p.document?.getElementById?.('chat')) return p;
      }
    } catch { /* 跨域就用自己这层 */ }
    return window;
  })();

  const say = (text, kind = 'error') => {
    try { if (top.toastr) return top.toastr[kind](text, '小手机补丁', { timeOut: 6000 }); } catch { /* 忽略 */ }
    console[kind === 'error' ? 'error' : 'info'](TAG, text);
  };

  async function get(url, ms = 8000) {
    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), ms);
    try {
      const response = await fetch(url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now(), { cache: 'no-store', signal: control.signal });
      if (!response.ok) throw Error('HTTP ' + response.status);
      return await response.text();
    } finally { clearTimeout(timer); }
  }

  function looksLikePatch(code) {
    return typeof code === 'string' && /ST-iPhonie/.test(code) && /__stiphoniePatch/.test(code);
  }

  let cached = null;
  function readCache() {
    try {
      const raw = top.localStorage.getItem(CACHE);
      return raw && looksLikePatch(raw) ? raw : null;
    } catch { return null; }
  }
  function writeCache(code) {
    try { top.localStorage.setItem(CACHE, code); } catch { /* 存不下就算了 */ }
  }

  function run(code, from) {
    new Function(code)();
    const version = top.__stiphoniePatch?.version || '?';
    console.info(TAG, `v${version} 已生效 · 来自 ${from}`);
    return version;
  }

  const failed = [];

  async function install() {
    // 1) 先试网络
    for (const src of SOURCES) {
      const shown = src.startsWith('/proxy/') ? '酒馆转发' : new URL(src).host;
      try {
        const code = await get(src);
        if (!looksLikePatch(code)) throw Error('内容不是补丁脚本');
        const version = run(code, shown);
        writeCache(code);
        if (cached) say(`补丁已更新到 v${version}`, 'info');
        return true;
      } catch (error) {
        failed.push(shown + (error.name === 'AbortError' ? '（超时）' : '（' + error.message + '）'));
        console.warn(TAG, '这一路没取到：', shown, '-', error.name === 'AbortError' ? '超时' : error.message);
      }
    }
    // 2) 全都取不到：用上次成功的那份
    const code = readCache();
    if (code) {
      const version = run(code, '本机缓存');
      say(`网络不通，用的是上次下到的 v${version}`, 'warning');
      return true;
    }
    console.error(TAG, '全部失败：', failed.join(' / '));
    say('补丁没加载成功（' + failed.length + ' 条线路都不通）。先检查是不是上不了 GitHub；' +
        '也可以用 F12 把控制台里 [小手机·补丁] 开头的几行发给我。');
    return false;
  }

  cached = readCache();
  top.__stiphonieReload = install;
  install();
}
