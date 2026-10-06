<script setup>
/**
 * 数据分析。
 *
 * 顺手修掉旧版的一个渲染 bug：旧代码把 dailyData 的每一项（{date,count} 对象）
 * 当成数值用在柱高计算里，除出来是 NaN，柱子全部没有高度。
 */
import {
  BarChart3, TrendingUp, Eye, Calendar, ArrowUpRight, ArrowDownRight,
} from 'lucide-vue-next';
import { analyticsAPI } from '~/services/api';

definePageMeta({ layout: 'admin' });

const data = ref({
  overview: { todayViews: 0, weekViews: 0, monthViews: 0, totalViews: 0, trend: 0 },
  dailyData: [],
});
const loading = ref(true);

const loadAnalytics = async () => {
  try {
    const response = await analyticsAPI.getStats();
    if (response.success && response.data) {
      data.value = {
        overview: {
          todayViews: response.data.today,
          weekViews: response.data.week,
          monthViews: response.data.month,
          totalViews: response.data.total,
          trend: response.data.trend,
        },
        dailyData: response.data.dailyData || [],
      };
    }
  } catch (error) {
    console.error('Failed to load analytics:', error);
  } finally {
    loading.value = false;
  }
};

onMounted(loadAnalytics);

const maxDailyViews = computed(() =>
  data.value.dailyData.length > 0 ? Math.max(...data.value.dailyData.map((d) => d.count), 1) : 1
);

const cards = computed(() => [
  { label: '今日访问', value: data.value.overview.todayViews, icon: Eye, bg: 'bg-accent/12', text: 'text-accent' },
  { label: '本周访问', value: data.value.overview.weekViews, icon: TrendingUp, bg: 'bg-success/12', text: 'text-success' },
  { label: '本月访问', value: data.value.overview.monthViews, icon: Calendar, bg: 'bg-info/12', text: 'text-info' },
  { label: '总访问量', value: data.value.overview.totalViews, icon: BarChart3, bg: 'bg-warning/14', text: 'text-warning' },
]);

const fmt = (n) => Number(n || 0).toLocaleString();
</script>

<template>
  <div class="p-6">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-bold text-fg">数据分析</h1>
        <p class="text-muted mt-1">查看网站访问统计</p>
      </div>
    </div>

    <div v-if="loading" class="p-6 flex items-center justify-center">
      <div class="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
    </div>

    <template v-else>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div v-for="card in cards" :key="card.label" class="bg-surface rounded-xl shadow-md p-4">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm text-muted">{{ card.label }}</p>
              <p class="text-2xl font-bold text-fg mt-1">{{ fmt(card.value) }}</p>
            </div>
            <div class="w-12 h-12 rounded-lg flex items-center justify-center" :class="card.bg">
              <component :is="card.icon" class="w-6 h-6" :class="card.text" />
            </div>
          </div>
          <div
            v-if="card.label === '总访问量'"
            class="flex items-center gap-1 mt-3 text-sm"
            :class="data.overview.trend >= 0 ? 'text-success' : 'text-danger'"
          >
            <ArrowUpRight v-if="data.overview.trend >= 0" class="w-4 h-4" />
            <ArrowDownRight v-else class="w-4 h-4" />
            <span>{{ Math.abs(data.overview.trend) }}% 较上周</span>
          </div>
        </div>
      </div>

      <div class="bg-surface rounded-xl shadow-md p-6 mb-6">
        <h3 class="font-semibold text-fg mb-6">每日访问量趋势</h3>
        <div class="flex items-end gap-2 h-48">
          <div v-for="(day, index) in data.dailyData" :key="index" class="flex-1 flex flex-col items-center gap-2">
            <div
              class="w-full bg-accent/60 rounded-t transition-all hover:bg-accent/70"
              :style="{ height: `${Math.max((day.count / maxDailyViews) * 100, 5)}%` }"
              :title="`${day.count} 次访问`"
            />
            <span class="text-xs text-muted">{{ index + 1 }}</span>
          </div>
        </div>
      </div>

      <div v-if="data.dailyData.length === 0" class="bg-surface rounded-xl shadow-md p-6 text-center">
        <p class="text-muted">暂无访问数据。发布文章后，访问统计将开始记录。</p>
      </div>
    </template>
  </div>
</template>
