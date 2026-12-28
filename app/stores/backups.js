import { defineStore } from 'pinia';
import { backupsAPI } from '~/services/api';
import { createSlice } from './utils/createSlice';

export const useBackupsStore = defineStore('backups', () => {
  const slice = createSlice({
    fetchAll: () => backupsAPI.getAll(),
    create: (data) => backupsAPI.create(data || {}),
    remove: (id) => backupsAPI.delete(id),
    ttl: 20_000,
  });

  return {
    backups: slice.items,
    backupsLoading: slice.isLoading,
    backupsError: slice.error,
    ensureLoaded: slice.ensureLoaded,
    loadBackups: slice.refresh,
    createBackup: slice.createEntity,
    deleteBackup: slice.removeEntity,
    restoreBackup: (id) => backupsAPI.restore(id),
    reset: slice.reset,
  };
});
