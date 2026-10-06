<script setup>
/**
 * 主题预览。预览内容用主题真实 token 渲染 —— 同一份 themeVars 计算结果
 * 既喂给这里，也喂给全站样式表，预览与保存后的效果不会出现偏差。
 * 变量挂在最外层元素上，靠 CSS 自定义属性的继承性向下传递。
 */
import { themeVars } from '~/theme/apply';

const props = defineProps({
  theme: { type: Object, required: true },
  mode: { type: String, default: 'light' },
  siteName: { type: String, default: 'HappyHome' },
  framed: { type: Boolean, default: true },
});

const vars = computed(() => themeVars(props.theme, props.mode));
</script>

<template>
  <div :style="vars" class="bg-bg text-fg font-sans select-none" :class="framed && 'rounded-lg border border-line overflow-hidden'">
    <div class="px-4 pt-3.5 pb-4">
      <div class="flex items-center justify-between pb-3 border-b border-line">
        <div class="flex items-center gap-2">
          <span class="w-4 h-4 rounded bg-accent" />
          <span class="text-[13px] font-semibold tracking-tight truncate">{{ siteName }}</span>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <span class="text-[11px] text-muted">文章</span>
          <span class="text-[11px] text-muted">归档</span>
          <span class="text-[11px] text-muted">关于</span>
        </div>
      </div>

      <h3 class="mt-4 text-[17px] font-semibold leading-snug">把内容做薄，把阅读做厚</h3>
      <p class="mt-1.5 text-[11px] text-muted leading-relaxed">
        正文样例，用来确认行高、次要文字与背景的实际对比度。
      </p>

      <div class="mt-3 flex items-center gap-2">
        <span class="px-2.5 py-1 rounded-lg bg-accent text-accent-fg text-[11px] font-medium">开始阅读</span>
        <span class="px-2.5 py-1 rounded-lg border border-line text-[11px]">订阅更新</span>
      </div>

      <div class="mt-4 rounded-lg border border-line bg-surface p-2.5">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-medium">卡片标题</span>
          <span class="px-1.5 py-0.5 rounded bg-accent-50 text-accent text-[10px]">标签</span>
        </div>
        <div class="mt-2 space-y-1.5">
          <span class="block h-1.5 w-full rounded-full bg-surface-2" />
          <span class="block h-1.5 w-3/5 rounded-full bg-surface-2" />
        </div>
      </div>
    </div>
  </div>
</template>
