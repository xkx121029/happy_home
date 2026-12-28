<script setup>
defineOptions({ inheritAttrs: false });

defineProps({
  modelValue: { type: [String, Number], default: '' },
  size: { type: String, default: 'md' },
  invalid: { type: Boolean, default: false },
});

defineEmits(['update:modelValue']);

const FIELD_BASE =
  'w-full rounded-lg border bg-surface text-fg placeholder:text-muted/75 transition-[border-color,box-shadow] duration-150 ease-entry focus:border-accent/70 focus:outline-none focus:ring-[3px] focus:ring-accent/15 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70';
</script>

<template>
  <input
    :value="modelValue"
    v-bind="$attrs"
    :aria-invalid="invalid || $attrs['aria-invalid'] ? 'true' : undefined"
    class="h-10 px-3 text-sm"
    :class="[
      FIELD_BASE,
      size === 'sm' ? 'h-8 rounded-md px-2.5 text-xs' : size === 'lg' ? 'h-11 px-3.5 text-base' : '',
      invalid ? 'border-danger focus:border-danger focus:ring-danger/15' : 'border-line',
    ]"
    @input="$emit('update:modelValue', $event.target.value)"
  />
</template>
