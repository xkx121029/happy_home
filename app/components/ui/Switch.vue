<script setup>
/**
 * 开关。滑块位移属于「状态指示」而不是入场动效，保留是合理的 ——
 * 用户需要一个连续可读的当前位置。
 */
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  id: { type: String, default: undefined },
  label: { type: String, default: '' },
});

const emit = defineEmits(['update:modelValue']);

const toggle = () => emit('update:modelValue', !props.modelValue);
</script>

<template>
  <label v-if="label" :for="id" class="inline-flex items-center gap-2.5 text-sm text-fg cursor-pointer">
    <button
      type="button"
      :id="id"
      role="switch"
      :aria-checked="modelValue"
      :disabled="disabled"
      class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-100 ease-entry disabled:opacity-50 disabled:cursor-not-allowed"
      :class="modelValue ? 'bg-accent' : 'bg-line'"
      @click="toggle"
    >
      <span
        aria-hidden="true"
        class="inline-block h-3.5 w-3.5 rounded-full bg-surface shadow-sm transition-transform duration-100 ease-entry"
        :class="modelValue ? 'translate-x-[1.15rem]' : 'translate-x-[0.15rem]'"
      />
    </button>
    {{ label }}
  </label>
  <button
    v-else
    type="button"
    :id="id"
    role="switch"
    :aria-checked="modelValue"
    :disabled="disabled"
    class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-100 ease-entry disabled:opacity-50 disabled:cursor-not-allowed"
    :class="modelValue ? 'bg-accent' : 'bg-line'"
    @click="toggle"
  >
    <span
      aria-hidden="true"
      class="inline-block h-3.5 w-3.5 rounded-full bg-surface shadow-sm transition-transform duration-100 ease-entry"
      :class="modelValue ? 'translate-x-[1.15rem]' : 'translate-x-[0.15rem]'"
    />
  </button>
</template>
