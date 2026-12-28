<script setup>
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';

const props = defineProps({
  page: { type: Number, required: true },
  pageSize: { type: Number, required: true },
  total: { type: Number, required: true },
});

const emit = defineEmits(['change']);

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / Math.max(props.pageSize, 1))));
const from = computed(() => (props.total === 0 ? 0 : (props.page - 1) * props.pageSize + 1));
const to = computed(() => Math.min(props.page * props.pageSize, props.total));

const pages = computed(() => {
  const count = totalPages.value;
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const current = props.page;
  const start = Math.max(2, current - 1);
  const end = Math.min(count - 1, current + 1);
  const list = [1];
  if (start > 2) list.push('start-ellipsis');
  for (let i = start; i <= end; i += 1) list.push(i);
  if (end < count - 1) list.push('end-ellipsis');
  list.push(count);
  return list;
});
</script>

<template>
  <nav v-if="total > 0" aria-label="分页导航" class="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
    <p class="text-xs text-muted tabular-nums">第 {{ from }}–{{ to }} 条，共 {{ total }} 条</p>

    <div class="flex items-center gap-1">
      <button
        type="button"
        :disabled="page <= 1"
        class="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-40"
        aria-label="上一页"
        @click="emit('change', page - 1)"
      >
        <ChevronLeft class="h-4 w-4" />
        <span class="hidden sm:inline">上一页</span>
      </button>

      <template v-for="item in pages" :key="item">
        <span v-if="typeof item === 'string'" class="px-1 text-xs text-muted" aria-hidden="true">…</span>
        <button
          v-else
          type="button"
          :aria-current="item === page ? 'page' : undefined"
          :aria-label="`第 ${item} 页`"
          class="h-9 min-w-9 rounded-lg px-2 text-xs font-medium tabular-nums transition-colors"
          :class="item === page ? 'bg-accent text-accent-fg shadow-xs' : 'text-muted hover:bg-surface-2 hover:text-fg'"
          @click="item !== page && emit('change', item)"
        >
          {{ item }}
        </button>
      </template>

      <button
        type="button"
        :disabled="page >= totalPages"
        class="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-40"
        aria-label="下一页"
        @click="emit('change', page + 1)"
      >
        <span class="hidden sm:inline">下一页</span>
        <ChevronRight class="h-4 w-4" />
      </button>
    </div>
  </nav>
</template>
