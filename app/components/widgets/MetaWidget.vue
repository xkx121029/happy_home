<script setup>
import { Globe, Rss, LogIn, LayoutDashboard } from 'lucide-vue-next';
import { useAuth } from '~/composables/useAuth';

const props = defineProps({ settings: { type: Object, default: () => ({}) } });
const { isAuthenticated } = useAuth();
const siteName = computed(() => props.settings.siteName || 'HappyHome');
</script>

<template>
  <section class="surface-card p-4 sm:p-5">
    <h3 class="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
      <Globe class="h-4 w-4 text-accent" aria-hidden="true" />网站信息
    </h3>
    <ul class="space-y-1 text-xs">
      <li><NuxtLink to="/" class="block rounded-lg px-2.5 py-2 font-medium text-fg hover:bg-surface-2 hover:text-accent">{{ siteName }}</NuxtLink></li>
      <li>
        <a href="/feed.xml" class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-fg hover:bg-surface-2 hover:text-accent">
          <Rss class="h-3.5 w-3.5 text-muted" />RSS 订阅源
        </a>
      </li>
      <li>
        <NuxtLink :to="isAuthenticated ? '/admin' : '/login'" class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-fg hover:bg-surface-2 hover:text-accent">
          <LayoutDashboard v-if="isAuthenticated" class="h-3.5 w-3.5 text-muted" />
          <LogIn v-else class="h-3.5 w-3.5 text-muted" />
          {{ isAuthenticated ? '管理后台' : '登录账号' }}
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
