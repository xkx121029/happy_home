<script setup>
defineOptions({ inheritAttrs: false });

defineProps({
  modelValue: { type: String, default: '' },
  rows: { type: Number, default: 4 },
  invalid: { type: Boolean, default: false },
});

defineEmits(['update:modelValue']);

const FIELD_BASE =
  'w-full rounded-lg border bg-surface text-fg placeholder:text-muted/75 leading-relaxed transition-[border-color,box-shadow] duration-150 ease-entry focus:border-accent/70 focus:outline-none focus:ring-[3px] focus:ring-accent/15 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70';
</script>

<template>
  <textarea
    :value="modelValue"
    :rows="rows"
    v-bind="$attrs"
    :aria-invalid="invalid || $attrs['aria-invalid'] ? 'true' : undefined"
    class="resize-y px-3 py-2.5 text-sm"
    :class="[FIELD_BASE, invalid ? 'border-danger focus:border-danger focus:ring-danger/15' : 'border-line']"
    @input="$emit('update:modelValue', $event.target.value)"
  />
</template>
