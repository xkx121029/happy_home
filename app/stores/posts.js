import { defineStore } from 'pinia';
import { postsAPI } from '~/services/api';
import { createSlice } from './utils/createSlice';
import { invalidatePublicData } from '~/lib/publicCache';
import { normalizeTagNames } from '~/lib/navigation';

export const usePostsStore = defineStore('posts', () => {
  const slice = createSlice({
    fetchAll: () => postsAPI.getAll(),
    fetchOne: (id) => postsAPI.getById(id),
    create: (data) => postsAPI.create(data),
    update: (id, data) => postsAPI.update(id, data),
    remove: (id) => postsAPI.delete(id),
    ttl: 45_000,
    mergeCreate: (raw, payload) => ({
      ...raw,
      tags: raw?.tags ?? normalizeTagNames(payload.tags),
    }),
    mergeUpdate: (previous, raw, patch) => ({
      ...previous,
      ...patch,
      ...raw,
      tags: raw?.tags ?? patch.tags ?? previous.tags ?? [],
    }),
    onMutate: () => invalidatePublicData(['home-posts', 'posts-list', 'published-posts-index']),
  });

  return {
    posts: slice.items,
    postsError: slice.error,
    postsLoading: slice.isLoading,
    postsRefreshing: slice.isRefreshing,
    ensureLoaded: slice.ensureLoaded,
    refresh: slice.refresh,
    fetchEntity: slice.fetchEntity,
    fetchPage: (params) => postsAPI.getPage(params),
    createPost: slice.createEntity,
    updatePost: slice.updateEntity,
    deletePost: slice.removeEntity,
    patchLocal: slice.patchLocal,
    postsCrud: {
      ...slice.crud,
      create: slice.createEntity,
      update: slice.updateEntity,
      delete: slice.removeEntity,
    },
    reset: slice.reset,
  };
});
