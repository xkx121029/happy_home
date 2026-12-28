import { defineStore } from 'pinia';
import { commentsAPI } from '~/services/api';
import { createSlice } from './utils/createSlice';
import { invalidatePublicData } from '~/lib/publicCache';

export const useCommentsStore = defineStore('comments', () => {
  const slice = createSlice({
    fetchAll: (params) => commentsAPI.getAll(params),
    create: (data) => commentsAPI.create(data),
    remove: (id) => commentsAPI.delete(id),
    ttl: 30_000,
    mergeDelete: (list, id) => list.filter((item) => item.id !== id && item.parentId !== id),
    onMutate: () => invalidatePublicData('recent-comments'),
  });

  async function updateStatus(id, status) {
    const previous = slice.items.value.find((item) => item.id === id);
    slice.patchLocal(id, { status });
    try {
      const response = await commentsAPI.updateStatus(id, status);
      const updated = response?.data || { ...previous, status };
      slice.patchLocal(id, updated);
      return updated;
    } catch (error) {
      if (previous) slice.patchLocal(id, previous);
      throw error;
    }
  }

  return {
    comments: slice.items,
    commentsError: slice.error,
    commentsLoading: slice.isLoading,
    ensureLoaded: slice.ensureLoaded,
    refresh: slice.refresh,
    createComment: slice.createEntity,
    updateStatus,
    deleteComment: slice.removeEntity,
    commentsCrud: {
      getAll: slice.crud.getAll,
      create: slice.createEntity,
      updateStatus,
      delete: slice.removeEntity,
    },
    reset: slice.reset,
  };
});
