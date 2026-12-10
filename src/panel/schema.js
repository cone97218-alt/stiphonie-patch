/* ------------------------------------------------------------------ *
 * 面板的“数据”：有哪些开关、默认值、存取
 *   界面在 Panel.vue / PanelRow.vue / PanelSummary.vue；
 *   这里只管值本身，不碰插件。
 * ------------------------------------------------------------------ */
import {reactive} from 'vue';
import {OPTIONS, top, ttsSettings} from '../core/shared.js';

export const PANEL_KEY = 'stipn.panel';
/** 出厂值：面板只存“和它不一样”的项 */
export const PANEL_DEFAULTS = JSON.parse(JSON.stringify(OPTIONS));
export const PANEL_TABS = ['现状', '外观', '菜单', '隐藏楼层', '音乐', '其他'];

// parent：总开关关掉时，这一项变灰不可点
export const PANEL_ITEMS = [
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
  {tab:'音乐', path:'defaultSource.enabled', label:'自动添加音源', type:'switch', hint:"设置 → 音乐里缺音源时，自动加落月API（QQ音乐）和 GD 音乐台（网易云 / JOOX），刷新一次可见"},
  {tab:'音乐', action:'gd', label:'重新添加默认音源', type:'button', parent:'defaultSource.enabled', hint:"重新加一遍（删过也能加回来），刷新页面后出现在音源列表"},
  {tab:'其他', path:'captureVoice', label:'抓配音请求', type:'switch', hint:"手动配音那一次请求贴到页面底部，含①补丁加进去的规则 ②全部提示词 ③模型返回；点「只看重点」只看规则那几条。默认关；关掉时底部那个黑框会立刻收掉"},
  {tab:'其他', path:'debug', label:'调试日志', type:'switch', hint:"控制台打印补丁自己的日志"},
  {tab:'其他', action:'diagnose', label:'自检', type:'button', hint:"打印当前状态并弹一条提示，用来确认补丁有没有跑起来"},
];

/** 面板改值：全部走这个响应式代理，界面才会跟着变 */
export const state = reactive(OPTIONS);

export const getPath = (obj, p) => p.split('.').reduce((o, k) => o?.[k], obj);
export const setPath = (obj, p, v) => {
  const keys = p.split('.'), last = keys.pop();
  let at = obj;
  for (const k of keys) { if (typeof at[k] !== 'object' || at[k] === null) at[k] = {}; at = at[k]; }
  at[last] = v;
};

/** 这两项还要插件自己开着才有效，面板里跟着一起变灰 */
export const PLUGIN_NEED = {
  sounds: () => ttsSettings()?.sounds?.enabled === true,
  bgm: () => { const m = ttsSettings()?.music; return !!(m?.bgm && m.bgm !== 'off'); },
};
export const NEED_HINT = {sounds: '插件里「正文音效」没开', bgm: '插件里「背景音乐」是关的'};

/** 只存和默认值不一样的那几项：以后改了默认值，用户那边不会卡在旧值上 */
export function savePanel() {
  try {
    const out = {};
    for (const item of PANEL_ITEMS) {
      if (!item.path) continue;
      const v = getPath(state, item.path);
      if (v !== getPath(PANEL_DEFAULTS, item.path)) out[item.path] = v;
    }
    top.localStorage.setItem(PANEL_KEY, JSON.stringify(out));
  } catch { /* 无痕模式 */ }
}

export function loadPanel() {
  try {
    const saved = JSON.parse(top.localStorage.getItem(PANEL_KEY) || '{}');
    for (const [p, v] of Object.entries(saved || {})) {
      if (typeof v !== typeof getPath(PANEL_DEFAULTS, p)) continue;
      setPath(state, p, v);
    }
  } catch { /* 忽略 */ }
}

/** 恢复默认：值全部清回出厂，界面由响应式自动更新（调用方再触发一次重绘） */
export function resetValues() {
  for (const item of PANEL_ITEMS) if (item.path) setPath(state, item.path, getPath(PANEL_DEFAULTS, item.path));
  try { top.localStorage.removeItem(PANEL_KEY); } catch { /* 忽略 */ }
}

/** 改一个开关：写值 + 存盘（重绘由调用方 afterPanelChange 负责） */
export function setOption(path, value) {
  setPath(state, path, value);
  savePanel();
}
