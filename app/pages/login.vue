<script setup>
/**
 * 登录 / 注册（ssr:false）。
 *
 * 一键进入后台的按钮只在开发模式渲染，且走后端 /auth/dev-login：
 * 免密签发令牌，页面不携带也不展示任何口令 —— 旧版那个把 admin/admin123
 * 填进表单的「快速登录」按钮连同它的凭据泄露问题已经一起消失。
 *
 * 注册成功后端直接下发 token，必须走 loginWithToken —— 旧版曾把它当
 * 用户名密码再请求一次 /auth/login，注册完根本进不去。
 */
import { User, Lock, Mail, Eye, EyeOff, LogIn, UserPlus, Terminal } from 'lucide-vue-next';
import { authAPI } from '~/services/api';
import { useAuth } from '~/composables/useAuth';
import { IS_DEV } from '~/lib/env';

definePageMeta({ layout: 'auth' });

const route = useRoute();
const router = useRouter();
const { login, loginWithToken } = useAuth();

const isLogin = ref(true);
const username = ref('');
const email = ref('');
const password = ref('');
const confirmPassword = ref('');
const showPassword = ref(false);
const error = ref('');
const loading = ref(false);
const devLoading = ref(false);
const verificationCode = ref('');
const resendLoading = ref(false);
const codeButtonText = ref('获取验证码');
const codeButtonDisabled = ref(false);
let timerRef = null;

onBeforeUnmount(() => {
  if (timerRef) clearInterval(timerRef);
});

function redirectAfterAuth() {
  const target = String(route.query.redirect || '/admin');
  router.push(target);
}

const handleLogin = async () => {
  error.value = '';
  if (!username.value || !password.value) {
    error.value = '请输入用户名和密码';
    return;
  }
  loading.value = true;
  try {
    await login({ username: username.value, password: password.value });
    redirectAfterAuth();
  } catch (err) {
    error.value = err.message || '登录失败';
  } finally {
    loading.value = false;
  }
};

const handleDevLogin = async () => {
  error.value = '';
  devLoading.value = true;
  try {
    const result = await authAPI.devLogin();
    await loginWithToken(result.token);
    redirectAfterAuth();
  } catch (err) {
    error.value =
      err.status === 404
        ? '后端没有开启这个入口：在 backend/.env 里加上 DEV_LOGIN=1 并重启后端'
        : err.message || '一键进入后台失败';
  } finally {
    devLoading.value = false;
  }
};

const handleGetRegisterCode = async () => {
  if (!email.value) {
    error.value = '请先输入邮箱地址';
    return;
  }

  resendLoading.value = true;
  try {
    const result = await authAPI.sendRegisterCode({ email: email.value });
    if (result.success) {
      error.value = '';
      codeButtonText.value = '60秒后重新获取';
      codeButtonDisabled.value = true;

      // 倒计时只用来改按钮文案
      let remaining = 60;
      if (timerRef) clearInterval(timerRef);
      timerRef = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearInterval(timerRef);
          timerRef = null;
          codeButtonText.value = '获取验证码';
          codeButtonDisabled.value = false;
          return;
        }
        codeButtonText.value = `${remaining}秒后重新获取`;
      }, 1000);
    } else {
      error.value = result.message;
    }
  } catch (err) {
    error.value = err.message || '发送失败';
  } finally {
    resendLoading.value = false;
  }
};

