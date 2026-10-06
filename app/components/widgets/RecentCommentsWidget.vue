<script setup>
/**
 * 侧栏「最新评论」。旧版靠父级传进来的 comments 数组，而那份数据来自
 * DataContext 的全量评论列表 —— 只有管理员登录时才会加载（且包含待审核与
 * 垃圾评论）。现在改为自己从公开端点取「已发布文章下的已审核评论」。
 */
import { MessageSquare } from 'lucide-vue-next';
import { commentsAPI } from '~/services/api';
import { formatDate } from '~/lib/format';

const props = defineProps({ config: { type: Object, default: () => ({}) } });

const count = computed(() => props.config.count || 5);

const comments = ref([]);
const loading = ref(true);

onMounted(async () => {
  try {
    const res = await commentsAPI.getRecent(count.value);
    comments.value = res.data || [];
  } catch {
    comments.value = [];
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <section class="rounded-lg bg-surface border border-line p-4">
    <h3 class="flex items-center gap-2 text-sm font-semibold text-fg mb-3">
      <MessageSquare class="w-4 h-4 text-muted" />
      最新评论
    </h3>

    <div v-if="loading" class="space-y-3">
      <div v-for="i in 3" :key="i" class="h-10 rounded bg-surface-2 animate-pulse" />
    </div>

    <p v-else-if="comments.length === 0" class="text-sm text-muted">暂无评论</p>

    <ul v-else class="space-y-3">
      <li v-for="comment in comments" :key="comment.id" class="flex items-start gap-2.5">
        <span class="w-7 h-7 shrink-0 rounded-full bg-accent-100 text-accent grid place-items-center text-xs font-medium">
          {{ (comment.author || '').charAt(0).toUpperCase() || '?' }}
        </span>
        <div class="flex-1 min-w-0">
          <p class="text-sm text-fg/85 leading-snug line-clamp-2">{{ comment.content }}</p>
          <p class="mt-1 text-xs text-muted">
            <span>{{ comment.author }}</span>
            <template v-if="comment.createdAt">
              <span class="mx-1">·</span>
              <span>{{ formatDate(comment.createdAt, { style: 'date' }) }}</span>
            </template>
          </p>
          <NuxtLink
            v-if="comment.postId"
            :to="`/posts/${comment.postId}`"
            class="mt-0.5 inline-block text-xs text-accent hover:opacity-80"
          >
            {{ comment.postTitle || '查看文章' }}
          </NuxtLink>
        </div>
      </li>
    </ul>
  </section>
</template>
