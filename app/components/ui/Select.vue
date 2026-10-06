<script setup>
/** 下拉选择，v-model 绑定选中值。 */
defineProps({
  modelValue: { type: [String, Number], default: '' },
  size: { type: String, default: 'md' },
});

const FIELD_BASE =
  'w-full bg-surface text-fg placeholder:text-muted/70 border border-line rounded-lg transition-colors duration-100 ease-entry focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent disabled:opacity-60 disabled:cursor-not-allowed aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger';

const emit = defineEmits(['update:modelValue']);

const onChange = (event) => emit('update:modelValue', event.target.value);
</script>

<template>
  <select
    :value="modelValue"
    class="appearance-none pr-8 h-9 pl-3 text-sm"
    :class="[FIELD_BASE, size === 'sm' ? 'h-8 pl-2.5 text-xs' : 'h-9 pl-3 text-sm']"
    v-bind="$attrs"
    @change="onChange"
  >
    <slot />
  </select>
</template>
