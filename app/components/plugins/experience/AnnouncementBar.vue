<script setup>
/**
 * 站点公告条。关掉状态按公告原文比对：改了文案，之前关过的访客会重新看到。
 * 初值给 true 是为了首屏不闪一下 —— 挂载后立刻按存储校正。
 */
import { Megaphone, X } from 'lucide-vue-next';
import { usePluginConfig } from '~/composables/usePlugins';
import { STORAGE_KEYS, readRaw, writeRaw } from '~/lib/storage';
import { toneChip } from '~/lib/tones';

const props = defineProps({ pluginId: String });

const config = usePluginConfig(props.pluginId);

// SSR 直接输出公告，避免首屏隐藏后挂载再弹出造成布局偏移（CLS）
const dismissed = ref(false);

onMounted(() => {
  if (!config.text) return;
  dismissed.value = readRaw(STORAGE_KEYS.announcementDismissed) === config.text;
});

const close = () => {
  dismissed.value = true;
  if (config.dismissible) writeRaw(STORAGE_KEYS.announcementDismissed, config.text);
};

const toneClass = computed(() => toneChip(config.tone));
</script>

<template>
  <div v-if="config.text && !dismissed" class="border-b border-line" :class="toneClass">
    <div class="mx-auto flex max-w-6xl items-center gap-3 px-6 py-2.5">
      <Megaphone class="w-4 h-4 shrink-0" />
      <p class="min-w-0 flex-1 text-sm">{{ config.text }}</p>
      <NuxtLink
        v-if="config.link"
        :to="config.link"
        class="shrink-0 text-sm font-medium underline underline-offset-2"
      >
        {{ config.linkLabel || '了解详情' }}
      </NuxtLink>
      <button
        v-if="config.dismissible"
        type="button"
        aria-label="关闭公告"
        class="shrink-0 rounded p-1 transition-colors duration-100 hover:bg-black/5"
        @click="close"
      >
        <X class="w-4 h-4" />
      </button>
    </div>
  </div>
</template>
