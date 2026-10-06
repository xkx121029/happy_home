<script setup>
/**
 * 标题锚点链接：给 h2~h4 补锚点并在悬停时出现「#」，点击复制小节地址。
 */
import { usePluginConfig } from '~/composables/usePlugins';
import { useRichTextEffect } from '~/composables/useRichTextEffect';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);

useRichTextEffect(
  (root) => {
    const added = [];

    for (const [index, heading] of [...root.querySelectorAll('h2, h3, h4')].entries()) {
      if (heading.querySelector('.hh-heading-anchor')) continue;

      // 没有 id 的标题补一个，否则锚点跳不过去。
      // 「文章目录」也做同一件事，谁先跑谁补上，后跑的直接用现成的。
      if (!heading.id) {
        let id = `section-${index + 1}`;
        while (document.getElementById(id)) id = `${id}-x`;
        heading.id = id;
      }
      heading.style.scrollMarginTop = '5rem';

      const link = document.createElement('a');
      link.className = 'hh-heading-anchor';
      link.href = `#${heading.id}`;
      link.setAttribute('aria-label', '复制这一节的链接');
      link.textContent = '#';
      link.addEventListener('click', async () => {
        if (config.copyOnClick === false) return;
        try {
          await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#${heading.id}`);
          link.textContent = '已复制';
        } catch {
          // 非 https 或浏览器拒绝剪贴板权限时退回纯跳转
          link.textContent = '#';
        }
        window.setTimeout(() => {
          link.textContent = '#';
        }, 1500);
      });

      heading.appendChild(link);
      added.push({ heading, link });
    }

    return () => {
      for (const { heading, link } of added) {
        link.remove();
        heading.style.removeProperty('scroll-margin-top');
      }
    };
  },
  () => [props.post?.id, props.post?.content, config.copyOnClick]
);
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
