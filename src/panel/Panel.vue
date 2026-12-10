<!-- 控制面板：魔法棒菜单 →「手机补丁」（Vue 3 单文件组件，改完即时生效，存 localStorage） -->
<template>
  <div class="stipn-mask" @click.self="close">
    <div class="stipn-card">
      <div class="stipn-head">
        <span>手机补丁</span>
        <small>v{{ version }}</small>
        <button
          class="stipn-refresh" type="button" title="检查更新"
          :data-busy="busy ? '1' : '0'" @click="update">↻</button>
        <button type="button" title="关闭" @click="close">×</button>
      </div>

      <div class="stipn-tabs">
        <button
          v-for="t in tabs" :key="t" type="button"
          :data-on="t === tab ? '1' : '0'"
          @click="tab = t">{{ t }}</button>
      </div>

      <div class="stipn-body">
        <PanelSummary v-if="tab === '现状'" />
        <template v-else>
          <PanelRow v-for="item in items" :key="item.path || item.action" :item="item" @run="run" />
        </template>
      </div>

      <div class="stipn-foot">
        <button type="button" @click="reset">恢复默认</button>
        <button type="button" @click="close">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import {computed, ref} from 'vue';
import {VERSION, top} from '../core/shared.js';
import {PANEL_TABS, PANEL_ITEMS, resetValues} from './schema.js';
import {afterPanelChange} from './after.js';
import {addGdSource, seedLive, sourceCount} from '../core/sources.js';
import {diagnose} from '../core/hidden.js';
import PanelRow from './PanelRow.vue';
import PanelSummary from './PanelSummary.vue';

const props = defineProps({
  /** 由 panel/index.js 注入：检查更新（自己做提示，这里只管转圈） */
  updateFn: {type: Function, required: true},
});
const emit = defineEmits(['close']);

const version = VERSION;
const tabs = PANEL_TABS;
const tab = ref(PANEL_TABS[0]);
const busy = ref(false);
const items = computed(() => PANEL_ITEMS.filter(i => i.tab === tab.value));

const close = () => emit('close');

async function update() {
  if (busy.value) return;
  busy.value = true;
  try {
    await props.updateFn();
  } catch (error) {
    try { top.toastr?.error?.(error?.message || '更新失败', '小手机·补丁', {timeOut: 6000}); } catch { /* 忽略 */ }
  } finally { busy.value = false; }
}

function run(item) {
  if (item.action === 'gd') {
    const n = Math.max(0, addGdSource());
    const live = seedLive();
    const total = sourceCount();
    try {
      top.toastr?.info?.(live
        ? `音源已就位，共 ${total} 条（设置 → 音乐 里能看到）`
        : `已写入 ${n} 条（共 ${total} 条），马上刷新页面让扩展读进去…`, '小手机·补丁', {timeOut: 5000});
    } catch { /* 忽略 */ }
    if (!live) setTimeout(() => { try { top.location.reload(); } catch { /* 忽略 */ } }, 1600);
  } else if (item.action === 'diagnose') {
    diagnose();
  }
}

function reset() {
  resetValues();
  afterPanelChange('waves.enabled');
  try { top.toastr?.info?.('已恢复默认', '小手机·补丁'); } catch { /* 忽略 */ }
}
</script>
