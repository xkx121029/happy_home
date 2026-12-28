<script setup>
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  id: { type: String, default: undefined },
  label: { type: String, default: '' },
  description: { type: String, default: '' },
});

const emit = defineEmits(['update:modelValue']);
const uid = useId();
const switchId = computed(() => props.id || `switch-${uid}`);
const descId = computed(() => (props.description ? `${switchId.value}-desc` : undefined));

const toggle = () => {
  if (!props.disabled) emit('update:modelValue', !props.modelValue);
};
</script>

<template>
  <div v-if="label || description" class="flex items-start justify-between gap-4">
    <div class="min-w-0">
      <label v-if="label" :for="switchId" class="block cursor-pointer text-sm font-medium text-fg">
        {{ label }}
      </label>
      <p v-if="description" :id="descId" class="mt-0.5 text-xs text-muted">{{ description }}</p>
    </div>
    <button
      :id="switchId"
      type="button"
      role="switch"
      :aria-checked="modelValue"
      :aria-describedby="descId"
      :aria-label="label ? undefined : '开关'"
      :disabled="disabled"
      class="relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ease-entry focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50"
      :class="modelValue ? 'bg-accent' : 'bg-muted'"
      @click="toggle"
    >
      <span
        aria-hidden="true"
        class="inline-block h-5 w-5 rounded-full bg-surface shadow-sm transition-transform duration-200 ease-entry"
        :class="modelValue ? 'translate-x-[22px]' : 'translate-x-[2px]'"
      />
    </button>
  </div>

  <button
    v-else
    :id="switchId"
    type="button"
    role="switch"
    :aria-checked="modelValue"
    aria-label="切换开关"
    :disabled="disabled"
    class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ease-entry focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50"
    :class="modelValue ? 'bg-accent' : 'bg-muted'"
    @click="toggle"
  >
    <span
      aria-hidden="true"
      class="inline-block h-5 w-5 rounded-full bg-surface shadow-sm transition-transform duration-200 ease-entry"
      :class="modelValue ? 'translate-x-[22px]' : 'translate-x-[2px]'"
    />
  </button>
</template>
