<script setup>
/**
 * 评论验证码。
 *
 * 题目由后端签发，答案只存在服务端内存里，前端拿不到 —— 所以这里能做的
 * 只有「取题、收集答案、原样提交」。它不是一个前端校验，前端也校验不了。
 *
 * 两个 input 用 name 而不是受控状态：它们要跟着外层评论表单一起提交，
 * 由表单的 FormData 收集，这样插槽不必和宿主表单约定回调。
 *
 * `attempt` 由宿主表单传入，每次提交结束后自增 —— 令牌是一次性的，
 * 提交过一次（无论成功还是答错）都必须换新题，否则第二次提交必然失败。
 */
import { RefreshCw, ShieldCheck } from 'lucide-vue-next';
import { pluginsAPI } from '~/services/api';

const props = defineProps({ attempt: { type: Number, default: 0 } });

const challenge = ref(null);
const error = ref('');
const loading = ref(true);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const response = await pluginsAPI.getCaptchaChallenge();
    challenge.value = response.data;
  } catch (err) {
    challenge.value = null;
    error.value = err.message || '验证码加载失败，请点「换一题」重试';
  } finally {
    loading.value = false;
  }
}

watch(() => props.attempt, load, { immediate: true });
</script>

<template>
  <div class="mb-4">
    <label class="mb-2 flex items-center gap-1.5 text-sm font-medium text-fg">
      <ShieldCheck class="w-4 h-4 text-muted" />
      验证码
      <span class="text-danger">*</span>
    </label>

    <div class="flex flex-wrap items-center gap-2">
      <span class="rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-sm tabular-nums text-fg">
        {{ loading ? '加载中…' : challenge ? challenge.question : '—' }}
      </span>

      <!-- key 绑定 token：换题时输入框会重新挂载，上一题填的答案自动清空 -->
      <input
        :key="challenge?.token || 'pending'"
        type="text"
        name="captchaAnswer"
        inputmode="numeric"
        autocomplete="off"
        placeholder="答案"
        aria-label="验证码答案"
        :aria-invalid="Boolean(error)"
        class="w-24 rounded-lg border border-line bg-surface px-3 py-2 text-fg focus:outline-none focus:ring-2 focus:ring-accent"
      />

      <button
        type="button"
        :disabled="loading"
        class="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-muted transition-colors duration-100 hover:text-fg disabled:opacity-50"
        @click="load"
      >
        <RefreshCw class="w-3.5 h-3.5" />
        换一题
      </button>
    </div>

    <input v-if="challenge" type="hidden" name="captchaToken" :value="challenge.token" />
    <p v-if="error" class="mt-1.5 text-xs text-danger">{{ error }}</p>
  </div>
</template>
