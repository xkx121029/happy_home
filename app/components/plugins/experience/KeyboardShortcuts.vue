<script setup>
/**
 * 键盘快捷键：J/K 翻页、T 回顶、? 看说明。在输入框里打字不触发 ——
 * 否则评论里写个 j 就跳走了；组合键也不接管，那是浏览器和系统的地盘。
 */
import { Keyboard, X } from 'lucide-vue-next';
import { usePublishedPostsIndex } from '~/composables/usePublishedPostsIndex';

const props = defineProps({ post: { type: Object, default: null } });

const { posts } = usePublishedPostsIndex();
const router = useRouter();
const showHelp = ref(false);

const neighbours = computed(() => {
  const post = props.post;
  if (!post) return { previous: null, next: null };
  const ordered = posts.value
    .filter((item) => item.status !== 'draft')
    .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
  const index = ordered.findIndex((item) => item.id === post.id);
  if (index < 0) return { previous: null, next: null };
  return {
    previous: index > 0 ? ordered[index - 1] : null,
    next: index < ordered.length - 1 ? ordered[index + 1] : null,
  };
});

const onKeyDown = (event) => {
  const target = event.target;

  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (
    target instanceof HTMLElement
    && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  ) {
    return;
  }

  const key = event.key.toLowerCase();
  if (key === '?') {
    showHelp.value = !showHelp.value;
    return;
  }
  if (key === 'escape') {
    showHelp.value = false;
    return;
  }
  if (key === 't') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (key === 'j' && neighbours.value.next) router.push(`/posts/${neighbours.value.next.id}`);
  if (key === 'k' && neighbours.value.previous) router.push(`/posts/${neighbours.value.previous.id}`);
};

onMounted(() => window.addEventListener('keydown', onKeyDown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown));

const rows = computed(() => [
  { keys: 'J', label: '下一篇', disabled: !neighbours.value.next },
  { keys: 'K', label: '上一篇', disabled: !neighbours.value.previous },
  { keys: 'T', label: '回到顶部' },
  { keys: '?', label: '显示 / 收起这张表' },
  { keys: 'Esc', label: '关闭这张表' },
]);
</script>

<template>
  <div v-if="showHelp" class="hh-no-print fixed bottom-6 left-1/2 z-50 w-64 -translate-x-1/2 rounded-lg border border-line bg-surface p-4 shadow-lg">
    <div class="mb-3 flex items-center justify-between">
      <p class="flex items-center gap-2 text-sm font-medium text-fg">
        <Keyboard class="w-4 h-4 text-muted" />
        键盘快捷键
      </p>
      <button
        type="button"
        aria-label="关闭"
        class="rounded p-1 text-muted transition-colors duration-100 hover:text-fg"
        @click="showHelp = false"
      >
        <X class="w-4 h-4" />
      </button>
    </div>
    <ul class="space-y-1.5">
      <li
        v-for="row in rows"
        :key="row.keys"
        class="flex items-center gap-3 text-sm"
        :class="row.disabled ? 'text-muted opacity-50' : 'text-fg'"
      >
        <kbd class="min-w-8 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-center font-mono text-xs">
          {{ row.keys }}
        </kbd>
        <span>{{ row.label }}</span>
      </li>
    </ul>
  </div>
</template>
