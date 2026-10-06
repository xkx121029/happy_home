<script setup>
/**
 * 宽表格横向滚动：把正文里的每个表格包进一个可横向滚动的容器。
 */
import { useRichTextEffect } from '~/composables/useRichTextEffect';

const props = defineProps({ post: { type: Object, default: null } });

useRichTextEffect(
  (root) => {
    const wrapped = [];

    for (const table of root.querySelectorAll('table')) {
      // 已经被包过就跳过（正文重渲染后 effect 会重跑）
      if (table.parentElement?.classList.contains('hh-table-scroll')) continue;

      const wrapper = document.createElement('div');
      wrapper.className = 'hh-table-scroll';
      table.parentNode.insertBefore(wrapper, table);
      wrapper.appendChild(table);
      wrapped.push({ wrapper, table });
    }

    return () => {
      for (const { wrapper, table } of wrapped) {
        // 还原时把表格放回原来的位置，再扔掉包裹层 ——
        // 直接删 wrapper 会把表格一起从 DOM 里带走
        if (wrapper.parentNode) wrapper.parentNode.insertBefore(table, wrapper);
        wrapper.remove();
      }
    };
  },
  () => [props.post?.id, props.post?.content]
);
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
