<script setup>
import { Eye } from 'lucide-vue-next';
import Dialog from '~/components/ui/Dialog.vue';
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
  <Dialog open size="lg" title="内容预览" @close="$emit('close')">
    <template #header>
      <div class="flex items-center gap-2.5">
        <span class="grid h-8 w-8 place-items-center rounded-lg bg-accent/10 text-accent"><Eye class="h-4 w-4" /></span>
        <div>
          <h2 class="text-base font-semibold text-fg">内容预览</h2>
          <p class="text-xs text-muted">{{ type === 'page' ? '独立页面' : '文章详情' }} · 仅预览当前编辑内容</p>
        </div>
      </div>
    </template>

    <article class="mx-auto max-w-3xl">
      <h1 class="text-balance text-2xl font-semibold leading-tight tracking-tight text-fg sm:text-3xl">{{ title || '无标题' }}</h1>
      <!-- eslint-disable-next-line vue/no-v-html —— sanitizedContent 已过白名单净化 -->
      <div class="rich-text mt-7" v-html="sanitizedContent" />
    </article>

    <template #footer>
      <p class="text-center text-xs text-muted">预览已按全站排版与净化规则渲染，发布后的实际效果以线上页面为准</p>
    </template>
  </Dialog>
</template>
