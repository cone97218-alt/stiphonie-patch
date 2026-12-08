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

## 已知限制

- 工具按钮找不到 `.extraMesButtons` 容器时会退回原位（不会丢按钮）。如果你那版酒馆的类名不同，改 `extraHolder()` 里的选择器即可。
- ②③ 只处理插件画出来的 `.sttts-translation`；关掉「正文语音」时的纯文本渲染不处理。
- 双语规则写进预设后，脚本的 `dedupeParen` 可以留着当保险，也可以关掉。

## 许可

MIT
