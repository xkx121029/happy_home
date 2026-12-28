<script setup>
const props = defineProps({
  post: { type: Object, default: () => ({}) },
  coverClass: { type: String, default: '' },
});

const cover = computed(
  () => props.post.coverImage || props.post.ogImage || props.post.thumbnail || ''
);

const hash = computed(() => {
  const text = String(props.post.id || props.post.title || 'happyhome');
  let value = 0;
  for (let i = 0; i < text.length; i += 1) value = (value * 31 + text.charCodeAt(i)) >>> 0;
  return value;
});

const variant = computed(() => hash.value % 4);
const motifRotate = computed(() => `${(hash.value % 45) - 22}deg`);
const initial = computed(() =>
  String(props.post.category || props.post.title || '文').trim().charAt(0).toUpperCase() || '文'
);
</script>

<template>
  <div
    class="relative aspect-[16/10] w-full overflow-hidden bg-surface-2 text-fg select-none"
    :class="coverClass"
    aria-hidden="true"
  >
    <img
      v-if="cover"
      :src="cover"
      :alt="post.title || ''"
      loading="lazy"
      decoding="async"
      class="h-full w-full object-cover transition-transform duration-500 ease-entry group-hover:scale-[1.035]"
    />

    <!-- 无封面文章：纯 CSS 变量的几何纸感封面，零额外图片请求 -->
    <div v-else class="relative h-full w-full overflow-hidden p-5 sm:p-6">
      <div class="pointer-events-none absolute inset-0 bg-gradient-to-br from-surface to-surface-2" />
      <svg
        class="pointer-events-none absolute -right-6 -top-8 h-48 w-48 text-accent/20 transition-transform duration-700 ease-entry group-hover:rotate-6"
        viewBox="0 0 200 200"
        fill="none"
        :style="{ transform: `rotate(${motifRotate})` }"
      >
        <template v-if="variant === 0">
          <circle cx="100" cy="100" r="78" stroke="currentColor" stroke-width="1.2" />
          <circle cx="100" cy="100" r="54" stroke="currentColor" stroke-width="1.2" />
          <circle cx="100" cy="100" r="30" stroke="currentColor" stroke-width="1.2" />
        </template>
        <template v-else-if="variant === 1">
          <path d="M20 160 100 40l80 120H20Z" stroke="currentColor" stroke-width="1.2" />
          <path d="M45 140 100 68l55 72H45Z" stroke="currentColor" stroke-width="1.2" />
        </template>
        <template v-else-if="variant === 2">
          <rect x="30" y="30" width="140" height="140" rx="20" stroke="currentColor" stroke-width="1.2" />
          <rect x="55" y="55" width="90" height="90" rx="14" stroke="currentColor" stroke-width="1.2" />
        </template>
        <template v-else>
          <path d="M20 65h160M20 100h160M20 135h160" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
          <circle cx="135" cy="100" r="28" fill="rgb(var(--c-accent) / 0.12)" stroke="currentColor" />
        </template>
      </svg>

      <div class="relative flex h-full flex-col justify-between">
        <div class="flex items-center justify-between">
          <span v-if="post.category" class="rounded-full border border-accent/20 bg-bg/70 px-2.5 py-0.5 text-[11px] font-medium text-accent backdrop-blur-sm">
            {{ post.category }}
          </span>
          <span class="font-mono text-[10px] tracking-widest text-muted/60">HH / {{ String(variant + 1).padStart(2, '0') }}</span>
        </div>
        <span class="text-5xl font-semibold leading-none tracking-tighter text-accent/25 transition-transform duration-500 ease-entry group-hover:-translate-y-1 sm:text-6xl">
          {{ initial }}
        </span>
      </div>
    </div>
  </div>
</template>
