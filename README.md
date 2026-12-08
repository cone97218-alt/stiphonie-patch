# ST-iPhonie 补丁 · stiphonie-patch

给「小手机」（[ST-iPhonie](https://github.com/hey8v0/ST-iPhonie)）打的几处覆盖式修正，用**酒馆助手（JS-Slash-Runner）脚本**的形式加载，不改插件本体、不会随插件更新失效。

| # | 修正 | 说明 |
|---|---|---|
| ① | 正文声波变小、变柔 | 图标 65%，播放时柱子平滑追音量，不再一格一格硬跳 |
| ② | 保留原文引号 | 原文用 `「」『』""`，显示就还是它们，不再被统一成 `“”` |
| ③ | 正文原样 | 对白怎么写就怎么显示（`「hello」（你好）`），声波跟在后面；不再被插件换成“译文”再多显示一遍 |
| ④ | 工具按钮归位 | 每层楼右侧的「小手机工具」收进酒馆原生的 `⋯ 更多` 菜单，并去掉菜单里的「生图 / 配图」 |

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
debug:     false
```

- `waves.scale`：`0.65` → 想更小改 `0.55`，想大一点改 `0.8`
- `waves.smoothMs`：柱子追上音量的时间。嫌太软降到 `80`，还嫌硬就 `160~200`
- `waves.staggerMs`：相邻柱子错开的毫秒。`0` = 完全同步
- `bilingual.fixPreceding`：解析前摆正「外语（中文）」+标签的写法（默认开）
- `quotes.keepCurly`：原文就是弯引号时要不要也保持（`false` 会统一成直角引号，一般不用动）
- `tools.enabled: false`：工具按钮留在原来的位置
- `tools.hideDrawInMenu: false`：把「生图 / 配图」放回菜单（默认屏蔽）

改完保存脚本、刷新页面生效。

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

## 已知限制

- 工具按钮找不到 `.extraMesButtons` 容器时会退回原位（不会丢按钮）。如果你那版酒馆的类名不同，改 `extraHolder()` 里的选择器即可。
- ②③ 只处理插件画出来的 `.sttts-translation`；关掉「正文语音」时的纯文本渲染不处理。
- 双语规则写进预设后，脚本的 `dedupeParen` 可以留着当保险，也可以关掉。

## 许可

MIT
