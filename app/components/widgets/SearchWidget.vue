<script setup>
import { Search } from 'lucide-vue-next';
import Button from '~/components/ui/Button.vue';

const query = ref('');
const router = useRouter();

const handleSubmit = () => {
  const value = query.value.trim();
  router.push({ path: '/posts', query: value ? { search: value } : {} });
};
</script>

<template>
  <section class="surface-card p-4 sm:p-5">
    <h3 class="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
      <Search class="h-4 w-4 text-accent" aria-hidden="true" />文章搜索
    </h3>
    <form class="flex gap-2" role="search" @submit.prevent="handleSubmit">
      <label for="widget-search" class="sr-only">搜索关键词</label>
      <input
        id="widget-search"
        v-model="query"
        type="search"
        placeholder="输入关键词…"
        class="h-9 min-w-0 flex-1 rounded-lg border border-line bg-bg/40 px-3 text-xs text-fg focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
      />
      <Button type="submit" size="sm" aria-label="提交搜索"><Search class="h-3.5 w-3.5" /></Button>
    </form>
  </section>
</template>
