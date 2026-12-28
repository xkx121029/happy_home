<script setup>
import { FileQuestion, ArrowRight } from 'lucide-vue-next';
import Button from '~/components/ui/Button.vue';

defineProps({
  // Vue 对函数类型的 default 会按工厂函数调用，必须再包一层返回组件本身
  icon: { type: [Object, Function], default: () => FileQuestion },
  title: { type: String, default: '暂无数据' },
  message: { type: String, default: '这里还没有任何内容' },
  actionLabel: { type: String, default: '' },
  actionIcon: { type: [Object, Function], default: () => ArrowRight },
  fullPage: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
});

defineEmits(['action']);
</script>

<template>
  <div :class="fullPage ? 'flex min-h-[70vh] items-center justify-center' : compact ? 'py-8' : 'py-12 sm:py-16'">
    <div class="mx-auto max-w-sm px-4 text-center">
      <div class="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-line bg-surface-2 text-muted">
        <component :is="icon" class="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 class="text-base font-semibold text-fg">{{ title }}</h3>
      <p class="mt-1.5 text-sm leading-relaxed text-muted">{{ message }}</p>
      <div v-if="actionLabel || $slots.action" class="mt-5 flex flex-wrap items-center justify-center gap-2">
        <slot name="action">
          <Button v-if="actionLabel" :icon-right="actionIcon" @click="$emit('action')">{{ actionLabel }}</Button>
        </slot>
      </div>
    </div>
  </div>
</template>
