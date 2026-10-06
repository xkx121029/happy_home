<script setup>
/**
 * 行高与段距。行高走白名单而不是直接用配置值 —— 它会被拼进 CSS 文本里。
 */
import { usePluginConfig } from '~/composables/usePlugins';

const props = defineProps({ pluginId: String });

const config = usePluginConfig(props.pluginId);

const LINE_HEIGHTS = ['1.6', '1.75', '2', '2.2'];

const height = computed(() =>
  LINE_HEIGHTS.includes(String(config.lineHeight)) ? String(config.lineHeight) : '1.75'
);
const gap = computed(() => Math.min(Math.max(Number(config.paragraphGap) || 1.1, 0.5), 3));

const STYLE_ID = 'happyhome-reading-density';
let element = null;

watch(
  [height, gap],
  ([h, g]) => {
    if (!element) {
      element = document.getElementById(STYLE_ID);
      if (!element) {
        element = document.createElement('style');
        element.id = STYLE_ID;
        document.head.appendChild(element);
      }
    }
    element.textContent = [
      `.rich-text { line-height: ${h}; }`,
      `.rich-text > * + * { margin-top: ${g}em; }`,
    ].join('\n');
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  // 插件停用后这份规则不该继续生效
  if (element) element.textContent = '';
});
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
