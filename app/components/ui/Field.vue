<script setup>
/**
 * 表单字段容器：标签 + 说明 + 错误提示。
 * 插槽作用域带出无障碍属性（id / aria-describedby / aria-invalid）。
 */
const props = defineProps({
  label: { type: String, default: '' },
  htmlFor: { type: String, default: undefined },
  description: { type: String, default: '' },
  error: { type: String, default: '' },
  required: { type: Boolean, default: false },
});

const describedBy = computed(() => {
  const ids = [props.description ? `${props.htmlFor}-desc` : null, props.error ? `${props.htmlFor}-err` : null].filter(
    Boolean
  );
  return ids.join(' ') || undefined;
});
</script>

<template>
  <div class="space-y-1.5">
    <label v-if="label" :for="htmlFor" class="block text-sm font-medium text-fg">
      {{ label }}
      <span v-if="required" class="ml-0.5 text-danger">*</span>
    </label>
    <p v-if="description" :id="`${htmlFor}-desc`" class="text-xs text-muted">{{ description }}</p>
    <slot
      :id="htmlFor"
      :aria-describedby="describedBy"
      :aria-invalid="Boolean(error)"
    />
    <p v-if="error" :id="`${htmlFor}-err`" class="text-xs text-danger">{{ error }}</p>
  </div>
</template>
