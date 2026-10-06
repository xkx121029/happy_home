<script setup>
/**
 * 打印优化：注入一份 @media print 样式表，可选在链接后印出网址。
 */
import { usePluginConfig } from '~/composables/usePlugins';
import { useRichTextEffect } from '~/composables/useRichTextEffect';

const props = defineProps({ pluginId: String });

const config = usePluginConfig(props.pluginId);

useRichTextEffect(
  () => {
    const STYLE_ID = 'happyhome-print';
    document.getElementById(STYLE_ID)?.remove();

    const rules = [
      // 页头、页脚、侧栏，以及自己声明了 hh-no-print 的浮动控件（进度条、
      // 返回顶部、字号控件、悬浮分享条）都不该印出来
      'header, footer, aside, .hh-no-print { display: none !important; }',
      'body { background: #fff !important; color: #000 !important; }',
      '.rich-text { font-size: 11.5pt; line-height: 1.65; }',
      '.rich-text h1, .rich-text h2, .rich-text h3, .rich-text h4 { color: #000 !important; page-break-after: avoid; }',
      '.rich-text a { color: #000 !important; text-decoration: underline; }',
      '.rich-text pre { border: 1px solid #bbb; background: #f6f6f6 !important; page-break-inside: avoid; }',
      '.rich-text blockquote { border-left: 3px solid #999; background: none !important; }',
      '.rich-text img, .rich-text table, .rich-text figure { page-break-inside: avoid; }',
      '.rich-text img { max-width: 100% !important; }',
      '@page { margin: 1.6cm; }',
    ];

    if (config.showUrl !== false) {
      // 纸上的链接点不动，不印出地址等于信息丢失
      rules.push(
        '.rich-text a[href^="http"]::after { content: " (" attr(href) ")"; font-size: 0.85em; color: #444; word-break: break-all; }'
      );
    }

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.media = 'print';
    style.textContent = rules.join('\n');
    document.head.appendChild(style);

    return () => document.getElementById(STYLE_ID)?.remove();
  },
  () => [config.showUrl]
);
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
