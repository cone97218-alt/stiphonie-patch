<!-- 「现状」页：按当前开关，用大白话说清楚现在发生了什么、会有什么后果 -->
<template>
  <div>
    <div v-for="(text, i) in summary.lines" :key="'l' + i" class="stipn-note">
      <span class="stipn-mark">·</span>
      <span>{{ text }}</span>
    </div>
    <div v-for="(text, i) in summary.warns" :key="'w' + i" class="stipn-note stipn-warn">
      <span class="stipn-mark">!</span>
      <span>{{ text }}</span>
    </div>
  </div>
</template>

<script setup>
import {computed} from 'vue';
import {state, getPath} from './schema.js';
import {ttsSettings} from '../core/shared.js';

const summary = computed(() => {
  const on = p => getPath(state, p) !== false;
  const S = ttsSettings() || {};
  const voiceOn = S.general?.voiceEnabled !== false;
  const lines = [], warns = [];
  const pct = Math.round((Number(getPath(state, 'waves.scale')) || 1) * 100);
  const color = getPath(state, 'waves.color') || '';

  // 外观
  lines.push(on('waves.enabled')
    ? `声波按钮缩到 ${pct}%，播放时平滑地跟着音量起伏${color ? `，颜色固定 ${color}` : '，颜色跟随主题'}${on('waves.readyDot') || on('waves.playedLine') ? '，还带已播/未播的小标记' : ''}`
    : '声波按钮保持插件原样：大一些、一格一格地跳');

  // 菜单
  lines.push((on('tools.enabled') ? '每层楼的小手机工具按钮收进了酒馆的 ⋯ 菜单' : '小手机工具按钮还在原来的位置')
    + (on('tools.hideDrawInMenu') ? '，点开看不到「生图 / 配图」' : '，点开能看到「生图 / 配图」'));

  // 隐藏楼层
  if (!on('hiddenVoice.enabled')) lines.push('隐藏楼层完全不接管：里面的标签会以 <i-tts>…</i-tts> 原文显示，也不能给它们生成配音');
  else lines.push((on('hiddenVoice.render') ? '隐藏楼层里的标签会正常显示成按钮' : '隐藏楼层里的标签仍然是原文')
    + '，' + (on('hiddenVoice.write') ? '可以给它们生成配音（过程中会临时取消隐藏一两秒，随后自动改回）' : '但不能给它们生成配音'));

  lines.push('手动配音只出台词标签；BGM 和音效请用插件自己的「手动配音时一并标注 BGM 与音效」');

  // 音乐
  lines.push(on('defaultSource.enabled')
    ? '如果设置 → 音乐里没有音源，会自动补落月API（QQ音乐 / 网易云）和 GD 音乐台'
    : '不碰设置里的音源');

  // 其他
  const other = [];
  if (on('captureVoice')) other.push('每次手动配音都会把请求和返回贴在页面底部');
  if (on('debug')) other.push('控制台会打印调试日志');
  if (other.length) lines.push(other.join('；'));

  // 需要提醒的冲突
  if (!voiceOn) warns.push('插件的「正文语音」是关的：声波、配音、写回都不会发生');
  if (on('hiddenVoice.enabled') && !on('hiddenVoice.write')) warns.push('隐藏楼能看见标签，但配不了音（「允许生成配音」关着）');
  return {lines, warns};
});
</script>
