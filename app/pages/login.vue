<script setup>
import { Eye, EyeOff, LogIn, UserPlus, Terminal, Info } from 'lucide-vue-next';
import { authAPI } from '~/services/api';
import { useAuth } from '~/composables/useAuth';
import { IS_DEV } from '~/lib/env';
import { isSafeInternalPath } from '~/lib/navigation';

definePageMeta({ layout: 'auth' });

const route = useRoute();
const router = useRouter();
const { login, loginWithToken } = useAuth();

const isLogin = ref(route.query.mode !== 'register');
const username = ref('');
const email = ref('');
const password = ref('');
const confirmPassword = ref('');
const showPassword = ref(false);
const error = ref('');
const notice = ref('');
const loading = ref(false);
const devLoading = ref(false);
const verificationCode = ref('');
const resendLoading = ref(false);
const countdown = ref(0);
let timerRef = null;

const sessionExpired = computed(() => route.query.reason === 'expired');
const codeButtonText = computed(() => (countdown.value > 0 ? `${countdown.value}s 后重发` : '获取验证码'));

onBeforeUnmount(() => {
  if (timerRef) clearInterval(timerRef);
});

function switchMode(value) {
  if (isLogin.value === value) return;
  isLogin.value = value;
  error.value = '';
  notice.value = '';
  confirmPassword.value = '';
  verificationCode.value = '';
}

function redirectAfterAuth(fallback = '/admin') {
  const raw = String(route.query.redirect || '');
  const target = raw && isSafeInternalPath(raw) ? raw : fallback;
  router.push(target);
}

const handleLogin = async () => {
  error.value = '';
  notice.value = '';
  if (!username.value.trim() || !password.value) {
    error.value = '请输入用户名和密码';
    return;
  }
  loading.value = true;
  try {
    await login({ username: username.value.trim(), password: password.value });
    redirectAfterAuth();
  } catch (err) {
    error.value = err.message || '登录失败，请稍后重试';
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
    error.value = err.status === 404 ? '后端未开启开发免密登录（DEV_LOGIN=1）' : err.message || '一键进入后台失败';
  } finally {
    devLoading.value = false;
  }
};

const handleGetRegisterCode = async () => {
  error.value = '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
    error.value = '请先输入有效的邮箱地址';
    return;
  }

  resendLoading.value = true;
  try {
    const result = await authAPI.sendRegisterCode({ email: email.value.trim() });
    if (result.success !== false) {
      notice.value = `验证码已发送至 ${email.value.trim()}，请查收邮箱`;
      countdown.value = 60;
      if (timerRef) clearInterval(timerRef);
      timerRef = setInterval(() => {
        countdown.value -= 1;
        if (countdown.value <= 0) {
          clearInterval(timerRef);
          timerRef = null;
          countdown.value = 0;
        }
      }, 1000);
    } else {
      error.value = result.message || '验证码发送失败';
    }
  } catch (err) {
    error.value = err.message || '发送失败，请稍后重试';
  } finally {
    resendLoading.value = false;
  }
};

