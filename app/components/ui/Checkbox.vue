<script setup>
defineOptions({ inheritAttrs: false });

defineProps({
  modelValue: { type: Boolean, default: false },
  label: { type: String, default: '' },
  id: { type: String, default: undefined },
});

const emit = defineEmits(['update:modelValue']);
const uid = useId();
const checkboxId = computed(() => uid);
</script>

<template>
  <label v-if="label" :for="id || checkboxId" class="inline-flex min-h-8 cursor-pointer items-center gap-2.5 text-sm text-fg">
    <input
      :id="id || checkboxId"
      type="checkbox"
      :checked="modelValue"
      v-bind="$attrs"
      class="h-4 w-4 rounded border-line-strong accent-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
      @change="emit('update:modelValue', $event.target.checked)"
    />
    <span>{{ label }}</span>
  </label>
  <input
    v-else
    :id="id || undefined"
    type="checkbox"
    :checked="modelValue"
    v-bind="$attrs"
    class="h-4 w-4 rounded border-line-strong accent-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
    @change="emit('update:modelValue', $event.target.checked)"
  />
</template>
