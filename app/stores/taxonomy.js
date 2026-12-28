import { defineStore } from 'pinia';
import { categoriesAPI, tagsAPI } from '~/services/api';
import { createSlice } from './utils/createSlice';
import { invalidatePublicData } from '~/lib/publicCache';

export const useTaxonomyStore = defineStore('taxonomy', () => {
  const invalidateTaxonomy = () =>
    invalidatePublicData(['categories', 'categories-used', 'tags', 'posts-list']);

  const categorySlice = createSlice({
    fetchAll: () => categoriesAPI.getAll(),
    create: (data) => categoriesAPI.create(data),
    update: (id, data) => categoriesAPI.update(id, data),
    remove: (id) => categoriesAPI.delete(id),
    ttl: 60_000,
    onMutate: invalidateTaxonomy,
  });

  const tagSlice = createSlice({
    fetchAll: () => tagsAPI.getAll(),
    create: (data) => tagsAPI.create(data),
    update: (id, data) => tagsAPI.update(id, data),
    remove: (id) => tagsAPI.delete(id),
    ttl: 60_000,
    onMutate: invalidateTaxonomy,
  });

  return {
    categories: categorySlice.items,
    tags: tagSlice.items,
    categoriesLoading: categorySlice.isLoading,
    tagsLoading: tagSlice.isLoading,
    categoriesError: categorySlice.error,
    tagsError: tagSlice.error,
    ensureCategories: categorySlice.ensureLoaded,
    ensureTags: tagSlice.ensureLoaded,
    refreshCategories: categorySlice.refresh,
    refreshTags: tagSlice.refresh,
    createCategory: categorySlice.createEntity,
    updateCategory: categorySlice.updateEntity,
    deleteCategory: categorySlice.removeEntity,
    createTag: tagSlice.createEntity,
    updateTag: tagSlice.updateEntity,
    deleteTag: tagSlice.removeEntity,
    categoriesCrud: categorySlice.crud,
    tagsCrud: tagSlice.crud,
    reset: () => { categorySlice.reset(); tagSlice.reset(); },
  };
});
