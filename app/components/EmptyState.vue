<script setup>
/**
 * 空状态组件。图标默认 FileQuestion，可传自定义图标组件。
 */
import { FileQuestion, ChevronRight } from 'lucide-vue-next';

const props = defineProps({
  icon: { type: [Object, Function], default: FileQuestion },
  title: { type: String, default: '暂无数据' },
  message: { type: String, default: '这里还没有任何内容' },
  actionLabel: { type: String, default: '' },
  actionIcon: { type: [Object, Function], default: ChevronRight },
  fullPage: { type: Boolean, default: false },
});

const containerClass = computed(() => (props.fullPage ? 'min-h-screen flex items-center justify-center' : 'py-12'));
</script>

<template>
  <div :class="containerClass">
    <div class="text-center max-w-md mx-auto px-4">
      <div class="w-24 h-24 mx-auto mb-6 bg-surface-2 rounded-full flex items-center justify-center">
        <component :is="icon" class="w-12 h-12 text-muted" />
      </div>

      <h3 class="text-lg font-semibold text-fg mb-2">{{ title }}</h3>
      <p class="text-muted mb-6">{{ message }}</p>

      <button
        v-if="$attrs.onAction && actionLabel"
        type="button"
        class="inline-flex items-center gap-2 px-6 py-3 bg-accent hover:bg-accent-700 text-accent-fg rounded-xl font-medium transition-colors"
        @click="$emit('action')"
      >
        <component :is="actionIcon" v-if="actionIcon" class="w-4 h-4" />
        {{ actionLabel || '创建' }}
      </button>
    </div>
  </div>
</template>
