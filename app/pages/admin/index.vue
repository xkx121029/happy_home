<script setup>
/**
 * 仪表盘。六张卡不做彩虹色：只有真正承载状态的「草稿」「用户」带色调。
 */
import { FileText, FolderOpen, Image, Users, Eye, TrendingUp } from 'lucide-vue-next';
import { analyticsAPI } from '~/services/api';
import { useAdminData } from '~/composables/useAdminData';
import { toneChip } from '~/lib/tones';

definePageMeta({ layout: 'admin' });

const { posts, pages, mediaItems, users, ensureLoaded } = useAdminData();
onMounted(() => ensureLoaded());

const analytics = ref({
  today: 0,
  week: 0,
  month: 0,
  total: 0,
  trend: 0,
  dailyData: [],
});
const loading = ref(true);

onMounted(async () => {
  try {
    const response = await analyticsAPI.getStats();
    if (response.success && response.data) analytics.value = response.data;
  } catch (error) {
    console.error('Failed to load analytics:', error);
  } finally {
    loading.value = false;
  }
});

const publishedPosts = computed(() => posts.value.filter((post) => post.status === 'published').length);
const draftPosts = computed(() => posts.value.filter((post) => post.status === 'draft').length);

const statCards = computed(() => [
  { label: '文章总数', value: posts.value.length, icon: FileText, tone: 'neutral' },
  { label: '已发布', value: publishedPosts.value, icon: FileText, tone: 'neutral' },
  { label: '草稿', value: draftPosts.value, icon: FileText, tone: 'warning' },
  { label: '页面', value: pages.value.length, icon: FolderOpen, tone: 'neutral' },
  { label: '媒体文件', value: mediaItems.value.length, icon: Image, tone: 'neutral' },
  { label: '用户', value: users.value.length, icon: Users, tone: 'info' },
]);

const recentPosts = computed(() => posts.value.slice(0, 3));

const maxCount = computed(() => Math.max(...analytics.value.dailyData.map((d) => d.count), 1));
const fmt = (n) => Number(n || 0).toLocaleString();
</script>

<template>
  <div class="p-6">
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-fg">仪表盘</h1>
      <p class="text-muted mt-1">欢迎回来！查看您网站的最新数据概览。</p>
    </div>

    <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
      <div v-for="stat in statCards" :key="stat.label" class="bg-surface rounded-xl shadow-sm border border-line p-4">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-muted">{{ stat.label }}</p>
            <p class="text-2xl font-bold text-fg mt-1">{{ stat.value }}</p>
          </div>
          <div class="w-10 h-10 rounded-lg flex items-center justify-center" :class="toneChip(stat.tone)">
            <component :is="stat.icon" class="w-5 h-5" />
          </div>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2 bg-surface rounded-xl shadow-sm border border-line p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-semibold text-fg">最近文章</h2>
          <NuxtLink to="/admin/posts" class="text-accent hover:text-accent text-sm font-medium">查看全部</NuxtLink>
        </div>

        <div class="space-y-4">
          <div
            v-for="post in recentPosts"
            :key="post.id"
            class="flex items-start gap-4 p-3 hover:bg-surface-2 rounded-lg transition-colors"
          >
            <div
              class="w-2 h-2 rounded-full mt-2"
              :class="post.status === 'published' ? 'bg-success' : 'bg-warning'"
            />
            <div class="flex-1">
              <h3 class="font-medium text-fg hover:text-accent cursor-pointer">{{ post.title }}</h3>
              <p class="text-sm text-muted mt-1">{{ post.author }} · {{ post.createdAt }} · {{ post.category }}</p>
            </div>
            <span
              class="px-2 py-1 text-xs font-medium rounded-full"
              :class="post.status === 'published' ? 'bg-success/12 text-success' : 'bg-warning/14 text-warning'"
            >
              {{ post.status === 'published' ? '已发布' : '草稿' }}
            </span>
          </div>
          <p v-if="posts.length === 0" class="text-center text-muted py-8">暂无文章</p>
        </div>
      </div>

      <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
        <div class="flex items-center gap-2 mb-4">
          <TrendingUp class="w-5 h-5 text-accent" />
          <h2 class="text-lg font-semibold text-fg">访问统计</h2>
        </div>

        <div v-if="loading" class="flex items-center justify-center h-32">
          <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-accent" />
        </div>
        <div v-else class="space-y-4">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <Eye class="w-4 h-4 text-muted" />
              <span class="text-sm text-muted">今日访问</span>
            </div>
            <span class="font-semibold text-fg">{{ fmt(analytics.today) }}</span>
          </div>

          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <TrendingUp class="w-4 h-4 text-muted" />
              <span class="text-sm text-muted">本周访问</span>
            </div>
            <span class="font-semibold text-fg">{{ fmt(analytics.week) }}</span>
          </div>

          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <FileText class="w-4 h-4 text-muted" />
              <span class="text-sm text-muted">本月访问</span>
            </div>
            <span class="font-semibold text-fg">{{ fmt(analytics.month) }}</span>
          </div>

          <div class="pt-4 border-t border-line">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs text-muted">访问趋势</span>
              <span class="text-xs" :class="analytics.trend >= 0 ? 'text-success' : 'text-danger'">
                {{ analytics.trend >= 0 ? '+' : '' }}{{ analytics.trend }}% 较上周
              </span>
            </div>
            <div class="flex items-end gap-2 h-24">
              <template v-if="analytics.dailyData.length > 0">
                <div
                  v-for="(day, index) in analytics.dailyData"
                  :key="day.date || index"
                  class="flex-1 bg-accent/60 rounded-t transition-all hover:bg-accent/70"
                  :style="{ height: `${Math.max((day.count / maxCount) * 100, 5)}%` }"
                  :title="`${day.date}: ${day.count} 次访问`"
                />
              </template>
              <template v-else>
                <div
                  v-for="index in 7"
                  :key="`placeholder-${index}`"
                  class="flex-1 bg-surface-2 rounded-t"
                  style="height: 10%"
                />
              </template>
            </div>
            <div class="flex justify-between mt-2 text-xs text-muted">
              <span>{{ analytics.dailyData.length > 0 ? analytics.dailyData[0]?.date?.slice(5) : '周一' }}</span>
              <span>{{ analytics.dailyData.length > 0 ? analytics.dailyData[6]?.date?.slice(5) : '周日' }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
