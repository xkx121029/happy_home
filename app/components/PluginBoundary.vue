<script setup>
/**
 * 单个插件的错误边界。
 *
 * 插件是「后来插进别人页面里的代码」，它出错时不该让整页白屏 ——
 * 那是把插件的 bug 升级成站点不可用。出错的插件渲染为空，
 * 控制台留下一条带插件 id 的错误，其余页面照常。
 *
 * onErrorCaptured 只能捕到子组件渲染期的异常；事件回调与定时器里的异步异常
 * 由全局 errorHandler 兜（见 app/plugins/errorHandler.client.js，批次 3 接入）。
 */
import { onErrorCaptured, ref } from 'vue';

const props = defineProps({ pluginId: { type: String, required: true } });

const failed = ref(false);

onErrorCaptured((error, _instance, info) => {
  console.error(`插件「${props.pluginId}」渲染失败，已跳过它（页面其余部分不受影响）:`, error, info);
  failed.value = true;
  return false;
});
</script>

<template>
  <slot v-if="!failed" />
</template>
