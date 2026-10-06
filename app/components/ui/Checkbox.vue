<script setup>
/** 复选框。传 label 时自动包一层可点击的 label。 */
defineProps({
  modelValue: { type: Boolean, default: false },
  label: { type: String, default: '' },
  id: { type: String, default: undefined },
});

const emit = defineEmits(['update:modelValue']);
</script>

<template>
  <label v-if="label" :for="id" class="inline-flex items-center gap-2 text-sm text-fg cursor-pointer">
    <input
      :id="id"
      type="checkbox"
      :checked="modelValue"
      class="w-4 h-4 rounded border-line text-accent focus:ring-2 focus:ring-accent focus:ring-offset-0"
      v-bind="$attrs"
      @change="emit('update:modelValue', $event.target.checked)"
    />
    {{ label }}
  </label>
  <input
    v-else
    type="checkbox"
    :checked="modelValue"
    class="w-4 h-4 rounded border-line text-accent focus:ring-2 focus:ring-accent focus:ring-offset-0"
    v-bind="$attrs"
    @change="emit('update:modelValue', $event.target.checked)"
  />
</template>
