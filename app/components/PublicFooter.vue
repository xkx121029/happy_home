<script setup>
import { Rss, House, ArrowUpRight } from 'lucide-vue-next';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useAuth } from '~/composables/useAuth';

const { settings } = useSiteSettings();
const { isAuthenticated } = useAuth();
const siteName = computed(() => settings.value?.siteName || 'HappyHome');
const description = computed(() => settings.value?.siteDescription || '记录思考、分享知识，让好内容被更多人看见。');
const year = new Date().getFullYear();
</script>

<template>
  <footer class="hh-no-print mt-20 border-t border-line bg-surface-2/50">
    <div class="container-public py-12 sm:py-14">
      <div class="grid grid-cols-1 gap-10 md:grid-cols-12">
        <div class="md:col-span-6">
          <div class="flex items-center gap-3">
            <span class="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-fg shadow-xs">
              <House class="h-4 w-4" aria-hidden="true" />
            </span>
            <span class="text-lg font-semibold tracking-tight text-fg">{{ siteName }}</span>
          </div>
          <p class="mt-4 max-w-sm text-sm leading-relaxed text-muted">{{ description }}</p>
        </div>

        <div class="md:col-span-3">
          <h2 class="text-xs font-semibold tracking-wider text-fg">探索</h2>
          <ul class="mt-3.5 space-y-2.5">
            <li><NuxtLink to="/" class="text-sm text-muted transition-colors hover:text-accent">首页</NuxtLink></li>
            <li><NuxtLink to="/posts" class="text-sm text-muted transition-colors hover:text-accent">全部文章</NuxtLink></li>
            <li>
              <a href="/feed.xml" class="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-accent">
                <Rss class="h-3.5 w-3.5" aria-hidden="true" /> RSS 订阅
              </a>
            </li>
          </ul>
        </div>

        <div class="md:col-span-3">
          <h2 class="text-xs font-semibold tracking-wider text-fg">创作与协作</h2>
          <ul class="mt-3.5 space-y-2.5">
            <li>
              <NuxtLink :to="isAuthenticated ? '/admin' : '/login'" class="inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-accent">
                {{ isAuthenticated ? '进入内容控制台' : '登录 / 注册账号' }}
                <ArrowUpRight class="h-3.5 w-3.5" aria-hidden="true" />
              </NuxtLink>
            </li>
            <li><a href="/sitemap.xml" class="text-sm text-muted transition-colors hover:text-accent">站点地图</a></li>
          </ul>
        </div>
      </div>

      <div class="mt-10 flex flex-col gap-2 border-t border-line pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© {{ year }} {{ siteName }}. 保留所有权利。</p>
        <p>Powered by HappyHome</p>
      </div>
    </div>
  </footer>
</template>
