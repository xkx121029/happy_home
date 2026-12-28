<script setup>
/**
 * 通用数据表。
 * 支持两种自定义单元格方式（优先级从高到低）：
 * 1. 插槽 <template #cell-title="{ row, value }">...</template>
 * 2. 列配置 render(row, index)（兼容 VNode）
 */
const props = defineProps({
  columns: { type: Array, required: true },
  rows: { type: Array, default: () => [] },
  rowKey: { type: Function, default: (row) => row.id },
  loading: { type: Boolean, default: false },
  error: { type: [Object, Error, null], default: null },
  skeletonRows: { type: Number, default: 5 },
  caption: { type: String, default: '' },
  rowClass: { type: [String, Function], default: '' },
});

const emit = defineEmits(['row-click', 'retry']);

const showSkeleton = computed(() => props.loading && props.rows.length === 0);
const showEmpty = computed(() => !props.loading && !props.error && props.rows.length === 0);
const cellNode = (col, row, index) => (col.render ? col.render(row, index) : null);
</script>

<template>
  <div class="w-full overflow-x-auto scrollbar-thin" :aria-busy="loading ? 'true' : 'false'">
    <table class="w-full border-collapse text-left text-sm">
      <caption v-if="caption" class="sr-only">{{ caption }}</caption>
      <thead>
        <tr class="border-b border-line bg-surface-2/60">
          <th
            v-for="col in columns"
            :key="col.key"
            scope="col"
            :style="col.width ? { width: col.width } : undefined"
            class="whitespace-nowrap px-4 py-3 text-xs font-medium text-muted"
            :class="[col.align === 'right' && 'text-right', col.align === 'center' && 'text-center']"
          >
            {{ col.header }}
          </th>
        </tr>
      </thead>

      <tbody class="divide-y divide-line/70">
        <template v-if="showSkeleton">
          <tr v-for="rowIndex in skeletonRows" :key="'skeleton-' + rowIndex">
            <td v-for="col in columns" :key="col.key" class="px-4 py-3.5">
              <span class="skeleton block h-3.5" :style="{ width: rowIndex % 2 ? '72%' : '54%' }" />
            </td>
          </tr>
        </template>

        <template v-else-if="!error">
          <tr
            v-for="(row, rowIndex) in rows"
            :key="rowKey(row)"
            class="transition-colors duration-100 hover:bg-surface-2/50"
            :class="[typeof rowClass === 'function' ? rowClass(row) : rowClass]"
            @click="emit('row-click', row)"
          >
            <td
              v-for="col in columns"
              :key="col.key"
              class="px-4 py-3.5 align-middle text-fg"
              :class="[col.align === 'right' && 'text-right', col.align === 'center' && 'text-center', col.className]"
            >
              <slot :name="`cell-${col.key}`" :row="row" :value="row[col.key]" :index="rowIndex">
                <VNodeCell v-if="col.render" :node="cellNode(col, row, rowIndex)" />
                <template v-else>{{ row[col.key] ?? '—' }}</template>
              </slot>
            </td>
          </tr>
        </template>
      </tbody>
    </table>

    <div v-if="error" class="px-4 py-10 text-center" role="alert">
      <p class="text-sm font-medium text-danger">加载失败</p>
      <p class="mt-1 text-xs text-muted">{{ error.message || String(error) }}</p>
      <button
        type="button"
        class="mt-4 rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-fg hover:bg-surface-2"
        @click="emit('retry')"
      >
        重新加载
      </button>
    </div>

    <div v-if="showEmpty" class="px-4 py-12 text-center">
      <slot name="empty"><p class="text-sm text-muted">暂无数据</p></slot>
    </div>

    <slot />
  </div>
</template>
