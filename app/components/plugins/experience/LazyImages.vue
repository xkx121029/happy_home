<script setup>
/**
 * 图片懒加载。盯的是 .rich-text（之前 observe 的是 document.body，页面上任何
 * 一次 DOM 变动都会触发回调，而真正的图只在正文里），并用 MutationObserver
 * 覆盖后到的图；插件自己插进来的节点（行号旁栏、复制按钮、锚点）里不会有新图，
 * 跳过它们，省掉一次无谓的子树遍历。
 */
const route = useRoute();

useRichTextEffect(
  (root) => {
    const apply = (node) => {
      const images = node instanceof HTMLImageElement ? [node] : [...(node.querySelectorAll?.('img') || [])];
      for (const image of images) {
        // 已经写死 loading 的图不动 —— 那多半是有意的（首屏主图要 eager）
        if (!image.hasAttribute('loading')) image.loading = 'lazy';
        if (!image.hasAttribute('decoding')) image.decoding = 'async';
      }
    };

    apply(root);

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          const className = typeof node.className === 'string' ? node.className : '';
          if (className.startsWith('hh-')) continue;
          apply(node);
        }
      }
    });
    observer.observe(root, { childList: true, subtree: true });

    return () => observer.disconnect();
  },
  // 依赖路由路径：换一篇文章时整个 .rich-text 会被替换成新节点，
  // 只在挂载时 apply 一次的话，观察的会是已经被丢弃的旧节点
  () => [route.path]
);
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
