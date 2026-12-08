/* ============================================================================
 * 小手机（ST-iPhonie）补丁 · 热更新加载器 v2
 * ----------------------------------------------------------------------------
 * 只需要粘进「酒馆助手 → 脚本」一次，之后永远不用再碰：
 *   · 每次打开酒馆：自动取最新版补丁来跑；
 *   · 页面一直开着：每 10 分钟对一次版本，有新版就当场换掉（不用刷新）；
 *   · 想立刻检查：控制台执行 __stiphonieReload(true)。
 *
 * 换补丁只改仓库里的 dist/stiphonie-patch.js，这里不用动。
 * 加载失败（断网/CDN 抽风）只会少几个修正，页面其它功能照常。
 * ========================================================================== */
{
  const OWNER = 'cone97218-alt';
  const REPO = 'stiphonie-patch';
  const BRANCH = 'main';
  const FILE = 'dist/stiphonie-patch.js';
  const VERSION_FILE = 'version.json';
  const CHECK_MS = 10 * 60 * 1000;      // 开着页面时的版本检查间隔

  const TAG = '[小手机·补丁]';
  const RAW = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}`;
  // raw 最快反映新提交（缓存约 5 分钟）；jsDelivr 的 @main 可能压旧版十几小时，放后面兜底
  const SOURCES = [
    `${RAW}/${FILE}`,
    `https://cdn.jsdelivr.net/gh/${OWNER}/${REPO}@${BRANCH}/${FILE}`,
    `https://fastly.jsdelivr.net/gh/${OWNER}/${REPO}@${BRANCH}/${FILE}`,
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
    try {
      if (top.toastr) return top.toastr[kind](text, '小手机补丁');
    } catch { /* 忽略 */ }
    console[kind === 'error' ? 'error' : 'info'](TAG, text);
  };

  /** 取一段文本，每个源最多等 8 秒 */
  async function get(url) {
    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), 8000);
    try {
      const response = await fetch(url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now(), { cache: 'no-store', signal: control.signal });
      if (!response.ok) throw Error('HTTP ' + response.status);
      return await response.text();
    } finally { clearTimeout(timer); }
  }

  let retries = 0;

  /** 换上新版补丁；补丁自己会先停掉上一版，所以不会叠加 */
  async function install(reason = '') {
    for (const base of SOURCES) {
      try {
        const code = await get(base);
        // 仓库地址填错时，有些站点会回一个 HTML 页面：先确认拿到的确实是补丁
        if (!/ST-iPhonie/.test(code) || !/__stiphoniePatch/.test(code)) throw Error('内容不是补丁脚本');
        new Function(code)();
        const version = top.__stiphoniePatch?.version || '?';
        console.info(TAG, `v${version} 已生效${reason ? '（' + reason + '）' : ''} · 来自 ${new URL(base).host}`);
        return true;
      } catch (error) {
        console.warn(TAG, '这一路没取到：', new URL(base).host, '-', error.name === 'AbortError' ? '超时' : error.message);
      }
    }
    say('补丁没加载成功：检查仓库是否公开、网络能否访问 raw.githubusercontent.com / jsDelivr');
    return false;
  }

  /** 仓库里现在是多少版 */
  async function remoteVersion() {
    for (const base of [`${RAW}/${VERSION_FILE}`, `https://cdn.jsdelivr.net/gh/${OWNER}/${REPO}@${BRANCH}/${VERSION_FILE}`]) {
      try {
        const json = JSON.parse(await get(base));
        if (json?.version) return String(json.version);
      } catch { /* 换下一个源 */ }
    }
    return '';
  }

  async function check() {
    const loaded = top.__stiphoniePatch?.version || '';
    const remote = await remoteVersion();
    if (!remote) return;
    if (remote === loaded) return;
    if (retries >= 3) return;                         // 防止某个源一直给旧版时反复重载
    retries++;
    console.info(TAG, `发现新版本 ${remote}（当前 ${loaded || '未加载'}），正在替换`);
    if (await install('热更新 ' + remote)) say(`已热更新到 v${remote}`, 'info');
  }

  // 手动检查：__stiphonieReload(true) 会强制重装
  top.__stiphonieReload = async force => {
    if (force) { retries = 0; return install('手动'); }
    return check();
  };

  (async () => {
    await install();
    // 页面一直开着时也要跟上：定时对版本，有新就当场换
    setInterval(() => { check().catch(() => {}); }, CHECK_MS);
    // 从后台切回来时顺手看一眼（手机上很常见）
    try {
      top.document.addEventListener('visibilitychange', () => { if (top.document.visibilityState === 'visible') check().catch(() => {}); });
    } catch { /* 忽略 */ }
  })();
}
