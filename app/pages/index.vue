<script setup>
import { ArrowRight, Rss, Sparkles, FileText, FolderOpen, ArrowUpRight } from 'lucide-vue-next';
import { postsAPI, pagesAPI } from '~/services/api';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useUsedCategories } from '~/composables/useTaxonomy';
import { usePublicSeo } from '~/composables/usePublicSeo';
import { excerptFrom } from '~/lib/format';
import { normalizeTagNames } from '~/lib/navigation';
import PostCard from '~/components/PostCard.vue';
import Button from '~/components/ui/Button.vue';

definePageMeta({ layout: 'public' });

const { settings } = useSiteSettings();
const { categories } = useUsedCategories();

// 并发请求；在 SSR handler 内裁剪字段，避免把整篇正文与页面正文塞进 Nuxt payload
const [{ data: homeData }, { data: pageLinks }] = await Promise.all([
  useAsyncData(
    'home-posts',
    async () => {
      const res = await postsAPI.getPage({ page: 1, perPage: 8 });
      const items = (res?.data || [])
        .filter((post) => post.status === 'published')
        .sort((a, b) => {
          if (Boolean(a.sticky) !== Boolean(b.sticky)) return a.sticky ? -1 : 1;
          return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        })
        .map((post) => ({
          id: post.id,
          title: post.title,
          excerpt: excerptFrom(post, 150),
          category: post.category,
          author: post.author,
          sticky: post.sticky,
          createdAt: post.createdAt,
          updatedAt: post.updatedAt,
          tags: Array.isArray(post.tags) ? post.tags : normalizeTagNames(post.tags),
        }));
      return { items, total: res?.total ?? items.length };
    },
    { default: () => ({ items: [], total: 0 }) }
  ),
  useAsyncData(
    'home-pages',
    async () => {
      const res = await pagesAPI.getAll();
      return (res?.data || [])
        .filter((page) => page.status === 'published' && page.slug)
        .slice(0, 6)
        .map(({ id, title, slug }) => ({ id, title, slug }));
    },
    { default: () => [] }
  ),
]);

const featuredPost = computed(() => homeData.value.items?.[0] || null);
const gridPosts = computed(() => (homeData.value.items || []).slice(1, 7));
const totalPosts = computed(() => homeData.value.total || 0);

const siteName = computed(() => settings.value?.siteName || 'HappyHome');
const siteDescription = computed(() => settings.value?.siteDescription || '记录思考、分享知识，在喧嚣之外留一片安静表达的空间。');

usePublicSeo({
  title: computed(() => settings.value?.seo?.siteTitle || siteName.value),
  description: computed(() => settings.value?.seo?.siteDescription || siteDescription.value),
  type: 'website',
});
</script>

<template>
  <div>
    <!-- Hero：非对称编辑部构图，首屏重点直接落到内容本身 -->
    <section class="relative overflow-hidden border-b border-line bg-surface-2/45">
      <div class="pointer-events-none absolute inset-0 bg-grid-subtle opacity-60" aria-hidden="true" />
      <div class="container-public relative py-14 sm:py-20 lg:py-24">
        <div class="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          <div class="lg:col-span-7" :class="!featuredPost && 'mx-auto text-center lg:col-span-10 lg:col-start-2'">
            <div class="inline-flex items-center gap-2 rounded-full border border-line bg-surface/85 px-3 py-1 text-xs font-medium text-muted shadow-xs">
              <Sparkles class="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>内容 · 思考 · 灵感</span>
            </div>
            <h1 class="mt-6 text-balance text-4xl font-semibold leading-[1.14] tracking-tight text-fg sm:text-5xl lg:text-[3.5rem]">
              {{ siteName }}
            </h1>
            <p class="mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-lg" :class="!featuredPost && 'mx-auto'">
              {{ siteDescription }}
            </p>

            <div class="mt-8 flex flex-wrap items-center gap-3" :class="!featuredPost && 'justify-center'">
              <Button to="/posts" size="lg" :icon-right="ArrowRight">浏览全部文章</Button>
              <Button href="/feed.xml" variant="outline" size="lg" :icon-left="Rss">订阅更新</Button>
            </div>

            <div class="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted" :class="!featuredPost && 'justify-center'">
              <span class="inline-flex items-center gap-1.5">
                <FileText class="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                已发布 <strong class="font-semibold text-fg tabular-nums">{{ totalPosts }}</strong> 篇内容
              </span>
              <span v-if="categories?.length" class="inline-flex items-center gap-1.5">
                <span class="h-1 w-1 rounded-full bg-muted" />{{ categories.length }} 个主题分类
              </span>
            </div>
          </div>

          <div v-if="featuredPost" class="lg:col-span-5">
            <div class="mb-3 flex items-center justify-between px-1 text-xs">
              <span class="font-medium text-accent">精选推荐</span>
              <span class="text-muted">本周值得一读</span>
            </div>
            <PostCard :post="featuredPost" />
          </div>
        </div>
      </div>
    </section>

    <!-- 分类快捷入口 -->
    <section v-if="categories?.length" aria-label="按分类浏览" class="border-b border-line bg-bg">
      <div class="container-public flex flex-wrap items-center gap-2 py-5">
        <span class="mr-2 text-xs font-medium text-muted">探索主题</span>
        <NuxtLink
          v-for="item in categories.slice(0, 10)"
          :key="item.id"
          :to="{ path: '/posts', query: { category: item.name } }"
          class="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg transition-colors hover:border-accent/40 hover:bg-accent/8 hover:text-accent"
        >
          {{ item.name }}
        </NuxtLink>
      </div>
    </section>

    <!-- 最新文章 -->
    <section class="container-public py-14 sm:py-20">
      <div class="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="text-xs font-semibold tracking-wider text-accent">LATEST STORIES</p>
          <h2 class="mt-1.5 text-2xl font-semibold tracking-tight text-fg sm:text-3xl">最新发布</h2>
        </div>
        <Button to="/posts" variant="ghost" :icon-right="ArrowRight">查看全部</Button>
      </div>

      <div v-if="gridPosts.length" class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <PostCard v-for="post in gridPosts" :key="post.id" :post="post" />
      </div>

      <div v-else-if="!featuredPost" class="surface-card py-16 text-center">
        <FileText class="mx-auto mb-3 h-8 w-8 text-muted/50" aria-hidden="true" />
        <h3 class="text-base font-semibold text-fg">这里还没有文章</h3>
        <p class="mt-1.5 text-sm text-muted">发布第一篇文章后，它会出现在这里。</p>
      </div>
    </section>

    <!-- 独立页面：轻量文字链接而非重复大图卡片 -->
    <section v-if="pageLinks?.length" class="border-t border-line bg-surface-2/35">
      <div class="container-public py-12 sm:py-16">
        <div class="mb-6 flex items-center gap-2.5">
          <FolderOpen class="h-5 w-5 text-accent" />
          <h2 class="text-lg font-semibold text-fg">更多页面</h2>
        </div>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <NuxtLink
            v-for="page in pageLinks"
            :key="page.id"
            :to="`/page/${page.slug}`"
            class="group flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3.5 text-sm font-medium text-fg transition-colors hover:border-accent/35 hover:text-accent"
          >
            <span class="truncate">{{ page.title }}</span>
            <ArrowUpRight class="h-4 w-4 shrink-0 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden="true" />
          </NuxtLink>
        </div>
      </div>
    </section>
  </div>
</template>
