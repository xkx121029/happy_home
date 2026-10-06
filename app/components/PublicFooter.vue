<script setup>
/**
 * 前台页脚。读设置而不是写死站名，导航用 NuxtLink 不整页重载，
 * 并补上订阅入口 —— 与旧 React 版行为一致。
 */
import { Rss } from 'lucide-vue-next';
import { useSiteSettings } from '~/composables/useSiteSettings';

const { settings } = useSiteSettings();
const siteName = computed(() => settings.value?.siteName || 'HappyHome');
const description = computed(() => settings.value?.siteDescription || '');
const year = new Date().getFullYear();
</script>

<template>
  <footer class="bg-surface-2 border-t border-line">
    <div class="max-w-6xl mx-auto px-6 py-12">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div>
          <div class="flex items-center gap-2 mb-4">
            <span class="w-8 h-8 rounded-lg bg-accent text-accent-fg grid place-items-center font-semibold text-sm">
              {{ siteName.charAt(0).toUpperCase() }}
            </span>
            <span class="text-lg font-semibold text-fg">{{ siteName }}</span>
          </div>
          <p v-if="description" class="text-sm text-muted">{{ description }}</p>
        </div>

        <div>
          <h4 class="font-semibold text-fg mb-4">快速链接</h4>
          <ul class="space-y-2">
            <li>
              <NuxtLink to="/" class="text-sm text-muted hover:text-accent transition-colors duration-100 ease-entry">
                首页
              </NuxtLink>
            </li>
            <li>
              <NuxtLink to="/posts" class="text-sm text-muted hover:text-accent transition-colors duration-100 ease-entry">
                文章
              </NuxtLink>
            </li>
            <li>
              <a
                href="/feed.xml"
                class="inline-flex items-center gap-1.5 text-sm text-muted hover:text-accent transition-colors duration-100 ease-entry"
              >
                <Rss class="w-3.5 h-3.5" />
                订阅更新
              </a>
            </li>
          </ul>
        </div>

        <div>
          <h4 class="font-semibold text-fg mb-4">技术支持</h4>
          <p class="text-sm text-muted">HappyHome 建站平台</p>
          <p class="text-sm text-muted mt-1">
            {{ settings?.siteUrl || '让每个人都能创建专业网站' }}
          </p>
        </div>
      </div>

      <div class="border-t border-line mt-8 pt-8 text-center">
        <p class="text-sm text-muted">
          © {{ year }} {{ siteName }}. All rights reserved.
        </p>
      </div>
    </div>
  </footer>
</template>
