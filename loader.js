/* ============================================================================
 * 小手机（ST-iPhonie）补丁 · 热更新加载器
 * ----------------------------------------------------------------------------
 * 只需要把这一小段粘进「酒馆助手 → 脚本」一次。
 * 以后每次打开/刷新酒馆，它都会去仓库取最新版补丁来跑，你不用再改脚本。
 *
 * 用法：
 *   1. 把下面的 OWNER 改成你的 GitHub 用户名（仓库名默认 stiphonie-patch，改了也一起改）；
 *   2. 整段粘进酒馆助手脚本，保存，刷新页面；
 *   3. 控制台看到「[小手机·补丁] vX.Y.Z 已生效」就是好了。
 *
 * 取不到最新版时（断网、仓库私有、CDN 抽风）会提示，页面其余功能不受影响。
 * ========================================================================== */
{
  const OWNER = 'cone97218-alt';                 // ← 改成你的 GitHub 用户名
  const REPO = 'stiphonie-patch';        // ← 仓库名
  const BRANCH = 'main';
  const FILE = 'dist/stiphonie-patch.js';

  const TAG = '[小手机·补丁]';
  const SOURCES = [
    // raw 最快反映新提交（缓存约 5 分钟），jsDelivr 的 @main 可能压着旧版十几小时，所以放在后面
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

  (async () => {
    const bust = '?v=' + Date.now();
    for (const base of SOURCES) {
      // 一路慢不能拖住后面几路：给每一路一个上限，超时就换下一个源
      const control = new AbortController();
      const timer = setTimeout(() => control.abort(), 8000);
      try {
        const response = await fetch(base + bust, { cache: 'no-store', signal: control.signal });
        if (!response.ok) throw Error('HTTP ' + response.status);
        const code = await response.text();
        // 仓库地址填错时，有些站点会回一个 HTML 页面：先确认拿到的确实是补丁
        if (!/ST-iPhonie/.test(code) || !/stiphoniePatch|__stiphoniePatch/.test(code)) throw Error('内容不是补丁脚本');
        new Function(code)();
        console.info(TAG, '已从 ' + new URL(base).host + ' 下载并执行');
        return;
      } catch (error) {
        console.warn(TAG, '这一路没取到：', new URL(base).host, '-', error.name === 'AbortError' ? '超时' : error.message);
      } finally {
        clearTimeout(timer);
      }
    }
    say('补丁没加载成功：检查 OWNER/仓库名、仓库是否公开、网络是否能访问 jsDelivr');
  })();
}
