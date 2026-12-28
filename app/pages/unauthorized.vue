<script setup>
import { ShieldAlert, LogIn, House } from 'lucide-vue-next';
import Button from '~/components/ui/Button.vue';

definePageMeta({ layout: 'auth' });
</script>

<template>
  <div class="rounded-2xl border border-line bg-surface p-6 shadow-md sm:p-8">
    <div class="grid h-12 w-12 place-items-center rounded-2xl bg-warning/14 text-warning">
      <ShieldAlert class="h-6 w-6" aria-hidden="true" />
    </div>
    <p class="mt-6 font-mono text-xs font-semibold tracking-widest text-warning">401 · UNAUTHORIZED</p>
    <h1 class="mt-2 text-2xl font-semibold tracking-tight text-fg">需要更高的访问权限</h1>
    <p class="mt-2 text-sm leading-relaxed text-muted">您的登录状态可能已过期，或当前角色没有访问该资源的权限。</p>

    <ul class="mt-5 space-y-1.5 rounded-xl bg-surface-2/70 p-4 text-xs text-muted">
      <li>· 登录会话已过期或令牌已被撤销</li>
      <li>· 当前账户角色不包含所需权限</li>
      <li>· 请使用具有相应权限的账号重新登录</li>
    </ul>

    <div class="mt-6 flex flex-col gap-2.5 sm:flex-row">
      <Button to="/login" class="flex-1" :icon-left="LogIn">重新登录</Button>
      <Button to="/" variant="outline" :icon-left="House">返回首页</Button>
    </div>
  </div>
</template>
