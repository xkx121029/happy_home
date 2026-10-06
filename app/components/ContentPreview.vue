<script setup>
/**
 * 内容预览浮层。预览内容先过白名单净化再渲染。
 */
import { X } from 'lucide-vue-next';
import { useSanitize } from '~/composables/useSanitize';

const props = defineProps({
  content: { type: String, default: '' },
  title: { type: String, default: '' },
  type: { type: String, default: 'article' },
});

defineEmits(['close']);

const { html: sanitizeHtml } = useSanitize();
const sanitizedContent = computed(() => sanitizeHtml(props.content));
</script>

<template>
  <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
    <div class="bg-surface rounded-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
      <div class="flex items-center justify-between p-4 border-b border-line">
        <h2 class="text-lg font-semibold text-fg">内容预览</h2>
        <button type="button" class="p-2 hover:bg-surface-2 rounded-lg transition-colors" @click="$emit('close')">
          <X class="w-5 h-5 text-muted" />
        </button>
      </div>

      <div class="flex-1 overflow-auto">
        <article v-if="type === 'article'" class="p-8">
          <h1 class="text-3xl font-bold text-fg mb-6">{{ title || '无标题' }}</h1>
          <!-- eslint-disable-next-line vue/no-v-html —— sanitizedContent 已过白名单净化 -->
          <div class="rich-text max-w-none" v-html="sanitizedContent" />
        </article>

        <div v-else-if="type === 'page'" class="p-8">
          <h1 class="text-3xl font-bold text-fg mb-6">{{ title || '无标题' }}</h1>
          <!-- eslint-disable-next-line vue/no-v-html —— sanitizedContent 已过白名单净化 -->
          <div class="rich-text max-w-none" v-html="sanitizedContent" />
        </div>
      </div>

      <div class="p-4 border-t border-line bg-bg">
        <p class="text-sm text-muted text-center">这是内容预览，实际发布后可能会有所不同</p>
      </div>
    </div>
  </div>
</template>
