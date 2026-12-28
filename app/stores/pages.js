import { defineStore } from 'pinia';
import { pagesAPI } from '~/services/api';
import { createSlice } from './utils/createSlice';
import { invalidatePublicData } from '~/lib/publicCache';

export const usePagesStore = defineStore('pages', () => {
  const slice = createSlice({
    fetchAll: () => pagesAPI.getAll(),
    fetchOne: (id) => pagesAPI.getById(id),
    create: (data) => pagesAPI.create(data),
    update: (id, data) => pagesAPI.update(id, data),
    remove: (id) => pagesAPI.delete(id),
    ttl: 45_000,
    onMutate: () => invalidatePublicData(['home-pages']),
  });

  return {
    pages: slice.items,
    pagesError: slice.error,
    pagesLoading: slice.isLoading,
    ensureLoaded: slice.ensureLoaded,
    refresh: slice.refresh,
    fetchEntity: slice.fetchEntity,
    createPage: slice.createEntity,
    updatePage: slice.updateEntity,
    deletePage: slice.removeEntity,
    pagesCrud: slice.crud,
    reset: slice.reset,
  };
});
