<script setup>
/**
 * 文章目录：挂载后从 .rich-text 的 DOM 里找标题（正文是净化后的裸 HTML，
 * 没有对应的组件树），顺带给没有 id 的标题补锚点 id，否则目录点不动。
 */
import { ListTree } from 'lucide-vue-next';
import { usePluginConfig } from '~/composables/usePlugins';
import { useRichTextEffect } from '~/composables/useRichTextEffect';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);
const depth = computed(() => Number(config.maxDepth) || 3);

const items = ref([]);
const open = ref(true);

useRichTextEffect(
  (root) => {
    const headings = [...root.querySelectorAll('h2, h3, h4')].filter(
      (element) => Number(element.tagName.slice(1)) <= depth.value
    );

    const used = new Set();
    const next = headings
      .map((element, index) => {
        let id = element.id || `toc-${index + 1}`;
        while (used.has(id)) id = `${id}-x`;
        element.id = id;
        // 固定页头会盖住跳转目标，滚动时留出它的高度
        element.style.scrollMarginTop = '5rem';
        used.add(id);
        return {
          id,
          level: Number(element.tagName.slice(1)),
          text: element.textContent.trim(),
        };
      })
      .filter((item) => item.text);

    items.value = next;
  },
  () => [props.post?.id, props.post?.content, depth.value]
);

// 只有一个标题时不值得单开一块目录
const visible = computed(() => items.value.length >= 2);
</script>

<template>
  <nav v-if="visible" class="mb-6 rounded-lg border border-line bg-surface-2 p-4" aria-label="文章目录">
    <div class="flex items-center justify-between gap-3">
      <p class="flex items-center gap-2 text-sm font-medium text-fg">
        <ListTree class="w-4 h-4 text-muted" />
        文章目录
        <span class="text-xs font-normal text-muted">{{ items.length }} 节</span>
      </p>
      <button
        v-if="config.collapsible"
        type="button"
        class="text-xs text-accent transition-opacity duration-100 hover:opacity-80"
        @click="open = !open"
      >
        {{ open ? '收起' : '展开' }}
      </button>
    </div>

    <ol v-if="open" class="mt-3 space-y-1.5">
      <li v-for="(item, index) in items" :key="item.id" :style="{ paddingLeft: `${(item.level - 2) * 14}px` }">
        <a :href="`#${item.id}`" class="flex gap-2 text-sm text-muted transition-colors duration-100 hover:text-accent">
          <span v-if="config.numbered" class="mt-0.5 shrink-0 text-xs tabular-nums">{{ index + 1 }}.</span>
          <span>{{ item.text }}</span>
        </a>
      </li>
    </ol>
  </nav>
</template>
