<script setup>
/**
 * 代码块复制：往每个 <pre> 里插一个真实按钮（正文里的代码块是裸 HTML，
 * 没有对应的组件树可以挂按钮）。插完打标记避免重复插入。
 */
const props = defineProps({ post: { type: Object, default: null } });

useRichTextEffect(
  (root) => {
    const buttons = [];

    for (const pre of root.querySelectorAll('pre')) {
      if (pre.dataset.copyButton === '1') continue;
      pre.dataset.copyButton = '1';
      pre.style.position = 'relative';

      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '复制';
      button.className =
        'absolute right-2 top-2 rounded border border-line bg-surface px-2 py-0.5 text-xs text-muted hover:text-fg transition-colors duration-100';
      button.addEventListener('click', async () => {
        const code = pre.querySelector('code') || pre;
        try {
          await navigator.clipboard.writeText(code.textContent || '');
          button.textContent = '已复制';
        } catch {
          // 非 https 环境或浏览器拒绝剪贴板权限时会走到这里
          button.textContent = '请手动复制';
        }
        window.setTimeout(() => {
          button.textContent = '复制';
        }, 2000);
      });

      pre.appendChild(button);
      buttons.push(button);
    }

    return () => {
      for (const button of buttons) button.remove();
      for (const pre of root.querySelectorAll('pre[data-copy-button="1"]')) {
        delete pre.dataset.copyButton;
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
