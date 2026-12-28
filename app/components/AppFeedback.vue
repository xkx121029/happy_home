<script setup>
import { storeToRefs } from 'pinia';
import { useUiStore } from '~/stores/ui';
import Modal from '~/components/Modal.vue';
import Toast from '~/components/Toast.vue';

const ui = useUiStore();
const { modalConfig, isModalOpen, toasts } = storeToRefs(ui);
</script>

<template>
  <Modal
    :is-open="isModalOpen"
    :title="modalConfig.title"
    :message="modalConfig.message"
    :type="modalConfig.type"
    :confirm-text="modalConfig.confirmText"
    :cancel-text="modalConfig.cancelText"
    :show-cancel="modalConfig.showCancel"
    :on-confirm="ui.submitModal"
    @close="ui.closeModal"
  />

  <Teleport to="body">
    <div
      v-if="toasts.length"
      class="pointer-events-none fixed bottom-4 right-4 z-toast flex w-[calc(100vw-2rem)] flex-col gap-2 sm:bottom-6 sm:right-6 sm:w-96"
      aria-live="polite"
      aria-relevant="additions text"
    >
      <TransitionGroup name="toast">
        <Toast
          v-for="item in toasts"
          :key="item.id"
          :message="item.message"
          :type="item.type"
          :duration="item.duration"
          @close="ui.dismissToast(item.id)"
        />
      </TransitionGroup>
    </div>
  </Teleport>
</template>
