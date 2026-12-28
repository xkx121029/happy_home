<script setup>
import { X } from 'lucide-vue-next';
import { useDialogFocus } from '~/composables/useDialogFocus';

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  size: { type: String, default: 'md' },
  persistent: { type: Boolean, default: false },
  showClose: { type: Boolean, default: true },
});

const emit = defineEmits(['close']);
const uid = useId();
const titleId = `dialog-title-${uid}`;
const descId = `dialog-desc-${uid}`;
const panelRef = ref(null);

const SIZES = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
  full: 'max-w-7xl',
};

useDialogFocus(computed(() => props.open), panelRef, () => {
  if (!props.persistent) emit('close');
});

const requestClose = () => emit('close');
</script>

<template>
  <Teleport to="body">
    <Transition name="overlay-fade" appear>
      <div
        v-if="open"
        class="fixed inset-0 z-modal flex items-center justify-center p-4 sm:p-6"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title ? titleId : undefined"
        :aria-label="title ? undefined : '对话框'"
        :aria-describedby="description ? descId : undefined"
      >
        <div class="absolute inset-0 bg-scrim/55 backdrop-blur-[2px]" aria-hidden="true" @click="!persistent && requestClose()" />
        <Transition name="dialog-pop" appear>
          <div
            ref="panelRef"
            tabindex="-1"
            class="relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl outline-none"
            :class="SIZES[size] || SIZES.md"
          >
            <div v-if="title || description || showClose || $slots.header" class="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
              <slot name="header">
                <div class="min-w-0">
                  <h2 v-if="title" :id="titleId" class="text-base sm:text-lg font-semibold text-fg">{{ title }}</h2>
                  <p v-if="description" :id="descId" class="mt-1 text-sm text-muted">{{ description }}</p>
                </div>
              </slot>
              <button
                v-if="showClose"
                type="button"
                class="-mr-1.5 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                aria-label="关闭对话框"
                @click="requestClose"
              >
                <X class="h-4 w-4" />
              </button>
            </div>

            <div class="min-h-0 flex-1 overflow-y-auto scrollbar-thin p-5 sm:p-6">
              <slot />
            </div>

            <div v-if="$slots.footer" class="border-t border-line bg-surface px-5 py-3.5 sm:px-6">
              <slot name="footer" />
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
