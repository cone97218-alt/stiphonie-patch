/* ============================================================================
 * 小手机（ST-iPhonie）补丁 · 热更新加载器
 * ----------------------------------------------------------------------------
 * 只需要粘进「酒馆助手 → 脚本」一次，之后永远不用再碰：
 * 每次打开或刷新酒馆，它都会去仓库取最新版补丁来跑。
 *
 * 换补丁只改仓库里的 dist/stiphonie-patch.js，这里不用动。
 * 取不到（断网 / CDN 抽风）只会少几个修正，页面其它功能照常；
 * 想当场重装一次：控制台执行 __stiphonieReload(true)。
 * ========================================================================== */
{
  const OWNER = 'cone97218-alt';
  const REPO = 'stiphonie-patch';
  const BRANCH = 'main';
  const FILE = 'dist/stiphonie-patch.js';

  const TAG = '[小手机·补丁]';
  // raw 最快反映新提交（缓存约 5 分钟）；jsDelivr 的 @main 可能压旧版十几小时，放后面兜底
  const SOURCES = [
    `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${FILE}`,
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

  const say = text => {
    try { if (top.toastr) return top.toastr.error(text, '小手机补丁'); } catch { /* 忽略 */ }
    console.error(TAG, text);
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

  /** 装上最新版补丁；补丁自己会先停掉上一版，所以重复执行不会叠加 */
  async function install() {
    for (const base of SOURCES) {
      try {
        const code = await get(base);
        // 仓库地址填错时，有些站点会回一个 HTML 页面：先确认拿到的确实是补丁
        if (!/ST-iPhonie/.test(code) || !/__stiphoniePatch/.test(code)) throw Error('内容不是补丁脚本');
        new Function(code)();
        console.info(TAG, `v${top.__stiphoniePatch?.version || '?'} 已生效 · 来自 ${new URL(base).host}`);
        return true;
      } catch (error) {
        console.warn(TAG, '这一路没取到：', new URL(base).host, '-', error.name === 'AbortError' ? '超时' : error.message);
      }
    }
    say('补丁没加载成功：检查仓库是否公开、网络能否访问 raw.githubusercontent.com / jsDelivr');
    return false;
  }

  top.__stiphonieReload = install;      // 控制台里 __stiphonieReload() 可手动重装
  install();
}
