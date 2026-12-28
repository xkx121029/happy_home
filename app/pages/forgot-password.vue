<script setup>
import { ArrowLeft, Send, CheckCircle, Eye, EyeOff, ShieldCheck } from 'lucide-vue-next';
import PasswordStrength from '~/components/PasswordStrength.vue';
import Button from '~/components/ui/Button.vue';
import Input from '~/components/ui/Input.vue';
import { passwordResetAPI } from '~/services/api';

definePageMeta({ layout: 'auth' });

const router = useRouter();

const step = ref(1);
const email = ref('');
const verificationCode = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const showPassword = ref(false);
const error = ref('');
const success = ref('');
const countdown = ref(0);
const busy = ref(false);
let timerRef = null;
let redirectTimer = null;

onBeforeUnmount(() => {
  if (timerRef) clearInterval(timerRef);
  if (redirectTimer) clearTimeout(redirectTimer);
});

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

function startCountdown() {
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
}

const handleSendCode = async () => {
  error.value = '';
  success.value = '';
  if (!isValidEmail(email.value.trim())) {
    error.value = '请输入有效的邮箱地址';
    return;
  }

  busy.value = true;
  try {
    const result = await passwordResetAPI.sendCode(email.value.trim());
    if (result.success !== false) {
      success.value = '验证码已发送，请查收您的邮箱';
      step.value = 2;
      startCountdown();
    } else {
      error.value = result.message || '发送失败';
    }
  } catch {
    error.value = '发送失败，请稍后重试';
  } finally {
    busy.value = false;
  }
};

const handleVerifyCode = async () => {
  error.value = '';
  success.value = '';
  if (verificationCode.value.length !== 6) {
    error.value = '请输入 6 位数字验证码';
    return;
  }

  busy.value = true;
  try {
    const result = await passwordResetAPI.verifyCode(email.value.trim(), verificationCode.value);
    if (result.success !== false) {
      step.value = 3;
      success.value = '验证码校验通过，请设置新密码';
    } else {
      error.value = result.message || '验证码不正确';
    }
  } catch (err) {
    error.value = err.message || '验证失败，请稍后重试';
  } finally {
    busy.value = false;
  }
};

const handleResetPassword = async () => {
  error.value = '';
  if (newPassword.value.length < 6) {
    error.value = '密码长度至少为 6 位';
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    error.value = '两次输入的密码不一致';
    return;
  }

  busy.value = true;
  try {
    const result = await passwordResetAPI.reset(email.value.trim(), verificationCode.value, newPassword.value);
    if (result.success !== false) {
      success.value = '密码重置成功！即将跳转到登录页…';
      step.value = 4;
      redirectTimer = setTimeout(() => router.push('/login'), 1800);
    } else {
      error.value = result.message || '重置失败';
    }
  } catch (err) {
    error.value = err.message || '重置失败，请稍后重试';
  } finally {
    busy.value = false;
  }
};

const handleResendCode = () => {
  if (countdown.value > 0 || busy.value) return;
  verificationCode.value = '';
  handleSendCode();
};

const steps = [
  { n: 1, label: '验证邮箱' },
  { n: 2, label: '输入验证码' },
  { n: 3, label: '设置新密码' },
];
</script>

