<script setup>
/**
 * 正文字号调节：只放大正文（整个界面一起放大页头会占掉半屏），档位记在本地。
 * 写成一份动态样式表而不是内联样式：内联样式的优先级会压过将来任何一处
 * 针对 .rich-text 的规则。
 */
import { usePluginConfig } from '~/composables/usePlugins';
import { STORAGE_KEYS, readRaw, writeRaw } from '~/lib/storage';

const props = defineProps({ pluginId: String });

const config = usePluginConfig(props.pluginId);

const minScale = computed(() => Number(config.min) || 85);
const maxScale = computed(() => Number(config.max) || 150);
const stepSize = computed(() => Number(config.step) || 10);

/** 把档位夹到 [min, max] 并对齐到 step，避免出现 87% 这种用户没选过的值。 */
function clampScale(value) {
  const safe = Number.isFinite(value) ? value : 100;
  const stepped = Math.round(safe / stepSize.value) * stepSize.value;
  return Math.min(Math.max(stepped, minScale.value), maxScale.value);
}

const scale = ref(100);

onMounted(() => {
  // 没存过时用 100，不能拿 Number(null) 的结果 —— 那是 0，
  // 会被夹取推到最小值，新访客一进来正文就是最小字号
  const stored = readRaw(STORAGE_KEYS.readerFontScale, null);
  scale.value = clampScale(stored === null ? 100 : Number(stored));
});

const STYLE_ID = 'happyhome-reader-font-size';
let element = null;

watch(scale, (value) => {
  if (!element) {
    element = document.getElementById(STYLE_ID);
    if (!element) {
      element = document.createElement('style');
      element.id = STYLE_ID;
      document.head.appendChild(element);
    }
  }
  element.textContent = `.rich-text { font-size: ${value}%; }`;
}, { immediate: true });

onBeforeUnmount(() => {
  // 卸载时清空规则：插件被停用后这份样式不该继续留在 head 里，
  // 否则读者会看到「插件已经关了、字号还是被改过」的怪状态
  if (element) element.textContent = '';
});

watch(scale, (value) => writeRaw(STORAGE_KEYS.readerFontScale, String(value)));

const apply = (next) => {
  scale.value = clampScale(next);
};
</script>

<template>
  <div class="hh-no-print fixed bottom-6 left-6 z-40 hidden items-center gap-1 rounded-lg border border-line bg-surface px-1.5 py-1 shadow-md sm:flex">
    <button
      type="button"
      :disabled="scale <= minScale"
      aria-label="缩小正文字号"
      class="rounded px-2 py-1 text-sm text-muted transition-colors duration-100 hover:text-fg disabled:opacity-40"
      @click="apply(scale - stepSize)"
    >
      A−
    </button>
    <button
      type="button"
      title="恢复默认字号"
      class="w-12 rounded px-1 py-1 text-xs tabular-nums text-muted transition-colors duration-100 hover:text-fg"
      @click="apply(100)"
    >
      {{ scale }}%
    </button>
    <button
      type="button"
      :disabled="scale >= maxScale"
      aria-label="放大正文字号"
      class="rounded px-2 py-1 text-sm text-muted transition-colors duration-100 hover:text-fg disabled:opacity-40"
      @click="apply(scale + stepSize)"
    >
      A+
    </button>
  </div>
</template>