const handleRegister = async () => {
  error.value = '';
  if (!username.value || !email.value || !password.value || !confirmPassword.value || !verificationCode.value) {
    error.value = '请填写所有字段，包括验证码';
    return;
  }
  if (password.value !== confirmPassword.value) {
    error.value = '两次输入的密码不一致';
    return;
  }
  if (password.value.length < 6) {
    error.value = '密码长度至少6位';
    return;
  }

  loading.value = true;
  try {
    const result = await authAPI.register({
      username: username.value,
      email: email.value,
      password: password.value,
      code: verificationCode.value,
    });
    if (result.success) {
      await loginWithToken(result.token);
      redirectAfterAuth();
    } else {
      error.value = result.message;
    }
  } catch (err) {
    error.value = err.message || '注册失败';
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <div class="w-full">
    <div class="bg-surface rounded-2xl shadow-xl w-full max-w-md p-8">
      <div class="text-center mb-8">
        <div class="w-16 h-16 bg-accent rounded-xl flex items-center justify-center mx-auto mb-4">
          <span class="text-accent-fg text-2xl font-bold">H</span>
        </div>
        <h1 class="text-2xl font-bold text-fg">HappyHome</h1>
        <p class="text-muted mt-1">欢迎回来</p>
      </div>

      <div class="flex bg-surface-2 rounded-lg p-1 mb-6">
        <button
          type="button"
          class="flex-1 py-2 px-4 rounded-md font-medium transition-colors"
          :class="isLogin ? 'bg-surface text-accent shadow-sm' : 'text-muted hover:text-fg'"
          @click="isLogin = true"
        >
          登录
        </button>
        <button
          type="button"
          class="flex-1 py-2 px-4 rounded-md font-medium transition-colors"
          :class="!isLogin ? 'bg-surface text-accent shadow-sm' : 'text-muted hover:text-fg'"
          @click="isLogin = false"
        >
          注册
        </button>
      </div>

      <div v-if="error" class="mb-4 p-3 bg-danger/12 text-danger rounded-lg text-sm">
        {{ error }}
      </div>

      <form v-if="isLogin" class="space-y-4" @submit.prevent="handleLogin">
        <div>
          <label class="block text-sm font-medium text-fg mb-2">用户名</label>
          <div class="relative">
            <User class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              v-model="username"
              type="text"
              placeholder="请输入用户名"
              class="w-full pl-10 pr-4 py-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-fg mb-2">密码</label>
          <div class="relative">
            <Lock class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              placeholder="请输入密码"
              class="w-full pl-10 pr-12 py-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <button
              type="button"
              class="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-fg"
              @click="showPassword = !showPassword"
            >
              <EyeOff v-if="showPassword" class="w-5 h-5" />
              <Eye v-else class="w-5 h-5" />
            </button>
          </div>
        </div>

        <button
          type="submit"
          :disabled="loading"
          class="w-full py-3 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <LogIn class="w-5 h-5" />
          登录
        </button>

        <div v-if="IS_DEV" class="pt-4 border-t border-dashed border-line">
          <button
            type="button"
            :disabled="devLoading"
            class="w-full py-2.5 border border-dashed border-line text-muted rounded-lg text-sm hover:border-accent hover:text-accent transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            @click="handleDevLogin"
          >
            <Terminal class="w-4 h-4" />
            {{ devLoading ? '正在进入…' : '一键进入后台' }}
          </button>
          <p class="mt-2 text-xs text-muted text-center">开发模式专用，无需口令</p>
        </div>
      </form>

      <form v-else class="space-y-4" @submit.prevent="handleRegister">
        <div>
          <label class="block text-sm font-medium text-fg mb-2">用户名</label>
          <div class="relative">
            <User class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              v-model="username"
              type="text"
              placeholder="请输入用户名"
              class="w-full pl-10 pr-4 py-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-fg mb-2">邮箱</label>
          <div class="relative">
            <Mail class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              v-model="email"
              type="email"
              placeholder="请输入邮箱"
              class="w-full pl-10 pr-4 py-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-fg mb-2">密码</label>
          <div class="relative">
            <Lock class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              placeholder="请输入密码（至少6位）"
              class="w-full pl-10 pr-12 py-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <button
              type="button"
              class="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-fg"
              @click="showPassword = !showPassword"
            >
              <EyeOff v-if="showPassword" class="w-5 h-5" />
              <Eye v-else class="w-5 h-5" />
            </button>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-fg mb-2">确认密码</label>
          <div class="relative">
            <Lock class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              v-model="confirmPassword"
              :type="showPassword ? 'text' : 'password'"
              placeholder="请再次输入密码"
              class="w-full pl-10 pr-4 py-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-fg mb-2">验证码</label>
          <div class="relative">
            <Lock class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              v-model="verificationCode"
              type="text"
              placeholder="请输入邮箱验证码"
              class="w-full pl-10 pr-32 py-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <button
              type="button"
              :disabled="codeButtonDisabled || resendLoading"
              class="absolute right-2 top-1/2 -translate-y-1/2 px-4 py-1.5 bg-surface-2 text-muted rounded-lg hover:bg-line transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              @click="handleGetRegisterCode"
            >
              {{ resendLoading ? '发送中...' : codeButtonText }}
            </button>
          </div>
        </div>

        <button
          type="submit"
          :disabled="loading"
          class="w-full py-3 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <UserPlus class="w-5 h-5" />
          注册
        </button>
      </form>

      <div class="mt-6 text-center space-y-2">
        <p v-if="isLogin" class="text-sm text-muted">
          还没有账户？
          <button type="button" class="text-accent hover:text-accent font-medium" @click="isLogin = false">
            立即注册
          </button>
        </p>
        <p v-if="isLogin" class="text-sm text-muted">
          忘记密码？
          <NuxtLink to="/forgot-password" class="text-accent hover:text-accent font-medium">找回密码</NuxtLink>
        </p>
        <p v-if="!isLogin" class="text-sm text-muted">
          已有账户？
          <button type="button" class="text-accent hover:text-accent font-medium" @click="isLogin = true">
            立即登录
          </button>
        </p>
      </div>
    </div>
  </div>
</template>
