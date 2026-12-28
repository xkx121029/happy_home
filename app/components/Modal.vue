<script setup>
import { X, AlertCircle, CheckCircle, Info, AlertTriangle } from 'lucide-vue-next';
import Dialog from '~/components/ui/Dialog.vue';
import Button from '~/components/ui/Button.vue';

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

const emit = defineEmits(['close', 'confirm']);

const TONES = {
  info: { icon: Info, wrap: 'bg-info/12', iconClass: 'text-info' },
  success: { icon: CheckCircle, wrap: 'bg-success/12', iconClass: 'text-success' },
  warning: { icon: AlertTriangle, wrap: 'bg-warning/14', iconClass: 'text-warning' },
  error: { icon: AlertCircle, wrap: 'bg-danger/12', iconClass: 'text-danger' },
  confirm: { icon: AlertTriangle, wrap: 'bg-accent/12', iconClass: 'text-accent' },
};

const tone = computed(() => TONES[props.type] || TONES.info);
const busy = ref(false);

async function handleConfirm() {
  if (busy.value) return;
  if (!props.onConfirm) {
    emit('confirm');
    emit('close');
    return;
  }
  busy.value = true;
  try {
    const result = await props.onConfirm();
    if (result !== false) emit('close');
  } catch (error) {
    console.error('弹窗确认操作失败:', error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog :open="isOpen" size="sm" :show-close="false" @close="!busy && emit('close')">
    <div class="flex items-start gap-4">
      <div class="grid h-10 w-10 shrink-0 place-items-center rounded-xl" :class="tone.wrap">
        <component :is="tone.icon" class="h-5 w-5" :class="tone.iconClass" />
      </div>
      <div class="min-w-0 flex-1 pt-0.5">
        <h3 v-if="title" class="text-base font-semibold text-fg">{{ title }}</h3>
        <p v-if="message" class="mt-1.5 text-sm leading-relaxed text-muted">{{ message }}</p>
        <slot />
      </div>
      <button
        type="button"
        class="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
        aria-label="关闭"
        @click="emit('close')"
      >
        <X class="h-4 w-4" />
      </button>
    </div>

    <template #footer>
      <div class="flex flex-row-reverse justify-start gap-2.5">
        <Button
          :variant="type === 'error' ? 'danger' : 'primary'"
          :loading="busy"
          :autofocus="!showCancel"
          @click="handleConfirm"
        >
          {{ confirmText }}
        </Button>
        <Button v-if="showCancel" variant="outline" :disabled="busy" autofocus @click="emit('close')">
          {{ cancelText }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>
