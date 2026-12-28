<script setup>
import { X } from 'lucide-vue-next';
import { useDialogFocus } from '~/composables/useDialogFocus';

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '' },
  side: { type: String, default: 'right' },
  size: { type: String, default: 'md' },
});

const emit = defineEmits(['close']);
const panelRef = ref(null);
const titleId = `drawer-title-${useId()}`;

const SIZES = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl' };

useDialogFocus(computed(() => props.open), panelRef, () => emit('close'));
</script>

<template>
  <Teleport to="body">
    <Transition name="overlay-fade">
      <div v-if="open" class="fixed inset-0 z-modal flex" :class="side === 'left' ? 'justify-start' : 'justify-end'" role="dialog" aria-modal="true" :aria-label="title || '侧边面板'">
        <div class="absolute inset-0 bg-scrim/50 backdrop-blur-[2px]" aria-hidden="true" @click="emit('close')" />
        <Transition :name="side === 'left' ? 'drawer-from-left' : 'drawer-slide'" appear>
          <div
            ref="panelRef"
            tabindex="-1"
            class="relative z-10 flex h-full max-h-[100dvh] w-full flex-col border-line bg-surface shadow-xl outline-none"
            :class="[SIZES[size] || SIZES.md, side === 'left' ? 'border-r' : 'border-l']"
          >
            <div class="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
              <h2 :id="titleId" class="text-lg font-semibold text-fg">{{ title }}</h2>
              <button type="button" class="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg" aria-label="关闭面板" @click="emit('close')">
                <X class="h-4 w-4" />
              </button>
            </div>
            <div class="min-h-0 flex-1 overflow-y-auto scrollbar-thin p-5 sm:p-6">
              <slot />
            </div>
            <div v-if="$slots.footer" class="border-t border-line px-5 py-3.5 sm:px-6">
              <slot name="footer" />
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
