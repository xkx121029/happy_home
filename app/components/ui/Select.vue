<script setup>
import { ChevronDown } from 'lucide-vue-next';

defineOptions({ inheritAttrs: false });

defineProps({
  modelValue: { type: [String, Number, Boolean], default: '' },
  size: { type: String, default: 'md' },
  invalid: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue']);
</script>

<template>
  <div class="relative inline-block w-full">
    <select
      :value="modelValue"
      v-bind="$attrs"
      :aria-invalid="invalid ? 'true' : undefined"
      class="w-full appearance-none rounded-lg border bg-surface pl-3 pr-9 text-sm text-fg transition-[border-color,box-shadow] duration-150 ease-entry focus:border-accent/70 focus:outline-none focus:ring-[3px] focus:ring-accent/15 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70"
      :class="[
        size === 'sm' ? 'h-8 rounded-md pl-2.5 text-xs' : 'h-10',
        invalid ? 'border-danger focus:border-danger' : 'border-line',
      ]"
      @change="emit('update:modelValue', $event.target.value)"
    >
      <slot />
    </select>
    <ChevronDown
      class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
      aria-hidden="true"
    />
  </div>
</template>
