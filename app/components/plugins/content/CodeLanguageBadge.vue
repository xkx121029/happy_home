<script setup>
/**
 * 代码语言标签：从 class="language-xxx" 取语言，在代码块右上角显示角标。
 */
import { usePluginConfig } from '~/composables/usePlugins';
import { useRichTextEffect } from '~/composables/useRichTextEffect';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);

useRichTextEffect(
  (root) => {
    const badges = [];

    for (const code of root.querySelectorAll('pre code')) {
      const pre = code.parentElement;
      if (!pre || pre.querySelector('.hh-code-lang')) continue;

      // 语言来自 class="language-xxx"（编辑器插入代码块时写的）。
      // 没写语言的代码块跳过，不显示一个空角标。
      const match = String(code.className).match(/language-([\w+#-]+)/i);
      if (!match) continue;

      const label = match[1];
      const badge = document.createElement('span');
      badge.className = 'hh-code-lang';
      badge.textContent = config.uppercase === false ? label : label.toUpperCase();

      pre.style.position = 'relative';
      pre.appendChild(badge);
      badges.push({ pre, badge });
    }

    return () => {
      for (const { pre, badge } of badges) {
        badge.remove();
        // 与行号插件的定位声明互不影响：这里不动 pre 的 position
        if (!pre.querySelector('.hh-code-gutter')) pre.style.removeProperty('position');
      }
    };
  },
  () => [props.post?.id, props.post?.content, config.uppercase]
);
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
