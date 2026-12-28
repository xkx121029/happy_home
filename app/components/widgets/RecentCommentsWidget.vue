<script setup>
import { MessageSquare } from 'lucide-vue-next';
import { commentsAPI } from '~/services/api';
import { formatRelativeTime } from '~/lib/format';

const props = defineProps({ config: { type: Object, default: () => ({}) } });
const count = computed(() => Math.min(20, Math.max(1, Number(props.config.count) || 5)));

// SSR 直接输出最新评论，避免挂载后再拉取导致的布局跳动
const { data } = useAsyncData(
  `recent-comments-widget-${count.value}`,
  () => commentsAPI.getRecent(count.value),
  { default: () => ({ data: [] }) }
);
const comments = computed(() => data.value?.data || []);
</script>

<template>
  <section class="surface-card p-4 sm:p-5">
    <h3 class="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
      <MessageSquare class="h-4 w-4 text-accent" aria-hidden="true" />最新评论
    </h3>
    <p v-if="comments.length === 0" class="text-xs text-muted">暂无评论</p>
    <ul v-else class="space-y-3.5">
      <li v-for="comment in comments" :key="comment.id" class="flex items-start gap-2.5">
        <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-100 text-xs font-semibold text-accent">
          {{ (comment.author || '').charAt(0).toUpperCase() || '?' }}
        </span>
        <div class="min-w-0 flex-1">
          <p class="line-clamp-2 text-xs leading-relaxed text-fg/90">{{ comment.content }}</p>
          <p class="mt-1 text-[11px] text-muted">
            {{ comment.author }}<span class="mx-1">·</span>{{ formatRelativeTime(comment.createdAt) }}
          </p>
          <NuxtLink v-if="comment.postId" :to="`/posts/${comment.postId}`" class="mt-0.5 line-clamp-1 inline-block text-[11px] font-medium text-accent hover:underline">
            {{ comment.postTitle || '查看文章' }}
          </NuxtLink>
        </div>
      </li>
    </ul>
  </section>
</template>
