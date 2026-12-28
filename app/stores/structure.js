import { defineStore } from 'pinia';
import { menusAPI, widgetsAPI } from '~/services/api';
import { createSlice } from './utils/createSlice';
import { invalidatePublicData } from '~/lib/publicCache';

export const useStructureStore = defineStore('structure', () => {
  const menuSlice = createSlice({
    fetchAll: () => menusAPI.getAll(),
    create: (data) => menusAPI.create(data),
    update: (id, data) => menusAPI.update(id, data),
    remove: (id) => menusAPI.delete(id),
    ttl: 60_000,
    onMutate: () => invalidatePublicData('menus'),
  });

  const widgetSlice = createSlice({
    fetchAll: () => widgetsAPI.getAll(),
    create: (data) => widgetsAPI.create(data),
    update: (id, data) => widgetsAPI.update(id, data),
    remove: (id) => widgetsAPI.delete(id),
    ttl: 60_000,
    onMutate: () => invalidatePublicData('widgets'),
  });

  async function saveMenuItems(menuId, items) {
    return menuSlice.updateEntity(menuId, { items });
  }

  async function reorderWidgets(orderedIds) {
    const previous = [...widgetSlice.items.value];
    const rank = new Map(orderedIds.map((id, index) => [id, index + 1]));
    // 只调整本次排序范围内的 orderNum，不跨侧栏/页脚混排
    widgetSlice.items.value = previous.map((w) =>
      rank.has(w.id) ? { ...w, orderNum: rank.get(w.id) } : w
    );
    try {
      await widgetsAPI.reorder(orderedIds);
      await widgetSlice.refresh();
    } catch (error) {
      widgetSlice.items.value = previous;
      throw error;
    }
    invalidatePublicData('widgets');
  }

  return {
    menus: menuSlice.items,
    widgets: widgetSlice.items,
    menusLoading: menuSlice.isLoading,
    widgetsLoading: widgetSlice.isLoading,
    menusError: menuSlice.error,
    widgetsError: widgetSlice.error,
    ensureMenus: menuSlice.ensureLoaded,
    ensureWidgets: widgetSlice.ensureLoaded,
    refreshMenus: menuSlice.refresh,
    refreshWidgets: widgetSlice.refresh,
    createMenu: menuSlice.createEntity,
    updateMenu: menuSlice.updateEntity,
    deleteMenu: menuSlice.removeEntity,
    saveMenuItems,
    createWidget: widgetSlice.createEntity,
    updateWidget: widgetSlice.updateEntity,
    deleteWidget: widgetSlice.removeEntity,
    reorderWidgets,
    menusCrud: {
      ...menuSlice.crud,
      create: menuSlice.createEntity,
      update: menuSlice.updateEntity,
      delete: menuSlice.removeEntity,
    },
    widgetsCrud: {
      getAll: async () => { await widgetSlice.refresh(); return { data: widgetSlice.items.value }; },
      create: widgetSlice.createEntity,
      update: widgetSlice.updateEntity,
      delete: widgetSlice.removeEntity,
      toggleEnabled: (id, enabled) => widgetSlice.updateEntity(id, { enabled }),
      reorder: reorderWidgets,
    },
    reset: () => { menuSlice.reset(); widgetSlice.reset(); },
  };
});
