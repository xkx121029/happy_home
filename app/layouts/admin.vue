<script setup>
import { defineAsyncComponent } from 'vue';
import { useUiStore } from '~/stores/ui';
import { useNotificationsStore } from '~/stores/notifications';
import { useDialogFocus } from '~/composables/useDialogFocus';
import AdminHeader from '~/components/admin/AdminHeader.vue';
import AdminSidebar from '~/components/admin/AdminSidebar.vue';

const AdminCommandPalette = defineAsyncComponent(() => import('~/components/admin/AdminCommandPalette.vue'));

const ui = useUiStore();
const notificationsStore = useNotificationsStore();
const route = useRoute();
const mobileNavPanel = ref(null);

useDialogFocus(computed(() => ui.mobileNavOpen), mobileNavPanel, () => ui.closeMobileNav());

let mediaQuery = null;
const handleBreakpoint = () => {
  if (window.innerWidth >= 1024) ui.closeMobileNav();
};

function handleGlobalKeydown(event) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    ui.toggleCommandPalette();
  }
}

watch(() => route.fullPath, () => ui.closeMobileNav());

onMounted(() => {
  ui.initSidebarPreference();
  notificationsStore.startPolling();
  document.addEventListener('keydown', handleGlobalKeydown);
  window.addEventListener('resize', handleBreakpoint, { passive: true });
  mediaQuery = window.matchMedia('(min-width: 1024px)');
  mediaQuery.addEventListener('change', handleBreakpoint);
});

onBeforeUnmount(() => {
  notificationsStore.stopPolling();
  document.removeEventListener('keydown', handleGlobalKeydown);
  window.removeEventListener('resize', handleBreakpoint);
  mediaQuery?.removeEventListener('change', handleBreakpoint);
});
</script>

<template>
  <div class="admin-shell min-h-screen bg-bg text-fg">
    <a href="#main-content" class="skip-link">跳到主要内容</a>

    <div class="flex min-h-screen">
      <div class="hidden shrink-0 lg:block">
        <AdminSidebar :collapsed="ui.sidebarCollapsed" />
      </div>

      <div class="flex min-w-0 flex-1 flex-col">
        <AdminHeader />
        <main id="main-content" tabindex="-1" class="min-w-0 flex-1 outline-none">
          <slot />
        </main>
        <footer class="px-4 py-4 text-center text-xs text-muted/80 sm:px-8 sm:text-left">
          HappyHome 内容管理系统 · 数据更改实时同步至数据库
        </footer>
      </div>
    </div>

    <!-- 移动端抽屉：只有打开时才挂载内部导航树 -->
    <Teleport to="body">
      <Transition name="overlay-fade">
        <div v-if="ui.mobileNavOpen" class="fixed inset-0 z-drawer lg:hidden" role="dialog" aria-modal="true" aria-label="后台导航">
          <div class="absolute inset-0 bg-scrim/55 backdrop-blur-[2px]" aria-hidden="true" @click="ui.closeMobileNav()" />
          <Transition name="drawer-from-left" appear>
            <div ref="mobileNavPanel" tabindex="-1" class="relative z-10 h-full w-72 max-w-[86vw] outline-none">
              <AdminSidebar mobile @navigate="ui.closeMobileNav()" @close="ui.closeMobileNav()" />
            </div>
          </Transition>
        </div>
      </Transition>
    </Teleport>

    <AdminCommandPalette v-if="ui.commandPaletteOpen" />
  </div>
</template>
