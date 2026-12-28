<script setup>
import {
  FileText, Eye, TrendingUp, Plus, ArrowRight, RefreshCw,
  MessageSquare, Palette, Image, Clock,
} from 'lucide-vue-next';
import { analyticsAPI, postsAPI } from '~/services/api';
import { useAuth } from '~/composables/useAuth';
import { formatDate, formatNumber } from '~/lib/format';
import Button from '~/components/ui/Button.vue';
import Stat from '~/components/ui/Stat.vue';
import StatusBadge from '~/components/ui/StatusBadge.vue';

definePageMeta({ layout: 'admin' });

const { user } = useAuth();
const loading = ref(true);
const refreshing = ref(false);
const loadError = ref('');

const publishedCount = ref(0);
const draftCount = ref(0);
const recentPosts = ref([]);
const analytics = ref({ today: 0, week: 0, month: 0, total: 0, trend: 0, dailyData: [] });

const greeting = computed(() => {
  const hour = new Date().getHours();
  const prefix = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好';
  return `${prefix}，${user.value?.username || '创作者'}`;
});

async function loadDashboard() {
  loadError.value = '';
  refreshing.value = true;
  const [analyticsRes, publishedRes, draftRes, recentRes] = await Promise.all([
    analyticsAPI.getStats().catch(() => null),
    postsAPI.getPage({ page: 1, perPage: 1, status: 'published' }).catch(() => null),
    postsAPI.getPage({ page: 1, perPage: 1, status: 'draft' }).catch(() => null),
    postsAPI.getPage({ page: 1, perPage: 6, lite: 1 }).catch(() => null),
  ]);

  if (analyticsRes?.data) analytics.value = { ...analytics.value, ...analyticsRes.data };
  if (publishedRes) publishedCount.value = publishedRes.total || 0;
  if (draftRes) draftCount.value = draftRes.total || 0;
  if (recentRes) recentPosts.value = recentRes.data || [];

  if (!analyticsRes && !recentRes && !publishedRes) loadError.value = '数据加载失败，请检查网络后重试';
  loading.value = false;
  refreshing.value = false;
}

onMounted(loadDashboard);

const statCards = computed(() => [
  { label: '已发布文章', value: formatNumber(publishedCount.value), icon: FileText, tone: 'accent', hint: '公开可访问的内容' },
  { label: '草稿箱', value: formatNumber(draftCount.value), icon: Clock, tone: draftCount.value > 0 ? 'warning' : 'default', hint: '待完善的创作' },
  { label: '今日访问', value: formatNumber(analytics.value.today), icon: Eye, tone: 'default', hint: `本月累计 ${formatNumber(analytics.value.month)} 次` },
  {
    label: '近 7 天访问',
    value: formatNumber(analytics.value.week),
    icon: TrendingUp,
    tone: analytics.value.trend >= 0 ? 'success' : 'danger',
    hint: `${analytics.value.trend >= 0 ? '+' : ''}${analytics.value.trend || 0}% 较上周`,
  },
]);

const quickActions = [
  { label: '写新文章', desc: '开始一篇新的创作', to: '/admin/posts/new', icon: Plus },
  { label: '审核评论', desc: '处理访客留言', to: '/admin/comments', icon: MessageSquare },
  { label: '媒体库', desc: '管理图片与附件', to: '/admin/media', icon: Image },
  { label: '主题外观', desc: '调整站点视觉风格', to: '/admin/settings/appearance', icon: Palette },
];

const statusMeta = (status) =>
  ({ published: { label: '已发布', tone: 'success' }, future: { label: '定时发布', tone: 'info' } }[status] || { label: '草稿', tone: 'warning' });

const maxDaily = computed(() => Math.max(...(analytics.value.dailyData || []).map((d) => Number(d.count) || 0), 1));
const trendDays = computed(() => (analytics.value.dailyData || []).slice(-14));
</script>

