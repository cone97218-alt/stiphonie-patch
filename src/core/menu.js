/* ------------------------------------------------------------------ *
 * ④-2 菜单里屏蔽「生图 / 配图」
 *      菜单是插件点在按钮上现画的（host-tools.js 的 show()），
 *      我们改不到它的行，只能在它插进 body 的那一刻把那一行摘掉。
 * ------------------------------------------------------------------ */
import {OPTIONS, doc, top, log, cleanups} from './shared.js';

const HIDE_ITEMS = [/生图/, /配图/];

export function cleanMenu(menu) {
  if (OPTIONS.tools.hideDrawInMenu === false) return;      // 和「收进更多」互不影响
  for (const item of menu.querySelectorAll('button[role="menuitem"]')) {
    const label = (item.textContent || '').trim();
    if (!label) continue;
    if (HIDE_ITEMS.some(re => re.test(label))) {
      item.remove();
      log('菜单里摘掉：', label);
    }
  }
}

/** 菜单是直接挂在 body 上的：盯着 body 新增的节点就够了（开关在 cleanMenu 里现判，随时改都生效） */
export function watchMenus() {
  if (!doc.body) return;
  const mo = new top.MutationObserver(records => {
    for (const r of records) {
      for (const node of r.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.classList?.contains('sttts-context-menu')) cleanMenu(node);
      }
    }
  });
  mo.observe(doc.body, {childList: true, subtree: false});
  cleanups.push(() => mo.disconnect());
}
