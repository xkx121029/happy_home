<script setup>
/**
 * 数据表格。列定义：
 *   { key, header, width?, align?, className?, render?(row, index) }
 * render 返回 VNode（用 h() 构造）时经 VNodeCell 渲染，否则显示 row[key]。
 *
 * 加载态用骨架行而不是转圈：骨架让用户提前看到「这里将出现几行、每行多高」。
 */
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';

const props = defineProps({
  columns: { type: Array, required: true },
  rows: { type: Array, default: () => [] },
  rowKey: { type: Function, default: (row) => row.id },
  loading: { type: Boolean, default: false },
  error: { type: [Object, Error, null], default: null },
  skeletonRows: { type: Number, default: 5 },
});

const showSkeleton = computed(() => props.loading && props.rows.length === 0);
const showEmpty = computed(() => !props.loading && !props.error && props.rows.length === 0);

const cellNode = (col, row, index) => (col.render ? col.render(row, index) : null);
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full text-sm border-collapse">
      <thead>
        <tr class="border-b border-line">
          <th
            v-for="col in columns"
            :key="col.key"
            scope="col"
            :style="col.width ? { width: col.width } : undefined"
            class="px-3 py-2.5 text-left text-xs font-medium text-muted whitespace-nowrap"
            :class="[col.align === 'right' && 'text-right', col.align === 'center' && 'text-center']"
          >
            {{ col.header }}
          </th>
        </tr>
      </thead>

      <tbody>
        <template v-if="showSkeleton">
          <tr v-for="rowIndex in skeletonRows" :key="'skeleton-' + rowIndex" class="border-b border-line/60">
            <td v-for="col in columns" :key="col.key" class="px-3 py-3">
              <span
                class="block h-3.5 rounded bg-surface-2 animate-pulse"
                :style="{ animationDelay: rowIndex * 20 + 'ms', width: '70%' }"
              />
            </td>
          </tr>
        </template>

        <template v-else>
          <tr
            v-for="(row, rowIndex) in rows"
            :key="rowKey(row)"
            class="border-b border-line/60 transition-colors duration-100 ease-entry"
          >
            <td
              v-for="col in columns"
              :key="col.key"
              class="px-3 py-2.5 text-fg align-middle"
              :class="[col.align === 'right' && 'text-right', col.align === 'center' && 'text-center', col.className]"
            >
              <VNodeCell v-if="col.render" :node="cellNode(col, row, rowIndex)" />
              <template v-else>{{ row[col.key] }}</template>
            </td>
          </tr>
        </template>
      </tbody>
    </table>

    <div v-if="error" class="py-10 text-center text-sm text-danger">
      加载失败：{{ error.message || String(error) }}
    </div>

    <div v-if="showEmpty" class="py-12 text-center">
      <slot name="empty">
        <p class="text-sm text-muted">暂无数据</p>
      </slot>
    </div>

    <slot />
  </div>
</template>
