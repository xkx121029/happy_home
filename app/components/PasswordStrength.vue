<script setup>
/**
 * 密码强度指示器。
 *
 * 注意与后端「密码强度要求」插件的分工：这里只是创建密码时的即时提示，
 * 不是校验 —— 真正的下限（后端内置 6 位 + 插件加码）在提交时由服务端拦截。
 */
import { AlertCircle, CheckCircle, XCircle } from 'lucide-vue-next';

const props = defineProps({ password: { type: String, default: '' } });

const score = computed(() => {
  const pwd = props.password;
  if (!pwd) return 0;
  let value = 0;
  if (pwd.length >= 6) value++;
  if (pwd.length >= 8) value++;
  if (pwd.length >= 12) value++;
  if (/\d/.test(pwd)) value++;
  if (/[a-z]/.test(pwd)) value++;
  if (/[A-Z]/.test(pwd)) value++;
  if (/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd)) value++;
  return value;
});

const strength = computed(() => {
  if (score.value <= 2) return { level: 1, label: '弱' };
  if (score.value <= 4) return { level: 2, label: '中' };
  return { level: 3, label: '强' };
});

const labelClass = computed(() =>
  strength.value.level === 1 ? 'text-danger' : strength.value.level === 2 ? 'text-warning' : 'text-success'
);

const RULES = [
  { label: '至少6位', ok: (pwd) => pwd.length >= 6 },
  { label: '大小写字母', ok: (pwd) => /[a-z]/.test(pwd) && /[A-Z]/.test(pwd) },
  { label: '包含数字', ok: (pwd) => /\d/.test(pwd) },
  { label: '特殊字符', ok: (pwd) => /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd) },
];
</script>

<template>
  <div v-if="password" class="mt-2">
    <div class="flex items-center gap-2 mb-2">
      <div class="flex-1 h-2 bg-surface-2 rounded-full overflow-hidden">
        <div class="h-full bg-accent transition-colors duration-100" :style="{ width: `${(strength.level / 3) * 100}%` }" />
      </div>
      <span class="text-sm font-medium" :class="labelClass">{{ strength.label }}</span>
    </div>

    <div class="grid grid-cols-2 gap-2 text-xs text-muted">
      <div v-for="rule in RULES" :key="rule.label" class="flex items-center gap-1">
        <CheckCircle v-if="rule.ok(password)" class="w-3 h-3 text-success" />
        <XCircle v-else class="w-3 h-3 text-muted" />
        <span>{{ rule.label }}</span>
      </div>
    </div>
  </div>
</template>
