<script setup>
/**
 * 内容 SEO 检查（编辑器侧栏）。只报能说清后果的问题：标题会被截断、
 * 没有摘要就只能从正文截。刻意不做关键词密度打分 —— 那类数字没有可靠标准，
 * 只会把编辑引向无意义的优化。
 */
import { AlertTriangle, Check, ScanSearch } from 'lucide-vue-next';
import { usePluginConfig } from '~/composables/usePlugins';

const props = defineProps({
  title: { type: String, default: '' },
  content: { type: String, default: '' },
  excerpt: { type: String, default: '' },
  tags: { type: Array, default: () => [] },
  pluginId: String,
});

const config = usePluginConfig(props.pluginId);

const titleLimit = computed(() => Number(config.titleMax) || 60);
const minLength = computed(() => Number(config.minWords) || 300);

/** 正文的纯文本长度：去掉标签与实体，中文按字算。 */
const bodyLength = computed(() =>
  String(props.content || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&[a-z#0-9]+;/gi, '')
    .replace(/\s+/g, '').length
);

const checks = computed(() => {
  const titleLength = String(props.title || '').trim().length;
  const tagCount = (props.tags || []).length;
  const excerpt = String(props.excerpt || '').trim();
  return [
    {
      label: '文章标题',
      ok: titleLength > 0 && titleLength <= titleLimit.value,
      detail:
        titleLength === 0
          ? '还没有标题'
          : titleLength > titleLimit.value
            ? `${titleLength} 字，超过建议的 ${titleLimit.value} 字，搜索结果里会被截断`
            : `${titleLength} / ${titleLimit.value} 字`,
    },
    {
      label: '正文长度',
      ok: bodyLength.value >= minLength.value,
      detail:
        bodyLength.value >= minLength.value
          ? `${bodyLength.value} 字`
          : `${bodyLength.value} 字，少于建议的 ${minLength.value} 字`,
    },
    {
      label: '文章摘要',
      ok: !config.requireExcerpt || excerpt.length > 0,
      detail: excerpt.length
        ? `${excerpt.length} 字`
        : config.requireExcerpt
          ? '没有手写摘要，列表页与分享卡片会从正文截取'
          : '未手写，将从正文截取（当前设置允许）',
    },
    {
      label: '标签',
      ok: tagCount > 0,
      detail: tagCount > 0 ? `${tagCount} 个` : '没有标签，相关文章推荐会失效',
    },
  ];
});

const passed = computed(() => checks.value.filter((check) => check.ok).length);
</script>

<template>
  <div class="rounded-xl border border-line bg-surface p-6 shadow-sm">
    <h3 class="mb-1 flex items-center gap-2 font-semibold text-fg">
      <ScanSearch class="w-4 h-4 text-muted" />
      内容检查
      <span class="text-xs font-normal text-muted">{{ passed }} / {{ checks.length }} 项通过</span>
    </h3>
    <p class="mb-4 text-xs text-muted">只检查有明确依据的项目，不做关键词密度打分。</p>

    <ul class="space-y-2.5">
      <li v-for="check in checks" :key="check.label" class="flex gap-2 text-sm">
        <Check v-if="check.ok" class="mt-0.5 w-4 h-4 shrink-0 text-success" />
        <AlertTriangle v-else class="mt-0.5 w-4 h-4 shrink-0 text-warning" />
        <div class="min-w-0">
          <span class="font-medium text-fg">{{ check.label }}</span>
          <span class="ml-2 text-xs text-muted">{{ check.detail }}</span>
        </div>
      </li>
    </ul>
  </div>
</template>
