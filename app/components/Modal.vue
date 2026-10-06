<script setup>
/**
 * 应用内确认 / 提示弹窗。
 *
 * 动效遵循两条硬规则：
 *   1. 只允许自下而上的入场：遮罩淡入 + 面板 translateY(8px) → 0。
 *   2. 用 CSS transition 而不是 keyframes，快速连点关闭时动画能被中断。
 * 时长 180ms。
 */
import { X, AlertCircle, CheckCircle, Info, AlertTriangle } from 'lucide-vue-next';

const props = defineProps({
  isOpen: { type: Boolean, default: false },
  title: { type: String, default: '' },
  message: { type: String, default: '' },
  type: { type: String, default: 'info' },
  confirmText: { type: String, default: '确定' },
  cancelText: { type: String, default: '取消' },
  showCancel: { type: Boolean, default: true },
  onConfirm: { type: Function, default: null },
});

const emit = defineEmits(['close']);

const TONES = {
  info: { icon: Info, wrap: 'bg-info/12', icon_: 'text-info' },
  success: { icon: CheckCircle, wrap: 'bg-success/12', icon_: 'text-success' },
  warning: { icon: AlertTriangle, wrap: 'bg-warning/14', icon_: 'text-warning' },
  error: { icon: AlertCircle, wrap: 'bg-danger/12', icon_: 'text-danger' },
  confirm: { icon: AlertCircle, wrap: 'bg-accent/12', icon_: 'text-accent' },
};

const tone = computed(() => TONES[props.type] || TONES.info);

// 打开时锁定背景滚动，关闭后恢复
watch(
  () => props.isOpen,
  (open) => {
    if (!import.meta.client) return;
    if (open) {
      document.body.dataset.prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    } else if (document.body.dataset.prevOverflow !== undefined) {
      document.body.style.overflow = document.body.dataset.prevOverflow;
      delete document.body.dataset.prevOverflow;
    }
  }
);

// Esc 关闭：弹窗必须能被键盘关掉
function handleKey(event) {
  if (event.key === 'Escape') emit('close');
}

onMounted(() => document.addEventListener('keydown', handleKey));
onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKey);
  if (import.meta.client && document.body.dataset.prevOverflow !== undefined) {
    document.body.style.overflow = document.body.dataset.prevOverflow;
    delete document.body.dataset.prevOverflow;
  }
});
</script>

<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 z-50 flex items-center justify-center p-4"
    role="dialog"
    aria-modal="true"
    :aria-label="title || '提示'"
  >
    <div class="absolute inset-0 bg-black/45" style="transition: opacity 180ms var(--ease-entry)" @click="emit('close')" />
    <!-- 面板保持 transform-origin: center —— 弹窗不锚定在任何触发元素上 -->
    <div
      class="relative bg-surface rounded-lg shadow-lg w-full max-w-md p-6 border border-line"
      style="animation: happyhome-dialog-in 180ms var(--ease-entry)"
    >
      <button
        type="button"
        class="absolute top-4 right-4 p-1 rounded-lg text-muted hover:text-fg hover:bg-surface-2 transition-colors duration-100"
        aria-label="关闭"
        @click="emit('close')"
      >
        <X class="w-4 h-4" />
      </button>

      <div class="w-11 h-11 rounded-full grid place-items-center mx-auto mb-4" :class="tone.wrap">
        <component :is="tone.icon" class="w-5 h-5" :class="tone.icon_" />
      </div>

      <h3 v-if="title" class="text-base font-semibold text-fg text-center mb-2">{{ title }}</h3>

      <p class="text-sm text-muted text-center mb-6 leading-relaxed">{{ message }}</p>

      <div class="flex gap-2">
        <button
          v-if="showCancel"
          type="button"
          class="flex-1 h-9 rounded-lg border border-line text-sm font-medium text-fg hover:bg-surface-2 transition-colors duration-100 active:scale-[0.97]"
          @click="emit('close')"
        >
          {{ cancelText }}
        </button>
        <button
          type="button"
          class="flex-1 h-9 rounded-lg text-sm font-medium transition-colors duration-100 active:scale-[0.97]"
          :class="type === 'error'
            ? 'bg-danger text-danger-fg hover:opacity-90'
            : 'bg-accent text-accent-fg hover:bg-accent-700'"
          @click="props.onConfirm?.(); emit('close')"
        >
          {{ confirmText }}
        </button>
      </div>
    </div>
  </div>
</template>
