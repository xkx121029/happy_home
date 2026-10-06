<script setup>
/**
 * 阅读时长：按中文字数 + 英文词数估算全文阅读分钟数。
 */
import { Clock } from 'lucide-vue-next';
import { usePluginConfig } from '~/composables/usePlugins';
import { estimateReadingMinutes } from '~/lib/format';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);
const minutes = computed(() => estimateReadingMinutes(props.post?.content, config.wpm));
</script>

<template>
  <p v-if="minutes" class="mb-4 flex items-center gap-1.5 text-sm text-muted">
    <Clock class="w-4 h-4" />
    全文约 {{ minutes }} 分钟
  </p>
</template>
