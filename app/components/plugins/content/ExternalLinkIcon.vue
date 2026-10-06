<script setup>
/**
 * 外链标识：给 http(s) 外链补 target/rel 与可点击的跳转图标样式。
 * rel 用合并而不是覆盖：另一个插件（外链 nofollow）也会往 rel 上写，
 * 谁后跑就把对方的结果冲掉，会让「两个插件都开着」变成随机行为。
 */
import { usePluginConfig } from '~/composables/usePlugins';
import { useRichTextEffect } from '~/composables/useRichTextEffect';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);

useRichTextEffect(
  (root) => {
    const marked = [];

    for (const link of root.querySelectorAll('a[href]')) {
      let url;
      try {
        url = new URL(link.getAttribute('href'), window.location.origin);
      } catch {
        continue;
      }
      // 只处理 http(s) 外链：mailto、tel、页内锚点都不该被当成站外链接
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
      if (url.host === window.location.host) continue;

      if (config.newTab !== false) link.target = '_blank';
      // 少了 noopener，被打开的页面能通过 window.opener 反向操作本站
      const tokens = new Set(String(link.rel || '').split(/\s+/).filter(Boolean));
      tokens.add('noopener');
      tokens.add('noreferrer');
      link.rel = [...tokens].join(' ');

      if (config.showIcon !== false) {
        link.classList.add('hh-external-link');
        marked.push(link);
      }
    }

    return () => {
      for (const link of marked) link.classList.remove('hh-external-link');
    };
  },
  () => [props.post?.id, props.post?.content, config.newTab, config.showIcon]
);
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
