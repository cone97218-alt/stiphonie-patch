# ST-iPhonie 补丁 · stiphonie-patch

给「小手机」（[ST-iPhonie](https://github.com/hey8v0/ST-iPhonie)）打的几处覆盖式修正，用**酒馆助手（JS-Slash-Runner）脚本**的形式加载，不改插件本体、不会随插件更新失效。

| # | 修正 | 说明 |
|---|---|---|
| ① | 正文声波变小、变柔 | 图标 65%，播放时柱子平滑追音量，不再一格一格硬跳 |
| ② | 保留原文引号 | 原文用 `「」『』""`，显示就还是它们，不再被统一成 `“”` |
| ③ | 双语去重 | `中文（中文）` 这种重复括号自动去掉；`Hello（你好）` 这种真双语不动 |
| ④ | 工具按钮归位 | 每层楼右侧的「小手机工具」收进酒馆原生的 `⋯ 更多` 菜单，并去掉菜单里的「生图 / 配图」 |

> ③ 的**根本解决**在提示词里，不在脚本里。请把 [`docs/预设提示词-双语.md`](docs/预设提示词-双语.md) 里那段加进小手机的语音预设；脚本只负责兜底。

## 安装

### 方式 A：热更新加载器（推荐）

1. 把 [`loader.js`](loader.js) 整段粘进 酒馆助手 →「脚本」→ + 脚本 → 保存；
2. 刷新一次页面，控制台出现 `[小手机·补丁] vX.Y.Z 已生效` 就装好了。

**之后不用再碰它：**

- 每次打开酒馆自动取最新版；
- 页面一直开着时，每 10 分钟对一次版本，有新版就**当场换掉，不用刷新**；
- 从后台切回来时也会顺手查一次（手机上很常见）；
- 想立刻检查：控制台执行 `__stiphonieReload(true)`。

换版时旧的一版会先 `stop()` 再装新的，样式和监听不会叠加。

### 方式 B：直接粘贴补丁

不想依赖网络时，把 [`dist/stiphonie-patch.js`](dist/stiphonie-patch.js) 整段粘进酒馆助手脚本即可（更新时要自己重新粘一次）。

## 开关表

脚本顶部 `OPTIONS`：

```js
waves:     { enabled, scale, smoothMs, easing, staggerMs, readyDot, playedLine }
quotes:    { enabled, keepCurly }
bilingual: { enabled, dedupeParen }
tools:     { enabled, iconScale, hideDrawInMenu }
debug:     false
```

- `waves.scale`：`0.65` → 想更小改 `0.55`，想大一点改 `0.8`
- `waves.smoothMs`：柱子追上音量的时间。嫌太软降到 `80`，还嫌硬就 `160~200`
- `waves.staggerMs`：相邻柱子错开的毫秒。`0` = 完全同步
- `quotes.keepCurly`：原文就是弯引号时要不要也保持（`false` 会统一成直角引号，一般不用动）
- `tools.enabled: false`：工具按钮留在原来的位置
- `tools.hideDrawInMenu: false`：把「生图 / 配图」放回菜单（默认屏蔽）

改完保存脚本、刷新页面生效。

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
