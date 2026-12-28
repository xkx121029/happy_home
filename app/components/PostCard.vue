<script setup>
import { ArrowUpRight, Pin } from 'lucide-vue-next';
import { excerptFrom, formatDate } from '~/lib/format';
import PostVisual from '~/components/PostVisual.vue';

const props = defineProps({
  post: { type: Object, required: true },
  featured: { type: Boolean, default: false },
});

const { settings } = useSiteSettings();
const timeZone = computed(() => settings.value?.timezone);

const summary = computed(() => (props.post.excerpt || excerptFrom(props.post, 120)).trim());
const dateLabel = computed(() => formatDate(props.post.createdAt, { style: 'date', timeZone: timeZone.value }));
const tags = computed(() => (Array.isArray(props.post.tags) ? props.post.tags.slice(0, 3) : []));
</script>

<template>
  <article
    class="group relative min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-xs surface-interactive"
    :class="featured && 'grid md:grid-cols-12'"
  >
    <div :class="featured ? 'md:col-span-6' : ''">
      <PostVisual :post="post" :class="featured && 'h-full [&>div]:h-full'" cover-class="h-full aspect-auto min-h-52" />
    </div>

    <div class="flex flex-col justify-between p-5 sm:p-6" :class="featured && 'md:col-span-6 sm:p-8'">
      <div>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
          <span v-if="post.sticky" class="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 font-medium text-accent">
            <Pin class="h-3 w-3" aria-hidden="true" />置顶
          </span>
          <NuxtLink
            v-if="post.category"
            :to="{ path: '/posts', query: { category: post.category } }"
            class="relative z-10 rounded-md font-medium text-accent transition-colors hover:bg-accent/10 hover:underline"
          >
            {{ post.category }}
          </NuxtLink>
          <time v-if="dateLabel" :datetime="String(post.createdAt || '')">{{ dateLabel }}</time>
        </div>

        <h3
          class="mt-3 text-balance font-semibold leading-snug tracking-tight text-fg transition-colors group-hover:text-accent"
          :class="featured ? 'text-2xl sm:text-[28px]' : 'text-lg sm:text-[19px]'"
        >
          <NuxtLink
            :to="`/posts/${post.id}`"
            class="after:absolute after:inset-0 after:z-[1] after:content-[''] focus:outline-none"
          >
            {{ post.title }}
          </NuxtLink>
        </h3>

        <p v-if="summary" class="mt-2.5 text-sm leading-relaxed text-muted" :class="featured ? 'line-clamp-3 sm:text-[15px]' : 'line-clamp-2'">
          {{ summary }}
        </p>
      </div>

      <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-4">
        <div class="flex min-w-0 items-center gap-2 text-xs text-muted">
          <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-2 text-[11px] font-semibold text-fg">
            {{ (post.author || '作').charAt(0).toUpperCase() }}
          </span>
          <span class="truncate">{{ post.author || '佚名' }}</span>
        </div>

        <div class="flex items-center gap-2">
          <NuxtLink
            v-for="tag in tags"
            :key="tag"
            :to="{ path: '/posts', query: { tag } }"
            class="relative z-10 hidden rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted transition-colors hover:text-accent sm:inline-block"
          >
            #{{ tag }}
          </NuxtLink>
          <ArrowUpRight class="h-4 w-4 text-muted transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden="true" />
        </div>
      </div>
    </div>
  </article>
</template>
