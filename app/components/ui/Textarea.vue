<script setup>
/** 多行文本域，v-model 绑定。 */
defineProps({
  modelValue: { type: String, default: '' },
  rows: { type: Number, default: 4 },
});

const FIELD_BASE =
  'w-full bg-surface text-fg placeholder:text-muted/70 border border-line rounded-lg transition-colors duration-100 ease-entry focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent disabled:opacity-60 disabled:cursor-not-allowed aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger';
</script>

<template>
  <textarea
    :value="modelValue"
    :rows="rows"
    class="px-3 py-2 text-sm resize-y leading-relaxed"
    :class="FIELD_BASE"
    v-bind="$attrs"
    @input="$emit('update:modelValue', $event.target.value)"
  />
</template>
