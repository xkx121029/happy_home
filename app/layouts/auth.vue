<script setup>
/**
 * 登录 / 忘记密码 共用的居中卡片外壳。
 *
 * 三个页面原本各自把「整屏居中 + 品牌块 + 卡片」写了一遍，
 * 布局细节还不一致（有的垂直居中、有的顶部留白不同）。
 */
import { useTheme } from '~/composables/useTheme';
import { PUBLIC_PATHS } from '~/routes/paths';

const { theme, toggleTheme } = useTheme();
</script>

<template>
  <div class="min-h-screen bg-bg text-fg flex flex-col">
    <header class="px-6 py-5 flex items-center justify-between">
      <NuxtLink :to="PUBLIC_PATHS.home" class="flex items-center gap-2 text-fg">
        <span class="w-8 h-8 rounded-lg bg-accent text-accent-fg grid place-items-center font-semibold">H</span>
        <span class="font-semibold">HappyHome</span>
      </NuxtLink>

      <button
        type="button"
        class="text-sm text-muted hover:text-fg px-3 py-1.5 rounded-lg hover:bg-surface-2 transition-colors duration-100"
        @click="toggleTheme"
      >
        {{ theme === 'dark' ? '切换亮色' : '切换暗色' }}
      </button>
    </header>

    <main class="flex-1 grid place-items-center px-6 pb-16">
      <div class="w-full max-w-md">
        <slot />
      </div>
    </main>
  </div>
</template>
