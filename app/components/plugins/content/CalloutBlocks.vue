<script setup>
/**
 * 提示块：把「[!NOTE] / [!TIP] / [!WARNING] / [!DANGER]」开头的引用块
 * 换成带色块的提示样式，标签本身用 CSS 生成（base.css），不往 DOM 里插文字。
 */
import { useRichTextEffect } from '~/composables/useRichTextEffect';

const props = defineProps({ post: { type: Object, default: null } });

const CALLOUT_KINDS = {
  NOTE: 'hh-callout-note',
  TIP: 'hh-callout-tip',
  WARNING: 'hh-callout-warning',
  DANGER: 'hh-callout-danger',
};

useRichTextEffect(
  (root) => {
    const styled = [];

    for (const quote of root.querySelectorAll('blockquote')) {
      // 找「第一个有内容的文本节点」，而不是第一个文本节点：
      // 编辑器产出的引用块常常是 <blockquote>\n  <p>[!NOTE] …</p>\n</blockquote>，
      // 第一个文本节点只是一段换行缩进，直接拿它匹配会全部漏掉。
      //
      // 只认「标记就在开头」的情况 —— 标记写在引用块最前面才算提示块，
      // 遍历整棵树去找标记会把「正文里提到 [!NOTE] 这个词」也误判成提示块。
      let target = null;
      const walker = document.createTreeWalker(quote, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeValue.trim()) {
          target = node;
          break;
        }
      }
      if (!target) continue;

      const match = target.nodeValue.match(/^\s*\[!(NOTE|TIP|WARNING|DANGER)\]\s*/i);
      if (!match) continue;

      target.nodeValue = target.nodeValue.slice(match[0].length);
      quote.classList.add('hh-callout', CALLOUT_KINDS[match[1].toUpperCase()]);
      styled.push(quote);
    }

    return () => {
      for (const quote of styled) {
        quote.classList.remove('hh-callout', ...Object.values(CALLOUT_KINDS));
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
