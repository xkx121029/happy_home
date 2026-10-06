<script setup>
/**
 * 沉浸阅读：收起页头与侧栏，正文一个字不少，只是把周围让出来。状态记本地。
 */
import { Eye } from 'lucide-vue-next';
import { STORAGE_KEYS, readRaw, writeRaw } from '~/lib/storage';

const active = ref(false);

onMounted(() => {
  active.value = readRaw(STORAGE_KEYS.focusMode) === '1';
});

const STYLE_ID = 'happyhome-focus-mode';
let style = null;

watch(active, (value) => {
  document.getElementById(STYLE_ID)?.remove();
  style = null;
  if (!value) return;

  // 收起页头与侧栏
  style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = 'header, aside { display: none !important; }';
  document.head.appendChild(style);
}, { immediate: true });

onBeforeUnmount(() => document.getElementById(STYLE_ID)?.remove());

watch(active, (value) => writeRaw(STORAGE_KEYS.focusMode, value ? '1' : '0'));
</script>

<template>
  <button
    type="button"
    :aria-pressed="active"
    class="hh-no-print fixed right-6 top-20 z-40 flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs shadow-md transition-colors duration-100"
    :class="active
      ? 'border-accent bg-accent-50 text-accent'
      : 'border-line bg-surface text-muted hover:text-fg'"
    @click="active = !active"
  >
    <Eye class="w-3.5 h-3.5" />
    {{ active ? '退出沉浸' : '沉浸阅读' }}
  </button>
</template>
