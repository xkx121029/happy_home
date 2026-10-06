<script setup>
/** 分页。第 x–y 条 / 共 n 条 + 上下页。 */
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';

const props = defineProps({
  page: { type: Number, required: true },
  pageSize: { type: Number, required: true },
  total: { type: Number, required: true },
});

const emit = defineEmits(['change']);

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)));
const from = computed(() => (props.page - 1) * props.pageSize + 1);
const to = computed(() => Math.min(props.page * props.pageSize, props.total));
</script>

<template>
  <div v-if="total > 0" class="flex items-center justify-between gap-4 px-1 py-3">
    <p class="text-xs text-muted tabular-nums">第 {{ from }}–{{ to }} 条，共 {{ total }} 条</p>

    <div class="flex items-center gap-1">
      <button
        type="button"
        :disabled="page <= 1"
        class="p-1.5 rounded-lg text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-40 disabled:pointer-events-none transition-colors duration-100"
        aria-label="上一页"
        @click="emit('change', page - 1)"
      >
        <ChevronLeft class="w-4 h-4" />
      </button>

      <span class="text-xs text-muted tabular-nums px-2">{{ page }} / {{ totalPages }}</span>

      <button
        type="button"
        :disabled="page >= totalPages"
        class="p-1.5 rounded-lg text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-40 disabled:pointer-events-none transition-colors duration-100"
        aria-label="下一页"
        @click="emit('change', page + 1)"
      >
        <ChevronRight class="w-4 h-4" />
      </button>
    </div>
  </div>
</template>