const handleRegister = async () => {
  error.value = '';
  notice.value = '';
  if (!username.value.trim() || !email.value.trim() || !password.value || !confirmPassword.value || !verificationCode.value.trim()) {
    error.value = '请完整填写用户名、邮箱、密码和邮箱验证码';
    return;
  }
  if (password.value !== confirmPassword.value) {
    error.value = '两次输入的密码不一致';
    return;
  }
  if (password.value.length < 6) {
    error.value = '密码长度至少为 6 位';
    return;
  }

  loading.value = true;
  try {
    const result = await authAPI.register({
      username: username.value.trim(),
      email: email.value.trim(),
      password: password.value,
      code: verificationCode.value.trim(),
    });
    if (result.success !== false && result.token) {
      await loginWithToken(result.token);
      redirectAfterAuth('/admin');
    } else {
      error.value = result.message || '注册失败';
    }
  } catch (err) {
    error.value = err.message || '注册失败，请稍后重试';
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <div>
    <div class="mb-7">
      <p class="text-xs font-semibold tracking-wider text-accent">WELCOME TO HAPPYHOME</p>
      <h1 class="mt-2 text-2xl font-semibold tracking-tight text-fg sm:text-[28px]">
        {{ isLogin ? '欢迎回来' : '创建新账号' }}
      </h1>
      <p class="mt-1.5 text-sm text-muted">{{ isLogin ? '登录以继续管理您的站点与内容。' : '注册后即可开始您的创作之旅。' }}</p>
    </div>

    <div role="tablist" aria-label="登录或注册" class="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
      <button
        id="auth-tab-login"
        type="button"
        role="tab"
        aria-controls="auth-panel-login"
        :aria-selected="isLogin"
        class="h-9 rounded-lg text-sm font-medium transition-all duration-150"
        :class="isLogin ? 'bg-surface text-fg shadow-xs' : 'text-muted hover:text-fg'"
        @click="switchMode(true)"
      >
        登录
      </button>
      <button
        id="auth-tab-register"
        type="button"
        role="tab"
        aria-controls="auth-panel-register"
        :aria-selected="!isLogin"
        class="h-9 rounded-lg text-sm font-medium transition-all duration-150"
        :class="!isLogin ? 'bg-surface text-fg shadow-xs' : 'text-muted hover:text-fg'"
        @click="switchMode(false)"
      >
        注册
      </button>
    </div>

    <div v-if="sessionExpired" class="mb-5 flex items-start gap-2.5 rounded-xl border border-info/20 bg-info/10 px-3.5 py-3 text-xs leading-relaxed text-info" role="status">
      <Info class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />登录会话已过期，请重新登录后继续。
    </div>
    <div v-if="error" class="mb-5 rounded-xl border border-danger/20 bg-danger/10 px-3.5 py-3 text-xs leading-relaxed text-danger" role="alert">{{ error }}</div>
    <div v-if="notice" class="mb-5 rounded-xl border border-success/20 bg-success/10 px-3.5 py-3 text-xs leading-relaxed text-success" role="status">{{ notice }}</div>

    <form v-if="isLogin" id="auth-panel-login" role="tabpanel" aria-labelledby="auth-tab-login" class="space-y-4" @submit.prevent="handleLogin">
      <div>
        <label for="login-username" class="mb-1.5 block text-sm font-medium text-fg">用户名</label>
        <Input id="login-username" v-model="username" size="lg" type="text" required autocomplete="username" placeholder="输入用户名" />
      </div>

      <div>
        <div class="mb-1.5 flex items-center justify-between">
          <label for="login-password" class="text-sm font-medium text-fg">密码</label>
          <NuxtLink to="/forgot-password" class="text-xs font-medium text-accent hover:underline">忘记密码？</NuxtLink>
        </div>
        <div class="relative">
          <Input id="login-password" v-model="password" size="lg" :type="showPassword ? 'text' : 'password'" required autocomplete="current-password" placeholder="输入密码" class="pr-12" />
          <button
            type="button"
            class="absolute right-1.5 top-1/2 grid h-8 w-9 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
            :aria-label="showPassword ? '隐藏密码' : '显示密码'"
            @click="showPassword = !showPassword"
          >
            <EyeOff v-if="showPassword" class="h-4 w-4" />
            <Eye v-else class="h-4 w-4" />
          </button>
        </div>
      </div>

      <Button type="submit" size="lg" full-width :loading="loading" :icon-left="LogIn">登录</Button>

      <div v-if="IS_DEV" class="pt-3">
        <Button type="button" variant="outline" size="md" full-width :loading="devLoading" :icon-left="Terminal" class="border-dashed" @click="handleDevLogin">
          一键进入后台（开发模式）
        </Button>
      </div>
    </form>

    <form v-else id="auth-panel-register" role="tabpanel" aria-labelledby="auth-tab-register" class="space-y-4" @submit.prevent="handleRegister">
      <div>
        <label for="reg-username" class="mb-1.5 block text-sm font-medium text-fg">用户名</label>
        <Input id="reg-username" v-model="username" size="lg" type="text" required autocomplete="username" placeholder="设置用户名" />
      </div>
      <div>
        <label for="reg-email" class="mb-1.5 block text-sm font-medium text-fg">邮箱</label>
        <Input id="reg-email" v-model="email" size="lg" type="email" required autocomplete="email" placeholder="name@example.com" />
      </div>
      <div>
        <label for="reg-password" class="mb-1.5 block text-sm font-medium text-fg">密码</label>
        <div class="relative">
          <Input id="reg-password" v-model="password" size="lg" :type="showPassword ? 'text' : 'password'" required minlength="6" autocomplete="new-password" placeholder="至少 6 位字符" class="pr-12" />
          <button
            type="button"
            class="absolute right-1.5 top-1/2 grid h-8 w-9 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
            :aria-label="showPassword ? '隐藏密码' : '显示密码'"
            @click="showPassword = !showPassword"
          >
            <EyeOff v-if="showPassword" class="h-4 w-4" />
            <Eye v-else class="h-4 w-4" />
          </button>
        </div>
      </div>
      <div>
        <label for="reg-confirm" class="mb-1.5 block text-sm font-medium text-fg">确认密码</label>
        <Input id="reg-confirm" v-model="confirmPassword" size="lg" :type="showPassword ? 'text' : 'password'" required minlength="6" autocomplete="new-password" placeholder="再次输入密码" />
      </div>
      <div>
        <label for="reg-code" class="mb-1.5 block text-sm font-medium text-fg">邮箱验证码</label>
        <div class="relative">
          <Input id="reg-code" v-model="verificationCode" size="lg" type="text" required autocomplete="one-time-code" placeholder="6 位验证码" class="pr-32" />
          <button
            type="button"
            class="absolute right-1.5 top-1/2 h-8 -translate-y-1/2 rounded-md bg-surface-2 px-2.5 text-xs font-medium text-fg transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="countdown > 0 || resendLoading"
            @click="handleGetRegisterCode"
          >
            {{ resendLoading ? '发送中…' : codeButtonText }}
          </button>
        </div>
      </div>

      <Button type="submit" size="lg" full-width :loading="loading" :icon-left="UserPlus">注册并登录</Button>
    </form>

    <p class="mt-6 text-center text-xs text-muted">
      {{ isLogin ? '还没有账号？' : '已经有账号了？' }}
      <button type="button" class="ml-1 font-medium text-accent hover:underline" @click="switchMode(!isLogin)">
        {{ isLogin ? '立即注册' : '返回登录' }}
      </button>
    </p>
  </div>
</template>
