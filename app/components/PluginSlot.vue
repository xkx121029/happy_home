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
 * 大多数贡献组件包在 <ClientOnly> 内：它们是命令式 DOM 副作用（滚动监听、
 * querySelector、直接改 style），SSR 阶段没有 DOM，包一层从机制上消除
 * hydration mismatch。
 *
 * 少数无视觉输出、可安全在服务端执行的 SEO 插件（注册表标记 ssr: true，如
 * structured-data）不走 ClientOnly，通过 useHead 直接在服务端输出 <head> 内容。
 *
 * active 必须是 computed：插件列表是异步拉取的，若只在 setup 里 filter 一次，
 * 数据到达后插槽永远不会更新；插件启停开关变化也会失效。
 */
import { computed, useAttrs } from 'vue';
import { getSlotContributions } from '~/plugin-system/registry';
import { usePlugins } from '~/composables/usePlugins';

const props = defineProps({
  name: { type: String, required: true },
});

const attrs = useAttrs();
const { isEnabled } = usePlugins();

const active = computed(() =>
  getSlotContributions(props.name).filter((item) => isEnabled(item.pluginId))
);
</script>

<template>
  <template v-for="item in active" :key="item.pluginId">
    <PluginBoundary :plugin-id="item.pluginId">
      <component
        v-if="item.ssr"
        :is="item.Component"
        v-bind="{ ...attrs, pluginId: item.pluginId }"
      />
      <ClientOnly v-else>
        <component :is="item.Component" v-bind="{ ...attrs, pluginId: item.pluginId }" />
      </ClientOnly>
    </PluginBoundary>
  </template>
</template>
