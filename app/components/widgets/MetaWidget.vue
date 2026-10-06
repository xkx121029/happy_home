<script setup>
/**
 * 侧栏「网站信息」小工具。
 */
import { Globe, LogIn } from 'lucide-vue-next';

const props = defineProps({ settings: { type: Object, default: () => ({}) } });

const siteName = computed(() => props.settings.siteName || 'HappyHome');
</script>

<template>
  <div class="bg-surface rounded-xl shadow-sm border border-line p-4">
    <h3 class="font-bold text-fg mb-4 flex items-center gap-2">
      <Globe class="w-4 h-4" />
      网站信息
    </h3>
    <ul class="space-y-2 text-sm">
      <li>
        <NuxtLink to="/" class="text-fg hover:text-accent transition-colors">
          {{ siteName }}
        </NuxtLink>
      </li>
      <li>
        <NuxtLink to="/login" class="flex items-center gap-2 text-fg hover:text-accent transition-colors">
          <LogIn class="w-3 h-3" />
          登录
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
