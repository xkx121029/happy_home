<script setup>
/**
 * 外链 nofollow：给 http(s) 外链补 rel="nofollow"（可选 sponsored）。
 * rel 用合并而不是覆盖：另一个插件（外链标识）也会往 rel 上写 noopener，
 * 谁后跑就把对方的结果冲掉，会让「两个插件都开着」变成随机行为。
 */
import { usePluginConfig } from '~/composables/usePlugins';
import { useRichTextEffect } from '~/composables/useRichTextEffect';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);

useRichTextEffect(
  (root) => {
    const touched = [];

    for (const link of root.querySelectorAll('a[href]')) {
      let url;
      try {
        url = new URL(link.getAttribute('href'), window.location.origin);
      } catch {
        continue;
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
      if (url.host === window.location.host) continue;

      const tokens = new Set(String(link.rel || '').split(/\s+/).filter(Boolean));
      tokens.add('nofollow');
      if (config.sponsored === true) tokens.add('sponsored');
      link.rel = [...tokens].join(' ');
      touched.push(link);
    }

    return () => {
      for (const link of touched) {
        const tokens = String(link.rel || '')
          .split(/\s+/)
          .filter((token) => token && token !== 'nofollow' && token !== 'sponsored');
        if (tokens.length) link.rel = tokens.join(' ');
        else link.removeAttribute('rel');
      }
    };
  },
  () => [props.post?.id, props.post?.content, config.sponsored]
);
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
