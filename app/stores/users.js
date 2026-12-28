import { defineStore } from 'pinia';
import { usersAPI } from '~/services/api';
import { createSlice } from './utils/createSlice';

export const useUsersStore = defineStore('users', () => {
  const slice = createSlice({
    fetchAll: () => usersAPI.getAll(),
    fetchOne: (id) => usersAPI.getById(id),
    create: (data) => usersAPI.create(data),
    update: (id, data) => usersAPI.update(id, data),
    remove: (id) => usersAPI.delete(id),
    ttl: 60_000,
  });

  return {
    users: slice.items,
    usersError: slice.error,
    usersLoading: slice.isLoading,
    ensureLoaded: slice.ensureLoaded,
    refresh: slice.refresh,
    fetchEntity: slice.fetchEntity,
    createUser: slice.createEntity,
    updateUser: slice.updateEntity,
    deleteUser: slice.removeEntity,
    usersCrud: slice.crud,
    reset: slice.reset,
  };
});
