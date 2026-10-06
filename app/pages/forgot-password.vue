<script setup>
/**
 * 忘记密码：发送验证码 → 校验验证码 → 设置新密码，三步一页。
 * （旧版曾另有一页 /reset-password，是只看 token 不改密码的伪造实现，已删。）
 */
import { Mail, Lock, ArrowLeft, Send, CheckCircle, Eye, EyeOff } from 'lucide-vue-next';
import PasswordStrength from '~/components/PasswordStrength.vue';
import { passwordResetAPI } from '~/services/api';

definePageMeta({ layout: 'auth' });

const router = useRouter();

const step = ref(1); // 1: 输入邮箱, 2: 输入验证码, 3: 设置新密码
const email = ref('');
const verificationCode = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const showPassword = ref(false);
const error = ref('');
const success = ref('');
const countdown = ref(0);
let timerRef = null;

onBeforeUnmount(() => {
  if (timerRef) clearInterval(timerRef);
});

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const handleSendCode = async () => {
  error.value = '';
  if (!email.value) {
    error.value = '请输入邮箱地址';
    return;
  }
  if (!isValidEmail(email.value)) {
    error.value = '请输入有效的邮箱地址';
    return;
  }

  try {
    const result = await passwordResetAPI.sendCode(email.value);
    if (result.success) {
      success.value = '验证码已发送到您的邮箱';
      step.value = 2;
      countdown.value = 60;

      if (timerRef) clearInterval(timerRef);
      timerRef = setInterval(() => {
        if (countdown.value <= 1) {
          clearInterval(timerRef);
          timerRef = null;
          countdown.value = 0;
          return;
        }
        countdown.value -= 1;
      }, 1000);
    } else {
      error.value = result.message;
    }
  } catch {
    error.value = '发送失败，请稍后重试';
  }
};

const handleVerifyCode = async () => {
  error.value = '';
  if (!verificationCode.value) {
    error.value = '请输入验证码';
    return;
  }
  if (verificationCode.value.length !== 6) {
    error.value = '验证码应为6位数字';
    return;
  }

  try {
    const result = await passwordResetAPI.verifyCode(email.value, verificationCode.value);
    if (result.success) step.value = 3;
    else error.value = result.message;
  } catch {
    error.value = '验证失败，请稍后重试';
  }
};

const handleResetPassword = async () => {
  error.value = '';
  if (!newPassword.value) {
    error.value = '请输入新密码';
    return;
  }
  if (newPassword.value.length < 6) {
    error.value = '密码长度至少6位';
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    error.value = '两次输入的密码不一致';
    return;
  }

  try {
    const result = await passwordResetAPI.reset(email.value, verificationCode.value, newPassword.value);
    if (result.success) {
      success.value = '密码重置成功！';
      setTimeout(() => {
        router.push('/login');
      }, 2000);
    } else {
      error.value = result.message;
    }
  } catch {
    error.value = '重置失败，请稍后重试';
  }
};

const handleResendCode = () => {
  if (countdown.value > 0) return;
  verificationCode.value = '';
  handleSendCode();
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
        <p class="text-muted mt-1">密码重置</p>
      </div>

      <NuxtLink to="/login" class="inline-flex items-center gap-2 text-sm text-muted hover:text-fg mb-6">
        <ArrowLeft class="w-4 h-4" />
        返回登录
      </NuxtLink>

      <div v-if="error" class="mb-4 p-3 bg-danger/12 text-danger rounded-lg text-sm">{{ error }}</div>
      <div v-if="success" class="mb-4 p-3 bg-success/12 text-success rounded-lg text-sm">{{ success }}</div>

      <div v-if="step === 1" class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-fg mb-2">邮箱地址</label>
          <div class="relative">
            <Mail class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              v-model="email"
              type="email"
              placeholder="请输入注册邮箱"
              class="w-full pl-10 pr-4 py-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        <button
          type="button"
          class="w-full py-3 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center justify-center gap-2"
          @click="handleSendCode"
        >
          <Send class="w-5 h-5" />
          发送验证码
        </button>
      </div>

      <div v-else-if="step === 2" class="space-y-4">
        <div class="p-4 bg-accent/12 rounded-lg">
          <p class="text-sm text-accent">
            验证码已发送至 <strong>{{ email }}</strong>
          </p>
        </div>

        <div>
          <label class="block text-sm font-medium text-fg mb-2">验证码</label>
          <input
            v-model="verificationCode"
            type="text"
            placeholder="请输入6位验证码"
            maxlength="6"
            class="w-full px-4 py-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent text-center text-lg tracking-widest"
            @input="verificationCode = verificationCode.replace(/\D/g, '').slice(0, 6)"
          />
        </div>

        <button
          type="button"
          class="w-full py-3 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors"
          @click="handleVerifyCode"
        >
          验证
        </button>

        <div class="text-center">
          <button
            type="button"
            :disabled="countdown > 0"
            class="text-sm"
            :class="countdown > 0 ? 'text-muted' : 'text-accent hover:text-accent'"
            @click="handleResendCode"
          >
            {{ countdown > 0 ? `${countdown}秒后可重新发送` : '重新发送验证码' }}
          </button>
        </div>
      </div>

      <div v-else-if="step === 3" class="space-y-4">
        <div class="p-4 bg-success/12 rounded-lg flex items-center gap-2">
          <CheckCircle class="w-5 h-5 text-success" />
          <span class="text-sm text-success">验证码验证成功</span>
        </div>

        <div>
          <label class="block text-sm font-medium text-fg mb-2">新密码</label>
          <div class="relative">
            <Lock class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              v-model="newPassword"
              :type="showPassword ? 'text' : 'password'"
              placeholder="请输入新密码"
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
          <PasswordStrength :password="newPassword" />
        </div>

        <div>
          <label class="block text-sm font-medium text-fg mb-2">确认新密码</label>
          <div class="relative">
            <Lock class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              v-model="confirmPassword"
              :type="showPassword ? 'text' : 'password'"
              placeholder="请再次输入新密码"
              class="w-full pl-10 pr-4 py-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        <button
          type="button"
          class="w-full py-3 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors"
          @click="handleResetPassword"
        >
          重置密码
        </button>
      </div>

      <div class="mt-6 text-center text-sm text-muted">
        <NuxtLink to="/login" class="text-accent hover:text-accent">返回登录</NuxtLink>
      </div>
    </div>
  </div>
</template>
