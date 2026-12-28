<script setup>
import { X, AlertCircle, CheckCircle, Info, AlertTriangle } from 'lucide-vue-next';

const props = defineProps({
  isOpen: { type: Boolean, default: true },
  message: { type: String, default: '' },
  type: { type: String, default: 'success' },
  duration: { type: Number, default: 3500 },
});

const emit = defineEmits(['close']);

const TONES = {
  info: { icon: Info, iconClass: 'text-info' },
  success: { icon: CheckCircle, iconClass: 'text-success' },
  warning: { icon: AlertTriangle, iconClass: 'text-warning' },
  error: { icon: AlertCircle, iconClass: 'text-danger' },
  confirm: { icon: AlertCircle, iconClass: 'text-accent' },
};

const tone = computed(() => TONES[props.type] || TONES.info);

// 悬停 / 键盘聚焦时暂停自动消失，保证慢读或运动障碍用户能读完并关闭
let timer = null;
let remaining = props.duration;
let startedAt = 0;

function clear() {
  if (timer) clearTimeout(timer);
  timer = null;
}

function start() {
  clear();
  if (!props.isOpen || props.duration <= 0 || remaining <= 0) return;
  startedAt = Date.now();
  timer = setTimeout(() => emit('close'), remaining);
}

function pause() {
  if (!timer) return;
  remaining = Math.max(0, remaining - (Date.now() - startedAt));
  clear();
}

watch(
  () => [props.isOpen, props.duration, props.message],
  ([open, duration]) => {
    remaining = duration;
    if (open) start();
    else clear();
  },
  { immediate: true }
);

onBeforeUnmount(clear);
</script>

<template>
  <div
    v-if="isOpen"
    class="pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left shadow-lg"
    :role="type === 'error' ? 'alert' : 'status'"
    @mouseenter="pause"
    @mouseleave="start"
    @focusin="pause"
    @focusout="start"
  >
    <component :is="tone.icon" class="mt-0.5 h-4 w-4 shrink-0" :class="tone.iconClass" />
    <p class="min-w-0 flex-1 break-words text-sm leading-relaxed text-fg">{{ message }}</p>
    <button
      type="button"
      class="-mr-1 -mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
      aria-label="关闭提示"
      @click="emit('close')"
    >
      <X class="h-3.5 w-3.5" />
    </button>
  </div>
</template>
