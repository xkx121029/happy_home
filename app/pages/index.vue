<script setup>
/**
 * 前台首页（SSR）。
 *
 * 数据自取：置顶优先的最近 3 篇 + 已发布页面。旧版从 DataContext 的全量
 * 预加载里过滤（含草稿字段），这里走分页端点按需取。
 */
import { FileText, Clock, User, Calendar, ExternalLink, Pin } from 'lucide-vue-next';
import { postsAPI, pagesAPI } from '~/services/api';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { usePublicSeo } from '~/composables/usePublicSeo';

definePageMeta({ layout: 'public' });

const { settings } = useSiteSettings();

const { data: postsData } = await useAsyncData(
  'home-posts',
  () => postsAPI.getPage({ page: 1, perPage: 12 }),
  { default: () => ({ data: [] }) }
);

const recentPosts = computed(() => {
  const published = (postsData.value?.data || []).filter((post) => post.status === 'published');
  return [...published]
    .sort((a, b) => {
      if (a.sticky && !b.sticky) return -1;
      if (!a.sticky && b.sticky) return 1;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    })
    .slice(0, 3);
});

const { data: pagesData } = await useAsyncData(
  'home-pages',
  () => pagesAPI.getAll(),
  { default: () => ({ data: [] }) }
);

const publishedPages = computed(() =>
  (pagesData.value?.data || []).filter((page) => page.status === 'published')
);

const siteName = computed(() => settings.value?.siteName || 'HappyHome');
const siteDescription = computed(() => settings.value?.siteDescription || '一个功能强大、易于使用的建站平台');

usePublicSeo({
  title: computed(() => settings.value?.seo?.siteTitle || siteName.value),
  description: computed(() => settings.value?.seo?.siteDescription || siteDescription.value),
  type: 'website',
});

const features = [
  { icon: FileText, title: '内容管理', desc: '强大的富文本编辑器，支持多种内容格式，轻松创建和管理文章页面。' },
  { icon: Clock, title: '主题定制', desc: '丰富的主题选择，自定义颜色、字体和布局，打造独特的网站风格。' },
  { icon: User, title: '用户管理', desc: '完整的权限系统，支持多用户协作，灵活的角色分配。' },
];
</script>

<template>
  <div class="min-h-screen bg-bg">
    <!-- Hero Section -->
    <section class="py-20 bg-surface-2">
      <div class="max-w-6xl mx-auto px-6 text-center">
        <h1 class="text-5xl font-extrabold text-fg mb-6">
          欢迎来到 <span class="text-transparent bg-clip-text bg-accent">{{ siteName }}</span>
        </h1>
        <p class="text-xl text-muted max-w-3xl mx-auto mb-10">
          {{ siteDescription }}。
          无需编程知识，即可拥有属于自己的网络空间。
        </p>
        <div class="flex flex-col sm:flex-row items-center justify-center gap-4">
          <NuxtLink
            to="/posts"
            class="px-8 py-4 bg-accent text-accent-fg rounded-xl font-semibold hover:bg-accent-700 transition-all shadow-lg hover:shadow-xl flex items-center gap-2"
          >
            浏览文章
            <FileText class="w-5 h-5" />
          </NuxtLink>
        </div>
      </div>
    </section>

    <!-- Features -->
    <section class="py-16">
      <div class="max-w-6xl mx-auto px-6">
        <h2 class="text-3xl font-bold text-center text-fg mb-12">我们的特色</h2>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div
            v-for="feature in features"
            :key="feature.title"
            class="bg-surface rounded-2xl p-8 shadow-sm border border-line hover:shadow-md transition-shadow"
          >
            <div class="w-14 h-14 bg-accent/12 rounded-xl flex items-center justify-center mb-4">
              <component :is="feature.icon" class="w-7 h-7 text-accent" />
            </div>
            <h3 class="text-xl font-bold text-fg mb-2">{{ feature.title }}</h3>
            <p class="text-muted">{{ feature.desc }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Recent Posts -->
    <section v-if="recentPosts.length > 0" class="py-16 bg-surface">
      <div class="max-w-6xl mx-auto px-6">
        <div class="flex items-center justify-between mb-12">
          <h2 class="text-3xl font-bold text-fg">最新文章</h2>
          <NuxtLink to="/posts" class="flex items-center gap-2 text-accent hover:text-accent font-semibold">
            查看全部
            <ExternalLink class="w-4 h-4" />
          </NuxtLink>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          <article v-for="post in recentPosts" :key="post.id" class="group">
            <NuxtLink :to="`/posts/${post.id}`" class="block">
              <div class="bg-surface-2 rounded-2xl aspect-video mb-4 overflow-hidden">
                <div class="w-full h-full flex items-center justify-center text-line text-4xl">
                  <FileText class="w-16 h-16" />
                </div>
              </div>
              <div class="flex items-center gap-2 mb-2">
                <span
                  v-if="post.sticky"
                  class="px-2 py-0.5 bg-accent/12 text-accent rounded-full text-xs font-medium flex items-center gap-1"
                >
                  <Pin class="w-3 h-3" />
                  置顶
                </span>
                <span class="px-3 py-1 bg-accent/12 text-accent rounded-full text-xs font-medium">
                  {{ post.category }}
                </span>
                <span class="text-sm text-muted flex items-center gap-1">
                  <Calendar class="w-3 h-3" />
                  {{ post.createdAt }}
                </span>
              </div>
              <h3 class="text-xl font-bold text-fg mb-2 group-hover:text-accent transition-colors">
                {{ post.title }}
              </h3>
              <p class="text-muted line-clamp-2 mb-4">{{ post.excerpt }}</p>
              <div class="flex items-center gap-2">
                <div class="w-8 h-8 bg-surface-2 rounded-full flex items-center justify-center">
                  <User class="w-4 h-4 text-muted" />
                </div>
                <span class="text-sm text-muted">{{ post.author }}</span>
              </div>
            </NuxtLink>
          </article>
        </div>
      </div>
    </section>

    <!-- Pages -->
    <section v-if="publishedPages.length > 0" class="py-16 bg-surface">
      <div class="max-w-6xl mx-auto px-6">
        <div class="flex items-center justify-between mb-12">
          <h2 class="text-3xl font-bold text-fg">更多页面</h2>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          <article v-for="page in publishedPages" :key="page.id" class="group">
            <NuxtLink :to="`/page/${page.slug}`" class="block">
              <div class="bg-surface-2 rounded-2xl aspect-video mb-4 overflow-hidden flex items-center justify-center">
                <FileText class="w-16 h-16 text-line" />
              </div>
              <h3 class="text-xl font-bold text-fg mb-2 group-hover:text-accent transition-colors">
                {{ page.title }}
              </h3>
              <p class="text-muted line-clamp-2">点击查看页面内容</p>
            </NuxtLink>
          </article>
        </div>
      </div>
    </section>
  </div>
</template>
