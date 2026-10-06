<script setup>
/**
 * 代码行号：往每个多行代码块里插一个独立的行号旁栏元素。
 * 不改代码文本 —— 所以「代码块复制」复制出来仍然干净。
 */
import { usePluginConfig } from '~/composables/usePlugins';
import { useRichTextEffect } from '~/composables/useRichTextEffect';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);
const start = computed(() => {
  const first = Number(config.startAt);
  return Number.isFinite(first) ? first : 1;
});

/** 行号旁栏的类名。样式在 base.css 里，见「代码行号」那一段。 */
const GUTTER_CLASS = 'hh-code-gutter';

useRichTextEffect(
  (root) => {
    const gutters = [];

    for (const pre of root.querySelectorAll('pre')) {
      if (pre.querySelector(`.${GUTTER_CLASS}`)) continue;
      const code = pre.querySelector('code') || pre;

      // 行数按 code 的文本算，而不是 pre —— 行号旁栏是 pre 的子元素，
      // 用 pre.textContent 会把上一轮的行号也算进去
      const lineCount = String(code.textContent || '').replace(/\n$/, '').split('\n').length;
      if (lineCount < 2) continue;

      const gutter = document.createElement('span');
      gutter.className = GUTTER_CLASS;
      gutter.setAttribute('aria-hidden', 'true');
      gutter.textContent = Array.from({ length: lineCount }, (_, index) => start.value + index).join('\n');

      pre.style.position = 'relative';
      pre.classList.add('hh-code-with-gutter');
      pre.insertBefore(gutter, pre.firstChild);
      gutters.push({ pre, gutter });
    }

    return () => {
      for (const { pre, gutter } of gutters) {
        gutter.remove();
        pre.classList.remove('hh-code-with-gutter');
      }
    };
  },
  () => [props.post?.id, props.post?.content, start.value]
);
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
