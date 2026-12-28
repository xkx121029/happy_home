<script setup>
import { WifiOff } from 'lucide-vue-next';
import { useNetwork } from '~/composables/useNetwork';

const { isOnline } = useNetwork();
</script>

<template>
  <Transition name="overlay-fade">
    <div
      v-if="!isOnline"
      class="hh-no-print fixed left-1/2 top-3 z-[95] flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 items-center gap-2.5 rounded-xl border border-warning/30 bg-surface px-4 py-2.5 text-sm text-fg shadow-lg"
      role="status"
    >
      <WifiOff class="h-4 w-4 shrink-0 text-warning" />
      <span>网络连接已断开，暂时无法加载或提交数据。</span>
    </div>
  </Transition>
</template>
