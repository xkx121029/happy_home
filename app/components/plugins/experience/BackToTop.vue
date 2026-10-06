<script setup>
/**
 * 返回顶部：滚过阈值后在右下角出现。
 */
import { ArrowUp } from 'lucide-vue-next';
import { usePluginConfig } from '~/composables/usePlugins';

const props = defineProps({ pluginId: String });

const config = usePluginConfig(props.pluginId);
const limit = computed(() => Math.max(Number(config.threshold) || 400, 100));

const visible = ref(false);

let frame = 0;
const update = () => {
  frame = 0;
  visible.value = window.scrollY > limit.value;
};
const onScroll = () => {
  if (!frame) frame = window.requestAnimationFrame(update);
};

onMounted(() => {
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
  if (frame) window.cancelAnimationFrame(frame);
});

const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });
</script>

<template>
  <button
    v-if="visible"
    type="button"
    class="hh-no-print fixed bottom-6 right-6 z-40 flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-muted shadow-md transition-colors duration-100 hover:text-fg"
    @click="scrollToTop"
  >
    <ArrowUp class="w-4 h-4" />
    {{ config.label || '返回顶部' }}
  </button>
</template>
