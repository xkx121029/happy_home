<script setup>
const props = defineProps({
  label: { type: String, default: '' },
  htmlFor: { type: String, default: undefined },
  description: { type: String, default: '' },
  error: { type: String, default: '' },
  required: { type: Boolean, default: false },
});

const uid = useId();
const fieldId = computed(() => props.htmlFor || `field-${uid}`);

const describedBy = computed(() => {
  const ids = [
    props.description ? `${fieldId.value}-desc` : null,
    props.error ? `${fieldId.value}-err` : null,
  ].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
});
</script>

<template>
  <div class="space-y-1.5">
    <label v-if="label" :for="fieldId" class="block text-sm font-medium text-fg">
      {{ label }}
      <span v-if="required" class="ml-0.5 text-danger" aria-hidden="true">*</span>
      <span v-if="required" class="sr-only">（必填）</span>
    </label>
    <slot
      :id="fieldId"
      :aria-describedby="describedBy"
      :aria-invalid="error ? true : undefined"
    />
    <p v-if="description" :id="`${fieldId}-desc`" class="text-xs text-muted">{{ description }}</p>
    <p v-if="error" :id="`${fieldId}-err`" class="text-xs font-medium text-danger">{{ error }}</p>
  </div>
</template>
