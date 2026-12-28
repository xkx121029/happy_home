<script setup>
import { BarChart3, TrendingUp, Eye, Calendar, RefreshCw, ArrowUpRight, ArrowDownRight } from 'lucide-vue-next';
import { analyticsAPI } from '~/services/api';
import { formatNumber } from '~/lib/format';
import PageHeader from '~/components/ui/PageHeader.vue';
import Stat from '~/components/ui/Stat.vue';
import Button from '~/components/ui/Button.vue';

definePageMeta({ layout: 'admin' });

const overview = ref({ todayViews: 0, weekViews: 0, monthViews: 0, totalViews: 0, trend: 0 });
const dailyData = ref([]);
const loading = ref(true);
const refreshing = ref(false);
const loadError = ref('');

const loadAnalytics = async () => {
  loadError.value = '';
  refreshing.value = true;
  try {
    const response = await analyticsAPI.getStats();
    if (response.success !== false && response.data) {
      overview.value = {
        todayViews: response.data.today || 0,
        weekViews: response.data.week || 0,
        monthViews: response.data.month || 0,
        totalViews: response.data.total || 0,
        trend: response.data.trend || 0,
      };
      dailyData.value = response.data.dailyData || [];
    } else {
      loadError.value = response.message || '统计数据加载失败';
    }
  } catch (err) {
    loadError.value = err.message || '统计数据加载失败，请稍后重试';
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
};

onMounted(loadAnalytics);

const maxDailyViews = computed(() => Math.max(...dailyData.value.map((d) => Number(d.count) || 0), 1));
const averageDaily = computed(() => {
  if (!dailyData.value.length) return 0;
  const sum = dailyData.value.reduce((acc, item) => acc + (Number(item.count) || 0), 0);
  return Math.round(sum / dailyData.value.length);
});

const cards = computed(() => [
  { label: '今日访问', value: formatNumber(overview.value.todayViews), icon: Eye, tone: 'accent', hint: '今日页面浏览量' },
  { label: '本周访问', value: formatNumber(overview.value.weekViews), icon: TrendingUp, tone: 'default', hint: '近 7 天累计' },
  { label: '本月访问', value: formatNumber(overview.value.monthViews), icon: Calendar, tone: 'default', hint: '本月累计' },
  { label: '总访问量', value: formatNumber(overview.value.totalViews), icon: BarChart3, tone: overview.value.trend >= 0 ? 'success' : 'warning', hint: `较上周 ${overview.value.trend >= 0 ? '+' : ''}${overview.value.trend}%` },
]);

const shortDate = (value) => String(value || '').slice(5) || '—';
</script>

<template>
  <div class="admin-container">
    <PageHeader title="数据分析" description="查看网站整体访问量与每日趋势变化">
      <template #actions>
        <Button variant="outline" size="sm" :icon-left="RefreshCw" :loading="refreshing" @click="loadAnalytics">刷新统计</Button>
      </template>
    </PageHeader>

    <LoadingState v-if="loading" type="skeleton" :skeleton-rows="3" />

    <template v-else>
      <div v-if="loadError" class="mb-6 rounded-xl border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">{{ loadError }}</div>

      <section aria-label="访问指标概览" class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div v-for="card in cards" :key="card.label" class="surface-card surface-interactive p-5">
          <Stat :label="card.label" :value="card.value" :hint="card.hint" :tone="card.tone" :icon="card.icon" />
        </div>
      </section>

      <section class="surface-card mt-6 p-5 sm:p-6" aria-labelledby="daily-chart-title">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="daily-chart-title" class="text-base font-semibold text-fg">每日访问量趋势</h2>
            <p class="mt-1 text-xs text-muted">日均访问 {{ formatNumber(averageDaily) }} 次 · 单日峰值 {{ formatNumber(maxDailyViews) }} 次</p>
          </div>
          <div class="inline-flex items-center gap-1.5 text-xs font-medium" :class="overview.trend >= 0 ? 'text-success' : 'text-danger'">
            <ArrowUpRight v-if="overview.trend >= 0" class="h-4 w-4" /><ArrowDownRight v-else class="h-4 w-4" />
            <span>{{ Math.abs(overview.trend) }}% 较上周</span>
          </div>
        </div>

        <div v-if="dailyData.length" class="mt-8">
          <div class="flex h-56 items-end gap-2 sm:gap-3" role="img" :aria-label="`每日访问柱状图，共 ${dailyData.length} 天，日均 ${averageDaily} 次`">
            <div v-for="(day, index) in dailyData" :key="day.date || index" class="group flex h-full min-w-0 flex-1 flex-col justify-end" :title="`${day.date}：${day.count} 次访问`">
              <span class="mb-1.5 hidden text-center text-[10px] text-muted tabular-nums group-hover:text-accent sm:block">{{ day.count }}</span>
              <div
                class="w-full rounded-t-lg transition-colors duration-150"
                :class="index === dailyData.length - 1 ? 'bg-accent' : 'bg-accent/35 group-hover:bg-accent/70'"
                :style="{ height: `${Math.max((Number(day.count) / maxDailyViews) * 85, 3)}%` }"
              />
            </div>
          </div>
          <div class="mt-3 flex justify-between gap-2 border-t border-line pt-2 text-[11px] text-muted tabular-nums">
            <span>{{ shortDate(dailyData[0]?.date) }}</span>
            <span class="hidden sm:inline">{{ shortDate(dailyData[Math.floor(dailyData.length / 2)]?.date) }}</span>
            <span>{{ shortDate(dailyData[dailyData.length - 1]?.date) }}</span>
          </div>
        </div>

        <div v-else class="py-16 text-center text-sm text-muted">暂无访问数据。发布并分享文章后，访问量统计会逐步记录。</div>
      </section>

      <section v-if="dailyData.length" class="surface-card mt-6 overflow-hidden" aria-label="每日访问明细">
        <div class="border-b border-line px-5 py-3.5 text-sm font-semibold text-fg">每日明细</div>
        <div class="overflow-x-auto">
          <table class="admin-table">
            <thead><tr><th scope="col">日期</th><th scope="col" class="text-right">访问量</th><th scope="col">占峰值比例</th></tr></thead>
            <tbody>
              <tr v-for="day in [...dailyData].reverse()" :key="day.date">
                <td class="font-medium">{{ day.date }}</td>
                <td class="text-right tabular-nums">{{ formatNumber(day.count) }}</td>
                <td class="w-48">
                  <div class="h-1.5 w-full overflow-hidden rounded-full bg-surface-2"><div class="h-full rounded-full bg-accent" :style="{ width: `${Math.min((Number(day.count) / maxDailyViews) * 100, 100)}%` }" /></div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
