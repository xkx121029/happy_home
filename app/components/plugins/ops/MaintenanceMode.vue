<script setup>
/**
 * 维护模式：盖住整个前台。这是给访客看的公告，**不是访问控制** ——
 * 页面资源仍然会下发到浏览器，真要拦住访问得在反向代理或服务端做，
 * 插件说明里也是这么写的。
 */
import { Wrench } from 'lucide-vue-next';
import { usePluginConfig } from '~/composables/usePlugins';
import { useAuth } from '~/composables/useAuth';

const props = defineProps({ pluginId: String });

const config = usePluginConfig(props.pluginId);
const { user, isAuthenticated } = useAuth();

// 管理员可以直接看到站点，不必为了改一句话先把自己关在门外
const bypass = computed(
  () => config.allowAdmins !== false && isAuthenticated.value && user.value?.role === 'administrator'
);
</script>

<template>
  <div v-if="!bypass" class="fixed inset-0 z-[60] flex items-center justify-center bg-bg p-6">
    <div class="w-full max-w-md text-center">
      <Wrench class="mx-auto mb-5 h-8 w-8 text-muted" />
      <h1 class="text-xl font-semibold text-fg">{{ config.title || '站点维护中' }}</h1>
      <p class="mt-3 text-sm leading-relaxed text-muted">
        {{ config.message || '我们正在对站点做一些调整，稍后回来。' }}
      </p>
      <NuxtLink
        to="/login"
        class="mt-6 inline-block text-sm text-accent transition-opacity duration-100 hover:opacity-80"
      >
        管理员登录
      </NuxtLink>
    </div>
  </div>
</template>
