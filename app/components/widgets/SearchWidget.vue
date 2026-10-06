<script setup>
/**
 * 侧栏「搜索」小工具：提交后跳到文章列表并带上 search 参数。
 */
import { Search } from 'lucide-vue-next';

const query = ref('');
const router = useRouter();

const handleSubmit = () => {
  if (query.value.trim()) {
    router.push(`/posts?search=${encodeURIComponent(query.value.trim())}`);
    query.value = '';
  }
};
</script>

<template>
  <div class="bg-surface rounded-xl shadow-sm border border-line p-4">
    <h3 class="font-bold text-fg mb-4 flex items-center gap-2">
      <Search class="w-4 h-4" />
      搜索
    </h3>
    <form class="flex gap-2" @submit.prevent="handleSubmit">
      <input
        v-model="query"
        type="text"
        placeholder="搜索文章..."
        class="flex-1 px-3 py-2 text-sm border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
      />
      <button
        type="submit"
        class="px-3 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700 transition-colors"
      >
        <Search class="w-4 h-4" />
      </button>
    </form>
  </div>
</template>