<template>
  <div class="rounded-2xl border border-line bg-surface p-6 shadow-md sm:p-8">
    <NuxtLink to="/login" class="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-fg">
      <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />返回登录
    </NuxtLink>

    <h1 class="mt-5 text-2xl font-semibold tracking-tight text-fg">找回密码</h1>
    <p class="mt-1.5 text-sm text-muted">通过注册邮箱安全重置您的登录密码。</p>

    <!-- 步骤指示器 -->
    <ol class="mt-6 flex items-center gap-2" aria-label="重置进度">
      <template v-for="(item, index) in steps" :key="item.n">
        <li class="flex items-center gap-1.5 text-[11px] font-medium" :class="step >= item.n ? 'text-accent' : 'text-muted/70'" :aria-current="step === item.n ? 'step' : undefined">
          <span class="grid h-5 w-5 place-items-center rounded-full text-[10px] font-semibold" :class="step > item.n ? 'bg-accent text-accent-fg' : step === item.n ? 'bg-accent/15 text-accent' : 'bg-surface-2 text-muted'">
            {{ step > item.n ? '✓' : item.n }}
          </span>
          <span class="hidden sm:inline">{{ item.label }}</span>
        </li>
        <div v-if="index < steps.length - 1" class="h-px flex-1 bg-line" :class="step > item.n && 'bg-accent/40'" aria-hidden="true" />
      </template>
    </ol>

    <div v-if="error" class="mt-5 rounded-xl border border-danger/20 bg-danger/10 px-3.5 py-3 text-xs text-danger" role="alert">{{ error }}</div>
    <div v-if="success" class="mt-5 flex items-center gap-2 rounded-xl border border-success/20 bg-success/10 px-3.5 py-3 text-xs text-success" role="status">
      <CheckCircle class="h-3.5 w-3.5 shrink-0" />{{ success }}
    </div>

    <form v-if="step === 1" class="mt-6 space-y-4" @submit.prevent="handleSendCode">
      <div>
        <label for="reset-email" class="mb-1.5 block text-sm font-medium text-fg">注册邮箱</label>
        <Input id="reset-email" v-model="email" size="lg" type="email" required autocomplete="email" placeholder="name@example.com" />
      </div>
      <Button type="submit" size="lg" full-width :loading="busy" :icon-left="Send">发送验证码</Button>
    </form>

    <form v-else-if="step === 2" class="mt-6 space-y-4" @submit.prevent="handleVerifyCode">
      <p class="rounded-xl bg-surface-2/80 px-4 py-3 text-xs leading-relaxed text-muted">验证码已发送至 <strong class="text-fg">{{ email }}</strong></p>
      <div>
        <label for="reset-code" class="mb-1.5 block text-sm font-medium text-fg">6 位验证码</label>
        <Input
          id="reset-code"
          :model-value="verificationCode"
          size="lg"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          required
          placeholder="000000"
          class="text-center font-mono text-lg tracking-[0.35em]"
          @update:model-value="verificationCode = String($event).replace(/\D/g, '').slice(0, 6)"
        />
      </div>
      <Button type="submit" size="lg" full-width :loading="busy">验证邮箱</Button>
      <div class="flex items-center justify-between text-xs">
        <button type="button" class="text-muted hover:text-fg" @click="step = 1">更换邮箱</button>
        <button type="button" :disabled="countdown > 0 || busy" class="font-medium text-accent disabled:text-muted disabled:no-underline hover:underline" @click="handleResendCode">
          {{ countdown > 0 ? `${countdown} 秒后可重发` : '重新发送验证码' }}
        </button>
      </div>
    </form>

    <form v-else-if="step === 3" class="mt-6 space-y-4" @submit.prevent="handleResetPassword">
      <div>
        <label for="new-password" class="mb-1.5 block text-sm font-medium text-fg">新密码</label>
        <div class="relative">
          <Input id="new-password" v-model="newPassword" size="lg" :type="showPassword ? 'text' : 'password'" required minlength="6" autocomplete="new-password" placeholder="至少 6 位字符" class="pr-12" />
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
        <PasswordStrength class="mt-2" :password="newPassword" />
      </div>
      <div>
        <label for="confirm-new-password" class="mb-1.5 block text-sm font-medium text-fg">确认新密码</label>
        <Input id="confirm-new-password" v-model="confirmPassword" size="lg" :type="showPassword ? 'text' : 'password'" required minlength="6" autocomplete="new-password" placeholder="再次输入新密码" />
      </div>
      <Button type="submit" size="lg" full-width :loading="busy" :icon-left="ShieldCheck">重置密码</Button>
    </form>

    <div v-else class="mt-8 py-4 text-center">
      <div class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-success/12 text-success"><CheckCircle class="h-7 w-7" /></div>
      <Button to="/login" variant="outline" class="mt-6">立即登录</Button>
    </div>
  </div>
</template>
