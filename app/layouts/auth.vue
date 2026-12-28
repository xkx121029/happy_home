<script setup>
import { Sun, Moon, ArrowLeft, ShieldCheck, Palette, Zap, House } from 'lucide-vue-next';
import { useTheme } from '~/composables/useTheme';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { PUBLIC_PATHS } from '~/routes/paths';

const { isDark, toggleTheme } = useTheme();
const { settings } = useSiteSettings();
const siteName = computed(() => settings.value?.siteName || 'HappyHome');

const highlights = [
  { icon: Zap, title: '轻快流畅', text: '公开页面服务端渲染，按需加载，阅读体验自然顺滑。' },
  { icon: Palette, title: '专属风格', text: '中性色、强调色、圆角与字体自由组合，自动校准可读对比度。' },
  { icon: ShieldCheck, title: '安全可控', text: '细粒度角色权限、修订留痕与插件机制，为内容创作保驾护航。' },
];
</script>

<template>
  <div class="min-h-[100dvh] bg-bg text-fg lg:grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
    <a href="#auth-main" class="skip-link">跳到登录表单</a>

    <aside class="relative hidden overflow-hidden border-r border-line bg-surface-2/60 p-10 xl:p-14 lg:flex lg:flex-col lg:justify-between">
      <div class="pointer-events-none absolute inset-0 bg-grid-subtle opacity-70" aria-hidden="true" />
      <div class="relative">
        <NuxtLink :to="PUBLIC_PATHS.home" class="inline-flex items-center gap-3 rounded-xl py-1">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-accent text-accent-fg shadow-sm">
            <House class="h-5 w-5" aria-hidden="true" />
          </span>
          <span class="text-lg font-semibold tracking-tight">{{ siteName }}</span>
        </NuxtLink>
      </div>

      <div class="relative max-w-md py-12">
        <p class="text-xs font-semibold tracking-[0.18em] text-accent">WRITE · ORGANIZE · SHARE</p>
        <h2 class="mt-5 text-3xl font-semibold leading-[1.25] tracking-tight xl:text-4xl">
          专注创作，<br />也专注每一次阅读。
        </h2>
        <p class="mt-4 text-base leading-relaxed text-muted">
          一个克制、清晰且充满纸感的创作空间，让内容本身成为界面最好的装饰。
        </p>

        <ul class="mt-10 space-y-6">
          <li v-for="item in highlights" :key="item.title" class="flex items-start gap-4">
            <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-accent shadow-xs">
              <component :is="item.icon" class="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 class="text-sm font-semibold text-fg">{{ item.title }}</h3>
              <p class="mt-1 text-xs leading-relaxed text-muted">{{ item.text }}</p>
            </div>
          </li>
        </ul>
      </div>

      <p class="relative text-xs text-muted">© {{ new Date().getFullYear() }} {{ siteName }} · 简单，但不简单。</p>
    </aside>

    <div class="flex min-h-[100dvh] flex-col">
      <header class="flex items-center justify-between px-4 py-4 sm:px-8 sm:py-5">
        <div class="flex items-center gap-3">
          <NuxtLink
            :to="PUBLIC_PATHS.home"
            class="inline-flex h-10 items-center gap-2 rounded-lg px-2.5 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-fg"
          >
            <ArrowLeft class="h-4 w-4" aria-hidden="true" />
            <span>返回站点</span>
          </NuxtLink>
          <NuxtLink :to="PUBLIC_PATHS.home" class="flex items-center gap-2 font-semibold lg:hidden">
            <span class="grid h-8 w-8 place-items-center rounded-lg bg-accent text-accent-fg">
              <House class="h-4 w-4" />
            </span>
            <span class="text-sm">{{ siteName }}</span>
          </NuxtLink>
        </div>

        <button
          type="button"
          class="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg"
          :aria-label="isDark ? '切换到亮色模式' : '切换到暗色模式'"
          @click="toggleTheme"
        >
          <Sun v-if="isDark" class="h-4 w-4" />
          <Moon v-else class="h-4 w-4" />
          <span class="hidden sm:inline">{{ isDark ? '亮色' : '暗色' }}</span>
        </button>
      </header>

      <main id="auth-main" tabindex="-1" class="flex flex-1 items-center justify-center px-4 pb-14 pt-4 outline-none sm:px-8">
        <div class="w-full max-w-[26rem]">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>
