<script setup>
/**
 * 无权限页。
 */
import { AlertCircle, LogIn, Home, RefreshCw } from 'lucide-vue-next';

definePageMeta({ layout: 'auth' });

const router = useRouter();

const goHome = () => router.push('/');
const goLogin = () => router.push('/login');
const retry = () => window.location.reload();
</script>

<template>
  <div class="bg-surface rounded-2xl shadow-xl overflow-hidden">
    <div class="bg-danger px-8 py-10 text-center text-danger-fg">
      <div class="w-20 h-20 bg-danger-fg/20 rounded-full flex items-center justify-center mx-auto mb-4">
        <AlertCircle class="w-10 h-10" />
      </div>
      <h1 class="text-2xl font-bold mb-2">访问受限</h1>
      <p class="text-danger-fg/80 text-sm">您需要登录才能访问此页面</p>
    </div>

    <div class="p-8">
      <div class="text-center mb-6">
        <h2 class="text-lg font-semibold text-fg mb-2">401 未授权</h2>
        <p class="text-muted">您的登录状态已过期或您没有权限访问此页面。请重新登录以继续。</p>
      </div>

      <div class="bg-warning/14 rounded-xl p-4 mb-6">
        <div class="flex items-start gap-3">
          <AlertCircle class="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div>
            <p class="text-sm font-medium text-warning">原因可能是：</p>
            <ul class="text-xs text-warning mt-1 space-y-1">
              <li>• 登录会话已过期</li>
              <li>• Token无效或已被撤销</li>
              <li>• 需要更高权限的用户角色</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="space-y-3">
        <button
          type="button"
          class="w-full flex items-center justify-center gap-2 px-6 py-3 bg-danger text-danger-fg rounded-xl font-medium transition-colors"
          @click="goLogin"
        >
          <LogIn class="w-4 h-4" />
          立即登录
        </button>

        <button
          type="button"
          class="w-full flex items-center justify-center gap-2 px-6 py-3 bg-surface-2 hover:bg-line text-fg rounded-xl font-medium transition-colors"
          @click="goHome"
        >
          <Home class="w-4 h-4" />
          返回主页
        </button>

        <button
          type="button"
          class="w-full flex items-center justify-center gap-2 px-6 py-3 bg-transparent border border-line text-muted hover:bg-surface-2 rounded-xl font-medium transition-colors"
          @click="retry"
        >
          <RefreshCw class="w-4 h-4" />
          重新尝试
        </button>
      </div>
    </div>
  </div>
</template>
