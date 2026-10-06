<script setup>
/**
 * 轻提示。从底部居中自下而上出现（translateY(10px) → 0 + 淡入），
 * 不用横向滑入 —— 那是被明确禁止的动效形式。
 */
import { X, AlertCircle, CheckCircle, Info, AlertTriangle } from 'lucide-vue-next';

const props = defineProps({
  isOpen: { type: Boolean, default: false },
  message: { type: String, default: '' },
  type: { type: String, default: 'success' },
  duration: { type: Number, default: 3000 },
});

const emit = defineEmits(['close']);

const TONES = {
  info: { icon: Info, icon_: 'text-info' },
  success: { icon: CheckCircle, icon_: 'text-success' },
  warning: { icon: AlertTriangle, icon_: 'text-warning' },
  error: { icon: AlertCircle, icon_: 'text-danger' },
  confirm: { icon: AlertCircle, icon_: 'text-accent' },
};

const tone = computed(() => TONES[props.type] || TONES.info);

watch(
  () => [props.isOpen, props.duration],
  ([open, duration], _prev, onCleanup) => {
    if (!open || duration <= 0) return;
    const timer = setTimeout(() => emit('close'), duration);
    onCleanup(() => clearTimeout(timer));
  }
);
</script>

<template>
  <div v-if="isOpen" class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
    <div
      class="flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-surface border border-line shadow-lg min-w-[240px] pointer-events-auto"
      style="animation: happyhome-toast-in 180ms var(--ease-entry)"
      role="status"
    >
      <component :is="tone.icon" class="w-4 h-4 shrink-0" :class="tone.icon_" />
      <span class="text-sm text-fg flex-1">{{ message }}</span>
      <button
        type="button"
        class="text-muted hover:text-fg transition-colors duration-100"
        aria-label="关闭提示"
        @click="emit('close')"
      >
        <X class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</template>
