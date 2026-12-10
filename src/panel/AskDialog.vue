<!-- 和面板同风格的确认框：隐藏楼配音第一次的说明、以后其它“要说清楚”的确认都用它 -->
<template>
  <div class="stipn-mask" @click.self="done(false)">
    <div class="stipn-card" style="max-width:360px">
      <div class="stipn-head">
        <span>{{ title }}</span>
        <button type="button" data-x aria-label="关闭" @click="done(false)">×</button>
      </div>
      <div class="stipn-body">
        <p class="stipn-dialog-text" data-text>{{ text }}</p>
      </div>
      <div class="stipn-foot">
        <button type="button" data-cancel @click="done(false)">{{ cancel }}</button>
        <button type="button" data-ok @click="done(true)">{{ ok }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  title: {type: String, default: ''},
  text: {type: String, default: ''},
  ok: {type: String, default: '确定'},
  cancel: {type: String, default: '取消'},
});
const emit = defineEmits(['done']);
const done = value => emit('done', value);
</script>
