<script setup>
/**
 * 阅读进度条。滚动事件里直接写响应式状态会每个事件都重渲染一次，
 * 用 rAF 合到每帧最多一次。
 */
import { usePluginConfig } from '~/composables/usePlugins';

const props = defineProps({ pluginId: String });

const config = usePluginConfig(props.pluginId);
const height = computed(() => Math.min(Math.max(Number(config.thickness) || 3, 2), 6));

const ratio = ref(0);

let frame = 0;
const update = () => {
  frame = 0;
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  ratio.value = scrollable > 0 ? Math.min(Math.max(window.scrollY / scrollable, 0), 1) : 0;
};
const onScroll = () => {
  if (!frame) frame = window.requestAnimationFrame(update);
};

onMounted(() => {
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('resize', onScroll);
  if (frame) window.cancelAnimationFrame(frame);
});

const positionClass = computed(() =>
  config.position === 'bottom' ? 'bottom-0' : 'top-16'
);
</script>

<template>
  <!-- 页头是 sticky top-0 z-50，进度条压在它下面（top-16）才看得见。
       用 width 而不是 transform: scaleX —— 全站不接受缩放类动效，
       进度条属于状态指示，横向拉伸同样会让人觉得是「动画」 -->
  <div
    v-if="ratio > 0"
    aria-hidden="true"
    class="hh-no-print fixed left-0 right-0 z-40 bg-accent"
    :class="positionClass"
    :style="{ height: `${height}px`, width: `${ratio * 100}%` }"
  />
</template>