<template>
  <div class="admin-container">
    <div class="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg sm:text-[28px]">{{ greeting }}</h1>
        <p class="mt-1.5 text-sm text-muted">这里是您网站今日的内容与访问概况。</p>
      </div>
      <Button variant="outline" size="sm" :icon-left="RefreshCw" :loading="refreshing" @click="loadDashboard">刷新数据</Button>
    </div>

    <div v-if="loadError" class="mb-6 rounded-xl border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
      {{ loadError }}
    </div>

    <LoadingState v-if="loading" type="skeleton" :skeleton-rows="4" />

    <template v-else>
      <section aria-label="关键指标" class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div v-for="card in statCards" :key="card.label" class="surface-card surface-interactive p-5">
          <Stat :label="card.label" :value="card.value" :hint="card.hint" :tone="card.tone" :icon="card.icon" />
        </div>
      </section>

      <section aria-label="快捷操作" class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <NuxtLink
          v-for="action in quickActions"
          :key="action.label"
          :to="action.to"
          class="group flex items-center gap-3 rounded-xl border border-line bg-surface p-3.5 transition-colors hover:border-accent/35 hover:bg-surface-2/40 sm:p-4"
        >
          <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent transition-colors group-hover:bg-accent group-hover:text-accent-fg">
            <component :is="action.icon" class="h-4.5 w-4.5" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-medium text-fg">{{ action.label }}</span>
            <span class="mt-0.5 block truncate text-[11px] text-muted">{{ action.desc }}</span>
          </span>
          <ArrowRight class="hidden h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent sm:block" aria-hidden="true" />
        </NuxtLink>
      </section>

      <div class="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section class="surface-card overflow-hidden" aria-labelledby="recent-posts-title">
          <div class="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 id="recent-posts-title" class="text-base font-semibold text-fg">最近文章</h2>
            <Button to="/admin/posts" variant="ghost" size="sm" :icon-right="ArrowRight">全部文章</Button>
          </div>

          <div v-if="!recentPosts.length" class="px-5 py-12 text-center">
            <FileText class="mx-auto mb-3 h-7 w-7 text-muted/50" />
            <p class="text-sm text-muted">暂无文章，写下第一篇吧</p>
            <Button to="/admin/posts/new" size="sm" class="mt-4">新建文章</Button>
          </div>

          <ul v-else class="divide-y divide-line/70">
            <li v-for="post in recentPosts" :key="post.id" class="group px-5 py-4 transition-colors hover:bg-surface-2/40">
              <div class="flex items-start justify-between gap-4">
                <div class="min-w-0 flex-1">
                  <NuxtLink :to="`/admin/posts/${post.id}/edit`" class="block truncate text-sm font-medium text-fg transition-colors group-hover:text-accent">
                    {{ post.title }}
                  </NuxtLink>
                  <p class="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span>{{ post.author || '—' }}</span><span aria-hidden="true">·</span><span>{{ post.category || '未分类' }}</span>
                    <span aria-hidden="true">·</span><time>{{ formatDate(post.createdAt, { style: 'date' }) }}</time>
                  </p>
                </div>
                <div class="flex shrink-0 items-center gap-2.5">
                  <StatusBadge :tone="statusMeta(post.status).tone">{{ statusMeta(post.status).label }}</StatusBadge>
                  <NuxtLink :to="`/admin/posts/${post.id}/edit`" class="text-xs font-medium text-accent hover:underline">编辑</NuxtLink>
                </div>
              </div>
            </li>
          </ul>
        </section>

        <section class="surface-card p-5" aria-labelledby="traffic-title">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 id="traffic-title" class="text-base font-semibold text-fg">访问趋势</h2>
              <p class="mt-1 text-xs text-muted">累计访问 {{ formatNumber(analytics.total) }} 次</p>
            </div>
            <Button to="/admin/analytics" variant="link" size="sm">详细分析</Button>
          </div>

          <div v-if="trendDays.length" class="mt-6">
            <div role="img" :aria-label="`最近 ${trendDays.length} 天访问量柱状图，峰值 ${maxDaily} 次`" class="flex h-44 items-end gap-1.5 border-b border-line pb-0 sm:gap-2">
              <div v-for="(day, index) in trendDays" :key="day.date || index" class="group flex h-full flex-1 items-end justify-center" :title="`${day.date}：${day.count} 次访问`">
                <div
                  class="w-full max-w-10 rounded-t-md transition-colors duration-150 group-hover:bg-accent"
                  :class="index === trendDays.length - 1 ? 'bg-accent' : 'bg-accent/35'"
                  :style="{ height: `${Math.max((Number(day.count) / maxDaily) * 100, 3)}%` }"
                />
              </div>
            </div>
            <div class="mt-2 flex justify-between text-[11px] text-muted tabular-nums">
              <span>{{ String(trendDays[0]?.date || '').slice(5) }}</span>
              <span>{{ String(trendDays[trendDays.length - 1]?.date || '').slice(5) }}</span>
            </div>
          </div>
          <p v-else class="py-14 text-center text-sm text-muted">发布文章后，这里会显示访问趋势</p>

          <dl class="mt-6 grid grid-cols-2 gap-3 rounded-xl bg-surface-2/60 p-3.5 text-xs">
            <div><dt class="text-muted">本周访问</dt><dd class="mt-1 text-base font-semibold text-fg tabular-nums">{{ formatNumber(analytics.week) }}</dd></div>
            <div><dt class="text-muted">本月访问</dt><dd class="mt-1 text-base font-semibold text-fg tabular-nums">{{ formatNumber(analytics.month) }}</dd></div>
          </dl>
        </section>
      </div>
    </template>
  </div>
</template>
