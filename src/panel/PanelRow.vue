<!-- 面板里的一行：开关 / 滑杆 / 颜色 / 按钮（总开关关掉、或插件那边没开时变灰） -->
<template>
  <label v-if="item.type !== 'button'" :class="cls" :title="hint">
    <span class="stipn-name">{{ item.label }}</span>

    <template v-if="item.type === 'switch'">
      <input type="checkbox" :checked="value === true" :disabled="off" @change="set($event.target.checked)">
    </template>

    <template v-else-if="item.type === 'range'">
      <input
        type="range" :min="item.min" :max="item.max" :step="item.step"
        :value="value" :disabled="off" @input="set(Number($event.target.value))">
      <span class="stipn-val">{{ value }}{{ item.unit || '' }}</span>
    </template>

    <template v-else-if="item.type === 'color'">
      <span class="stipn-val">{{ value || '跟主题' }}</span>
      <input
        type="color" :value="value || '#7aa2f7'" :disabled="off"
        @input="set($event.target.value)" @change="set($event.target.value)">
      <button type="button" class="stipn-mini" title="跟主题" :disabled="off" @click.prevent.stop="set('')">↺</button>
    </template>
  </label>

  <div v-else :class="cls" :title="hint" @click="run">
    <span class="stipn-name">{{ item.label }}</span>
    <span class="stipn-val">›</span>
  </div>
</template>

<script setup>
import {computed} from 'vue';
import {state, setOption, getPath, PLUGIN_NEED, NEED_HINT} from './schema.js';
import {afterPanelChange} from './after.js';

const props = defineProps({
  item: {type: Object, required: true},
});
const emit = defineEmits(['run']);

const value = computed(() => (props.item.path ? getPath(state, props.item.path) : undefined));
const offPlugin = computed(() => !!props.item.need && !(PLUGIN_NEED[props.item.need]?.() ?? true));
const off = computed(() => {
  const {item} = props;
  if (item.parent && getPath(state, item.parent) === false) return true;   // 总开关关着
  return offPlugin.value;                                         // 插件那边没开
});
const hint = computed(() => (offPlugin.value ? (NEED_HINT[props.item.need] || '') : '') || props.item.hint || '');
const cls = computed(() => 'stipn-row' + (off.value ? ' stipn-off' : ''));

/** 写值：先过 opts（灰掉的项点了也不认） */
function set(next) {
  if (off.value) return;
  setOption(props.item.path, next);
  afterPanelChange(props.item.path);
}

function run() {
  if (off.value) return;
  emit('run', props.item);
}
</script>
