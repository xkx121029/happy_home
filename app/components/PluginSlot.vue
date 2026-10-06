<script setup>
/**
 * 插槽渲染器：把「已启用插件」贡献到某个位置的内容渲染出来。
 *
 * 用法：
 *   <PluginSlot name="postAfter" :post="post" />
 *   <PluginSlot name="commentForm" :attempt="commentAttempt" />
 *
 * 除 name 之外的属性会原样传给插件组件（如 post / attempt），
 * 这样插件不必自己去猜上下文 —— 与旧 React 版 PluginSlot 的 props 透传一致。
 *
 * 没有任何已启用插件贡献这个插槽时什么都不渲染，不留空 div。
 *
 * 贡献组件一律包 <ClientOnly>：插件大多是命令式 DOM 副作用（滚动监听、
 * querySelector、直接改 style），SSR 阶段没有 DOM，包一层从机制上消除
 * hydration mismatch。SEO 价值插件（structured-data / breadcrumbs 等）
 * 的 SSR 安全改造在批次 6 做。
 */
import { useAttrs } from 'vue';
import { getSlotContributions } from '~/plugin-system/registry';
import { usePlugins } from '~/composables/usePlugins';

const props = defineProps({
  name: { type: String, required: true },
});

const attrs = useAttrs();
const { isEnabled } = usePlugins();

const active = getSlotContributions(props.name).filter((item) => isEnabled(item.pluginId));
</script>

<template>
  <template v-for="item in active" :key="item.pluginId">
    <PluginBoundary :plugin-id="item.pluginId">
      <ClientOnly>
        <component :is="item.Component" v-bind="{ ...attrs, pluginId: item.pluginId }" />
      </ClientOnly>
    </PluginBoundary>
  </template>
</template>
