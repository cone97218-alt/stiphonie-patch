/* ============================================================================
 * 小手机（ST-iPhonie）补丁合集 —— 酒馆助手（JS-Slash-Runner）脚本
 * ----------------------------------------------------------------------------
 * 只做“覆盖式修正”，不替换插件里的任何函数。
 *
 * 用法：酒馆 → 扩展 → 酒馆助手 →「脚本」→ + 脚本 → 整段粘进来 → 保存 → 刷新页面。
 * 不想要某一项：面板里关，或改下面的 OPTIONS；整套停用就直接停用脚本。
 *
 * ----------------------------------------------------------------------------
 * 目录（按文件里的出现顺序，章节号是历史编号，方便和 README 对照）
 *
 *   ① 声波外观      缩小 + 播放时平滑追音量 + 颜色可自选
 *   ④ 工具按钮      把每层楼右侧的「小手机工具」收进酒馆原生的「⋯ 更多」
 *   ④-2 菜单屏蔽    去掉插件菜单里的「生图 / 配图」
 *   ④-3 隐藏楼层    隐藏（is_system）的楼也能配音，声波也显示回来
 *   ⑤ 抓配音请求    把配音那一次请求和返回贴到页面底部（排错用）
 *   ⑦ 配音补音效    手动配音那次请求里补规则，回来的标签写进正文
 *      ├─ @pure 区  纯函数：正则、readExtras()、planExtras()、规则文案。
 *      │           只吃字符串，不碰 DOM/定时器/网络；demo/pure-test.js
 *      │           会把这一段整段抠出来在 Node 里跑（毫秒级）
 *      └─ ⑦-0       正文请求里剪掉音效/配乐/台词规则
 *   ⑧ 默认音源      落月API（QQ/网易云）+ GD音乐台，缺了自动补
 *   ⑨ 控制面板      魔法棒 →「手机补丁」：Vue 面板，逐项开关，即时生效并本地保存
 *   ⑥ 公开接口      按楼层查语音（给目录/楼层管理类插件用）
 *
 * 排错约定：能静默的地方一律不静默——失败走 warn()（控制台 + 抓包框，
 * 关键路径还会弹一次提示）；写回过程的分步结果都在抓包的【写回结果】里。
 *
 * 引号和「（中文）」重复这两类问题不由补丁处理：台词格式用自由正文
 * （{{角色}}|{{情绪}}|{{文本}}）时，插件自己就不写引号、也不补译文。
 *
 * ----------------------------------------------------------------------------
 * 这份 dist/stiphonie-patch.js 是 build.js 把 src/*.js 按文件名顺序拼出来的，
 * 别直接改它：改 src/ 里对应的模块，然后 `node build.js`。
 * src 各模块共用同一个作用域（顺序就是下面的目录顺序），所以：
 *   · 跨模块共享的东西在 00-head.js 里声明（OPTIONS / TAG / log / warn / liveCtx）
 *   · 新增模块记得用两位数前缀命名（比如 45-xxx.js），插在哪就排在哪
 * ========================================================================== */
{
  // ============================ 开关表 ============================
  const OPTIONS = {
    waves: {
      enabled: true,
      scale: 0.65,                            // 图标倍率，1 = 原样
      smoothMs: 120,                          // 播放时柱子“追”音量的时间
      easing: 'cubic-bezier(.33,0,.15,1)',
      staggerMs: 8,                           // 相邻柱子错开的时间
      readyDot: true,
      playedLine: true,
      color: '',                              // 空 = 跟主题（插件的 --sttts-quote），填了就固定这个颜色
    },
    tools: {
      enabled: true,                          // 把工具按钮收进「⋯ 更多」
      iconScale: 0.8,                         // 收进去以后图标缩小一点
      hideDrawInMenu: true,                   // 菜单里不显示「生图 / 配图」（含给选中文字生图）
    },
    // 隐藏楼层（is_system）：允许生成配音，并让它的声波显示回来
    //   · 关掉就完全回到插件原样：隐藏楼层不能再配音，声波也不画
    hiddenVoice: {
      enabled: true,
      write: true,                            // 点「整楼生成语音 / 重新标注台词」时临时取消隐藏（写完自动恢复）
      render: true,                           // 隐藏楼层里已有的标签也画成声波（同步假渲染，不存盘）
    },
    // 手动配音（回复后单独配音 / 整楼生成语音）时，把「正文音效」「背景音乐」的规则
    // 一起补进那一次请求，并把模型写的 <sfx>/<ambience>/<bgm> 写回正文
    voiceExtras: {
      sounds: true,                           // 音效库开着时才补（设置 → 音效 → 正文音效）
      bgm: true,                              // 背景音乐没关时才补（设置 → 音乐）
      soundRule: '',                          // 自己改的音效规则；空 = 用补丁内置那份
    },
    // 默认音源：列表里没有这条时帮你加一条（刷新一次页面才在设置里看到）
    defaultSource: {
      enabled: true,
      id: 'gd-music',
    },
    // 正文请求里去掉插件的这几段规则：音效 / 配乐 / 台词（TTS）。
    // 写故事那次一个标签都不出，音效、音乐、TTS 全留到手动配音那次请求
    storyPrompt: {
      strip: true,                            // 关掉 = 插件原样（正文里顺手写标签）
      all: false,                             // true = 连插件别的规则（记忆、人设…）也一并去掉
    },
    // 排查用：把「回复后单独配音」那次请求的正文和模型返回贴到页面上
    // （只在请求里带 ⇒ 的配音请求上生效；默认关，关着就一个字都不显示）
    captureVoice: false,
    // 柏宝绘相册：把柏宝绘出的图同步进小手机的相册（相册和图片查看器就能看到）
    //   只读消息上的 extra.bbiImage，不写正文、不碰楼层、不调任何绘图接口
    bbAlbum: true,
    debug: false,
  };
  // ================================================================

  const TAG = '[小手机·补丁]';
  const VERSION = '1.21.45';
  const CSS_ID = 'stipn-patch-css';

  // 酒馆助手的脚本可能跑在页面里的框里：正文和酒馆都在外面那一层
  const top = (() => {
    try {
      if (window.parent && window.parent !== window) {
        const p = window.parent;
        if (p.SillyTavern || p.document?.getElementById?.('chat')) return p;
      }
    } catch { /* 跨域就用自己这层 */ }
    return window;
  })();
  const doc = top.document;
  const ctx = (() => { try { return top.SillyTavern?.getContext?.() || null; } catch { return null; } })();
  /** 每次都现取：酒馆切换聊天时会换掉 chat 数组，缓存的那个会过期 */
  const liveCtx = () => { try { return top.SillyTavern?.getContext?.() || null; } catch { return null; } };
  /** 扩展自己的语音设置（音效库、配乐、预设都在里面） */
  const ttsSettings = () => { try { return liveCtx()?.extensionSettings?.stTtsDialogue || null; } catch { return null; } };
  const log = (...a) => { if (OPTIONS.debug) console.info(TAG, ...a); };

  /**
   * 出错时别静默：控制台一定留一条，页面底部（抓包框开着时）也写一行。
   * 关键路径（写回正文、保存聊天）还会弹一次提示，同一条 30 秒内只弹一次，不刷屏。
   */
  const lastWarn = new Map();
  function warn(where, error, {toast = false} = {}) {
    const msg = error?.message || String(error || '未知错误');
    try { console.warn(TAG, where, error); } catch { /* 忽略 */ }
    try { extrasTrace.push(`${where}失败：${msg}`); appendCatchTrace(); } catch { /* 早期还没有 extrasTrace */ }
    if (!toast) return;
    const now = Date.now();
    if ((lastWarn.get(where) || 0) > now - 30000) return;
    lastWarn.set(where, now);
    try { top.toastr?.warning?.(`${where}：${msg}`, '小手机·补丁', {timeOut: 8000}); } catch { /* 忽略 */ }
  }

  /** 补丁自己的结论提示（原来靠左上角小胶囊说话；胶囊删掉了，改成一个普通弹窗） */
  function notice(text) {
    try { top.toastr?.info?.(String(text), '小手机·补丁', {timeOut: 6000}); } catch { /* 忽略 */ }
    try { extrasTrace.push(String(text)); appendCatchTrace(); } catch { /* 忽略 */ }
  }

  const num = x => +Number(x).toFixed(2);
  const px = x => num(x * OPTIONS.waves.scale) + 'px';
  const raw = x => num(x) + 'px';