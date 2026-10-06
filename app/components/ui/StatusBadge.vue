<script setup>
/**
 * 状态徽标。配色刻意降饱和：亮绿亮红那套在密集列表里非常刺眼。
 * 色调定义统一在 lib/tones.js。
 */
import { toneChip } from '~/lib/tones';

const props = defineProps({ tone: { type: String, default: 'neutral' } });
</script>

<template>
  <span
    class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap"
    :class="toneChip(props.tone)"
  >
    <slot />
  </span>
</template>
