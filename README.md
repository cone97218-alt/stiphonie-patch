# ST-iPhonie 补丁 · stiphonie-patch

给「小手机」（[ST-iPhonie](https://github.com/hey8v0/ST-iPhonie)）打的几处覆盖式修正，用**酒馆助手（JS-Slash-Runner）脚本**的形式加载，不改插件本体、不会随插件更新失效。

| # | 修正 | 说明 |
|---|---|---|
| ① | 正文声波变小、变柔 | 图标 65%，播放时柱子平滑追音量，不再一格一格硬跳 |
| ② | 保留原文引号 | 原文用 `「」『』""`，显示就还是它们，不再被统一成 `“”` |
| ③ | 正文原样 | 对白怎么写就怎么显示（`「hello」（你好）`），声波跟在后面；不再被插件换成“译文”再多显示一遍 |
| ④ | 工具按钮归位 | 每层楼右侧的「小手机工具」收进酒馆原生的 `⋯ 更多` 菜单，并去掉菜单里的「生图 / 配图」 |
| ⑤ | 隐藏楼层可用 | 隐藏（`is_system`）的旧楼也能生成配音；它的声道不再显示成 `<i-tts>` 原文，而是正常画出声波 |
| ⑥ | 配音顺手写音效 / 配歌 | 手动配音那一次请求里补上「正文音效」「背景音乐」的规则，模型写的 `<sfx>/<ambience>/<bgm>` 自动插进正文 |
| ⑦ | 默认音源 | 设置 → 音乐 里没有音源时，自动加「GD音乐台」（网易云 + JOOX） |
| ⑧ | 正文干净 | 正文请求里剪掉「音效 / 配乐 / 台词」三段规则，标签只在手动配音那次请求里出现 |
| ⑨ | 控制面板 | 酒馆的 **魔法棒菜单 →「手机补丁」**：Vue 面板，逐项开关，改完即时生效并存本地 |

> 想让引号里只留中文译文（`「hello」（你好）` → `“你好”`），把 `bilingual.fixPreceding` 打开即可；默认关，因为多数人想看见原文。

## 安装

### 方式 A：热更新加载器（推荐）

1. 把 [`loader.js`](loader.js) 整段粘进 酒馆助手 →「脚本」→ + 脚本 → 保存；
2. 刷新一次页面，控制台出现 `[小手机·补丁] vX.Y.Z 已生效` 就装好了。

**之后不用再碰它：** 每次打开或刷新酒馆都会自动取最新版；页面开着时不会自己动。
想当场重装一次（调试用）：控制台执行 `__stiphonieReload()`。

换版时旧的一版会先 `stop()` 再装新的，样式和监听不会叠加。

### 方式 B：直接粘贴补丁

不想依赖网络时，把 [`dist/stiphonie-patch.js`](dist/stiphonie-patch.js) 整段粘进酒馆助手脚本即可（更新时要自己重新粘一次）。

## 开关表

脚本顶部 `OPTIONS`：

```js
waves:     { enabled, scale, smoothMs, easing, staggerMs, readyDot, playedLine }
quotes:    { enabled, keepCurly }
bilingual: { enabled, keepOriginal, dedupeParen, fixPreceding }
tools:     { enabled, iconScale, hideDrawInMenu }
hiddenVoice: { enabled, write, render }
voiceExtras: { enabled, sounds, bgm }
defaultSource: { enabled, id }
storyPrompt: { strip, all }
debug:     false
```

- `waves.scale`：`0.65` → 想更小改 `0.55`，想大一点改 `0.8`
- `waves.smoothMs`：柱子追上音量的时间。嫌太软降到 `80`，还嫌硬就 `160~200`
- `waves.staggerMs`：相邻柱子错开的毫秒。`0` = 完全同步
- `bilingual.fixPreceding`：解析前摆正「外语（中文）」+标签的写法（默认开）
- `quotes.keepCurly`：原文就是弯引号时要不要也保持（`false` 会统一成直角引号，一般不用动）
- `tools.enabled: false`：工具按钮留在原来的位置
- `tools.hideDrawInMenu: false`：把「生图 / 配图」放回菜单（默认屏蔽）
- `hiddenVoice.enabled: false`：完全回到插件原样（隐藏楼层不能配音，也不画声波）
- `hiddenVoice.write: false`：只保留「声波显示」那部分，不碰隐藏标记（零风险）
- `hiddenVoice.render: false`：只保留「能配音」，隐藏楼层里仍然显示标签原文

改完保存脚本、刷新页面生效。

## 隐藏楼层（`is_system`）为什么原来不能用

插件有五处把这个字段当成“不是活着的回复”，所以不是拆掉一处就能通的：

| 位置 | 行为 |
|---|---|
| `host-pictures.js:928` `voiceMessage()` | 直接 `throw Error('这层楼不是角色的回复')` ← 你看到的那句 |
| `host-pictures.js:329` `planReply()` | 静默 `return {voiced:0,pictured:0}`，不报错 |
| `core/reply-revision.js:11` | 事务校验每次都重新判 `is_system`，标签写回前就中止 |
| `host-pictures.js:454` / `index.js:82` | 「回复后单独配音」「提前挑音色」跳过隐藏楼层 |
| `index.js:908-912` | 两个格式化钩子见到 `meta.isSystem` 就原样返回 → 声波从来不画，标签以 `<i-tts>…</i-tts>` 原文显示 |

**补丁怎么做**：点「整楼生成语音 / 重新标注台词」时，先在内存里把这层楼的标记临时改成“未隐藏”，
让插件正常发请求、写标签、`saveChat()`；写完（或失败）后约 1 秒自动改回隐藏，并**再保存一次**。
中途关掉页面/崩溃时，`localStorage` 里的恢复记录会在下次打开（或切回那个聊天）时自动补上。

- 隐藏楼层**已经有标签**时点「整楼生成语音」只是合成音频、不改正文，补丁不会动隐藏标记。
- 声波显示用的是**同步假渲染**：改标记 → `updateMessageBlock()`（同步、不存盘）→ 立刻改回。
  中间没有 `await`，聊天文件和模型都看不到这个瞬间。
- 第一次使用会弹一次确认框说明这件事，之后不再问。
- 觉得那 1~2 秒的窗口不能接受，把 `hiddenVoice.write` 关掉即可，只留零风险的显示修复。

## ⑥ 手动配音时顺手写音效 / 配歌

插件的「正文音效」（`<sfx>` / `<ambience>`）和「背景音乐」（`<bgm>`）规则**只在“正文请求”里发**，
所以选了「回复后单独配音」或手动点「整楼生成语音」时，正文里永远不会有这些标签。

补丁在**带 `⇒` 的那次配音请求**上补两段规则（跟在最后一条 user 消息后面，不改插件自己的提示词），
模型答完、插件把台词写进楼层之后，补丁再把标签插回正文：

- `<sfx>敲门|轻</sfx>` / `<ambience>雨夜</ambience>`：插在**对应那句台词**后面（模型是照原句定位的）；
- `<bgm>歌名 - 歌手</bgm>`：放在正文**最前面**；
- 只在这两个开关开着时才补：设置 → 音效 →「正文音效」、设置 → 音乐（不关）。
- **这层正文里已经有 `<sfx>/<ambience>/<bgm>` 就不补**（内联模式已经写过了），不会写两遍。
- 音效名字会带上自带音效包的名字名单，减少模型瞎编。

觉得多一次“写回”不放心，`voiceExtras.enabled: false` 就完全回到原样（连 fetch 都不包）。

## ⑧ 正文请求里不出现标签规则

插件会把「音效」「背景音乐」「台词（TTS）」三段规则塞进**正文请求**，于是写故事那次就顺手写了标签。
补丁在正文请求发出去之前，把这三段从 `messages` 里剪掉（**别的规则一条不动**：人设、记忆、知情范围、防截断……），
所以正文是干净的，标签只在**手动配音那一次请求**里出现（见 ⑥）。

- 识别方式：从 `context().extensionPrompts` 里取 `sttts.entry.*` 的原文（音效 = 同时含 `<ambience>` 和 `<sfx>`；
  配乐 = 含 `<bgm>`；台词 = 含 `<tts>` 且提到台词/朗读），再在请求体里按原文整段剪掉；
  发请求前 `extensionPrompts` 可能已被清掉，所以在 `GENERATION_AFTER_COMMANDS` 时留一份快照。
- `storyPrompt.strip: false` → 回到插件原样（正文里顺手写标签）。
- `storyPrompt.all: true` → 连插件别的规则也一起剪掉（只在正文请求里，谨慎用：记忆/人设都没了）。
- 剪掉以后，正文里就不会再有 `<sfx>`/`<bgm>`/`<tts>`，想给某层楼补标签就点「整楼生成语音 / 重新标注台词」。

## ⑦ 默认音源：GD音乐台

插件本身不带音源。补丁发现 设置 → 音乐 里缺这几条时，会自动加上（**刷新一次页面**才出现在列表里）：

| 音源 | 平台 | 搜索 | 取歌 |
|---|---|---|---|
| GD音乐台 | 网易云 `netease` | `types=search&source=netease&name={{query}}&count=30&pages=1` | `types=url&source=netease&id={{id}}&br=320` |
| GD音乐台 · JOOX | `joox` | 同上，`source=joox` | 同上，`source=joox` |

歌词都是 `types=lyric&source=<平台>&id={{id}}`。地址前缀统一是 `https://music-api.gdstudio.xyz/api.php?`。

**实测能用的只有这两个平台**：`tencent/qq`、`kuwo`、`kugou`、`migu`、`tidal`、`spotify`、`youtube`、`qobuz`、`deezer` 目前一律返回 400。
**接口一共只有这几种**：`search`（只搜单曲）、`url`、`pic`、`lyric`、`playlist`（按 id 取整个歌单）、`autosource`、`userlist`。
没有 `album`、`artist`（返回 400），也没有“按名字搜歌单”（`playlist&name=` 返回空数组），
所以插件里「搜专辑 / 搜歌手 / 搜歌单」那几栏配不了——填了 `playlistSearch` 也只会搜出空列表。

- 只加一次：删掉以后不会自己长回来；要再加执行 `__stiphoniePatch.addGdSource()`。
- 想换平台，把地址里的 `source=netease` 改成 `joox` 即可。
- 该接口是第三方公开服务（[GD音乐台](https://music.gdstudio.xyz)），按它自己的声明**仅供个人学习试听，禁止下载/传播/商用**，用它即表示同意。

## ⑨ 控制面板

酒馆右上角的**魔法棒菜单 →「手机补丁」**打开。Vue 3 面板（第一次打开时才从 CDN 拉 Vue，平时不加载）。

| Tab | 里有什么 |
|---|---|
| 外观 | 声波图标 / 大小 / 起伏平滑 / 错峰 / 就绪圆点 / 播过标记 / 颜色 |
| 文本 | 保留原文引号 / 弯引号也保留 / 双语处理 / 正文原样 / 去重复括号 / 解析前摆正 |
| 菜单 | 收进更多 / 隐藏生图 / 图标大小 |
| 隐藏楼层 | 允许配音 / 临时取消隐藏 / 显示声波 |
| 配音 | 补音效配乐 / 音效 / 配乐 / 正文不写标签 / 正文只留故事 |
| 音乐 | 自动加音源 / 重新添加 GD 音乐台 |
| 其他 | 目录接口 / 抓配音请求 / 调试日志 / 自检 |

- 改完**即时生效**：声波重注入 CSS、工具按钮重跑一遍、fetch 包装按开关重装。
- **颜色**：底色读酒馆的 `--SmartThemeBlurTintColor`，但**把透明度去掉**（照片壁纸/透明主题也不会看不见），
  再叠一层毛玻璃（`backdrop-filter: blur(20px)`）；主题给的色太淡时按正文颜色自动选深浅底色，
  文字颜色也按底色亮度校正，不会出现浅底浅字。
- 存在 `localStorage` 的 `stipn.panel`，只记“和出厂值不一样”的项，刷新后保留。
- 「恢复默认」把面板里所有项清回出厂值。
- 不想用面板也可以照旧改脚本顶部的 `OPTIONS`（面板里的值优先）。
- 控制台：`__stiphoniePatch.openPanel()` 可以直接打开面板。
- 标题栏的 **↻** 是手动热更新：绕过 CDN 缓存去拉最新脚本并就地替换（拉不到会有提示）。
  
> 推送后马上刷新却还是旧版，通常是 CDN 缓存：`raw.githubusercontent.com` 约 5 分钟、jsDelivr `@main` 最长 12 小时。点一下 ↻ 就绕过去了。

## 插件是怎么认出「这是一句台词」的

默认格式是 `“{译文}”<tts>角色|情绪|文本</tts>`，所以它要的是**引号里的译文 + 紧挨着的标签**二者齐全。`core/protocol.js` 的 `repaired()` 只认 `"" 「」 『』 ＂` 这几种引号，而且必须**紧贴** `<tts>`。

| 写法 | 插件看到什么 |
|---|---|
| `“你好”<tts>…</tts>` | ✅ 正常：引号里的就是译文 |
| `「こんにちは」<tts>…</tts>` | ✅ 能认（会先把「」转成 “”），但显示成弯引号 → 补丁②还原 |
| `「こんにちは」（你好）<tts>…</tts>` | ❌ 引号没有紧贴标签 → 当成「标签前面没译文」：原句留着，再补一句 → 重复 |
| `你好<tts>…</tts>`（没引号） | ⚠️ 退回 `looseLines`：把标签里的原文当显示文本，译文就丢了 |

`bilingual.fixPreceding` 就是在**插件解析之前**把第三种摆正成第一种（括号里的中文提到引号里），第四种暂不处理。

## 它到底改了什么

| 修正 | 手段 | 位置 |
|---|---|---|
| ① 声波 | 注入 CSS（`transition` + 尺寸） | `#stipn-patch-css` |
| ② 引号 | 渲染后读原始正文，还原译文最外层引号 | DOM 文字节点 |
| ③ 双语 | 显示层去掉重复括号 | `.sttts-translation` |
| ④ 工具按钮 | 把 `[data-sttts-tools]` 搬进 `.extraMesButtons` | 消息楼层 DOM |
| ⑤ 隐藏楼层 | 配音前临时取消隐藏（写完改回并再存一次）；显示用同步假渲染重画一次 | 聊天消息对象 + DOM |

② 必须改代码的原因：插件 `core/protocol.js` 的 `repaired()` 会先把 `「」『』""` 统一成 `“”`，`renderDialogue()` 又硬编码 `'“' + 译文 + '”'`，提示词层面改不动。

## 给插件作者：按楼层查语音（`apiVersion` 5）

`window.stIphonie` 保留原有全部字段，`apiVersion` 由补丁升到 **5**，新增三个只读方法。
**纯数据**：只读 `context().chat[i].mes`，不碰 DOM、不联网、不合成、不改聊天记录，未加载的历史楼层也查得到。

```js
const api = window.stIphonie;
if (api?.apiVersion >= 5) {
  api.hasFloorVoice(12);                       // true / false，同步
  api.getVoicedFloors({ from: 0, to: 1999 });  // [12, 15, 31] 升序
  api.getFloorVoiceState(12);                  // { available: true, cached: false }
}
```

- `hasFloorVoice(mesId)`：这一楼会不会被渲染出语音按钮。`is_user` / `is_system` 的楼层永远 `false`；
  「正文语音」关着、或「隐藏正文点击按钮」开着时，也和页面保持一致地返回 `false`。
  （注意：⑤ 让隐藏楼层在**页面上**重新画出了声波，但这个接口按已发布的约定仍然对隐藏楼层返回 `false`；
  需要区分的话可以用 `mesId >= 0 && !ctx.chat[mesId].is_system` 自己判断。）
- `getVoicedFloors({from, to})`：批量版本。首次调用会建一次索引（跳过没有标签的楼层），之后走缓存；
  楼层被编辑/滑动/删除、切换聊天时会自动失效，下次查询重建。
- `getFloorVoiceState(mesId)`：`cached` 只对**页面上已经渲染过、并且已生成过语音**的楼层为 `true`
  ——插件没有把「已合成」写进聊天记录，未渲染的楼层无法判断，所以那里一律 `false`（表示未知，不是"没有"）。

**真相来源**：补丁会 `import()` 扩展自己的 `core/protocol.js`，用的是同一个 `parseDialogue()`，
所以不会出现"接口说有、页面上没打标"。拿不到模块时（改了目录名、CSP 拦截）会退回内置判断，
控制台会提示一行；`__stiphoniePatch.diagnose()` 的「语音索引」一栏能看到当前用的是哪种。

**变更广播**（可选）：
```js
window.addEventListener('st-iphoni:voice-changed', e => e.detail.mesIds);
```

扩展哪天自己实现了这组接口（`typeof api.hasFloorVoice === 'function'`），补丁会自动让位，用它的。


## 性能笔记

- DOM 那遍按「变更楼层」处理（MutationObserver 给出脏集合，80ms 节流），不是每次渲染全量重扫；
  流式输出时同一层楼只会被处理一次。
- 每层只取一次原始正文（引号还原和「正文原样」共用）。
- window.stIphonie 的兼容层按原始对象缓存（WeakMap），读多少次都只包一次。
- 楼层语音索引在楼层编辑时增量更新，只有换聊天才整本重建。
- ⑤ 每层只多一次 `is_system` 属性判断；只有「隐藏 + 正文里有标签 + 还没画出声波」的楼层才会多一次同步重画，同一层 800ms 内不重复。普通楼层零开销。

## 已知限制

- 工具按钮找不到 `.extraMesButtons` 容器时会退回原位（不会丢按钮）。如果你那版酒馆的类名不同，改 `extraHolder()` 里的选择器即可。
- 隐藏楼层生成配音时，那 1~2 秒里楼层是“未隐藏”的：**如果正好在这期间发一条消息**，它会被带进模型上下文。概率极低但存在，介意就关 `hiddenVoice.write`。
- 群聊里 `saveChat()` 本身会抛错。恢复隐藏的那次保存失败时，恢复记录会留着，下次打开再补一次。
- ②③ 只处理插件画出来的 `.sttts-translation`；关掉「正文语音」时的纯文本渲染不处理。
- 双语规则写进预设后，脚本的 `dedupeParen` 可以留着当保险，也可以关掉。

## 许可

MIT
