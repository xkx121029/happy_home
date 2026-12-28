import { defineStore } from 'pinia';
import { mediaAPI } from '~/services/api';
import { createSlice } from './utils/createSlice';

export const useMediaStore = defineStore('media', () => {
  const slice = createSlice({
    fetchAll: () => mediaAPI.getAll(),
    create: (data) => mediaAPI.create(data),
    remove: (id) => mediaAPI.delete(id),
    ttl: 45_000,
  });

  return {
    mediaItems: slice.items,
    mediaError: slice.error,
    mediaLoading: slice.isLoading,
    ensureLoaded: slice.ensureLoaded,
    refresh: slice.refresh,
    createMedia: slice.createEntity,
    deleteMedia: slice.removeEntity,
    mediaCrud: {
      getAll: slice.crud.getAll,
      create: slice.createEntity,
      delete: slice.removeEntity,
    },
    reset: slice.reset,
  };
});
