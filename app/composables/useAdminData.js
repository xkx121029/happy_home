import {
  postsAPI, pagesAPI, usersAPI, categoriesAPI, tagsAPI,
  menusAPI, widgetsAPI, mediaAPI, commentsAPI, backupsAPI,
} from '~/services/api';

/**
 * 后台实体数据（批次 6 偿还的全量预加载债务，先原样搬）。
 *
 * 30 多个后台页共享同一份列表：文章 / 页面 / 用户 / 分类 / 标签 / 菜单 /
 * 部件 / 媒体 / 评论。加载由后台布局挂载时触发一次，页面改动后调
 * loadAllData()（或各自的局部 setData）刷新。
 *
 * 已知债务：全量预加载在大站点上浪费明显，理想形态是各页按需自取
 * （useResource 已就绪），批次 6 逐页切走后删除本文件。
 */
const posts = useState('admin-posts', () => []);
const pages = useState('admin-pages', () => []);
const users = useState('admin-users', () => []);
const categories = useState('admin-categories', () => []);
const tags = useState('admin-tags', () => []);
const menus = useState('admin-menus', () => []);
const widgets = useState('admin-widgets', () => []);
const mediaItems = useState('admin-media', () => []);
const comments = useState('admin-comments', () => []);
const backups = useState('admin-backups', () => []);
const loading = useState('admin-loading', () => false);
const loaded = useState('admin-loaded', () => false);

let loadPromise = null;

export function useAdminData() {
  async function loadAllData() {
    loading.value = true;
    try {
      const [postsRes, pagesRes, usersRes, categoriesRes, tagsRes, menusRes, widgetsRes, mediaRes, commentsRes] =
        await Promise.all([
          postsAPI.getAll(),
          pagesAPI.getAll(),
          usersAPI.getAll(),
          categoriesAPI.getAll(),
          tagsAPI.getAll(),
          menusAPI.getAll(),
          widgetsAPI.getAll(),
          mediaAPI.getAll(),
          commentsAPI.getAll(),
        ]);

      posts.value = postsRes.data || [];
      pages.value = pagesRes.data || [];
      users.value = usersRes.data || [];
      categories.value = categoriesRes.data || [];
      tags.value = tagsRes.data || [];
      menus.value = menusRes.data || [];
      widgets.value = widgetsRes.data || [];
      mediaItems.value = mediaRes.data || [];
      comments.value = commentsRes.data || [];
      loaded.value = true;
    } finally {
      loading.value = false;
    }
  }

  /** 只加载一次；并发调用共享同一个 Promise。 */
  function ensureLoaded() {
    if (loaded.value) return Promise.resolve();
    if (!loadPromise) {
      loadPromise = loadAllData().finally(() => {
        loadPromise = null;
      });
    }
    return loadPromise;
  }

  // ---------------------------------------------------------------- CRUD 工厂
  // 与旧 DataContext 的语义一致：create 前插、update 原位替换、delete 过滤删除。
  const listRef = {
    posts, pages, users, categories, tags, menus, widgets, mediaItems, comments,
  };

  function crud(api, key) {
    const list = listRef[key];
    return {
      getAll: async (params) => {
        const response = await api.getAll(params);
        list.value = response.data || [];
        return response;
      },
      create: async (data) => {
        const response = await api.create(data);
        list.value = [response.data, ...list.value];
        return response;
      },
      update: async (id, data) => {
        const response = await api.update(id, data);
        list.value = list.value.map((item) => (item.id === id ? response.data : item));
        return response;
      },
      delete: async (id) => {
        const response = await api.delete(id);
        list.value = list.value.filter((item) => item.id !== id);
        return response;
      },
    };
  }

  const postsCrud = crud(postsAPI, 'posts');
  const pagesCrud = crud(pagesAPI, 'pages');
  const categoriesCrud = crud(categoriesAPI, 'categories');
  const tagsCrud = crud(tagsAPI, 'tags');
  const usersCrud = crud(usersAPI, 'users');

  // 无通用 CRUD 的实体单独补
  const mediaCrud = {
    getAll: async () => {
      const response = await mediaAPI.getAll();
      mediaItems.value = response.data || [];
      return response;
    },
    create: async (data) => {
      const response = await mediaAPI.create(data);
      mediaItems.value = [response.data, ...mediaItems.value];
      return response;
    },
    delete: async (id) => {
      const response = await mediaAPI.delete(id);
      mediaItems.value = mediaItems.value.filter((item) => item.id !== id);
      return response;
    },
  };

  const commentsCrud = {
    getAll: async (params) => {
      const response = await commentsAPI.getAll(params);
      comments.value = response.data || [];
      return response;
    },
    create: async (data) => {
      const response = await commentsAPI.create(data);
      comments.value = [response.data, ...comments.value];
      return response;
    },
    updateStatus: async (id, status) => {
      const response = await commentsAPI.updateStatus(id, status);
      comments.value = comments.value.map((item) => (item.id === id ? response.data : item));
      return response;
    },
    delete: async (id) => {
      const response = await commentsAPI.delete(id);
      comments.value = comments.value.filter((item) => item.id !== id);
      return response;
    },
  };

  const menusCrud = {
    getAll: async () => {
      const response = await menusAPI.getAll();
      menus.value = response.data || [];
      return response;
    },
    create: async (data) => {
      const response = await menusAPI.create(data);
      menus.value = [response.data, ...menus.value];
      return response;
    },
    update: async (id, data) => {
      const response = await menusAPI.update(id, data);
      menus.value = menus.value.map((item) => (item.id === id ? response.data : item));
      return response;
    },
    delete: async (id) => {
      const response = await menusAPI.delete(id);
      menus.value = menus.value.filter((item) => item.id !== id);
      return response;
    },
  };

  const widgetsCrud = {
    getAll: async () => {
      const response = await widgetsAPI.getAll();
      widgets.value = response.data || [];
      return response;
    },
    update: async (id, data) => {
      const response = await widgetsAPI.update(id, data);
      widgets.value = widgets.value.map((item) => (item.id === id ? response.data : item));
      return response;
    },
    create: async (data) => {
      const response = await widgetsAPI.create(data);
      widgets.value = [response.data, ...widgets.value];
      return response;
    },
    delete: async (id) => {
      const response = await widgetsAPI.delete(id);
      widgets.value = widgets.value.filter((item) => item.id !== id);
      return response;
    },
    reorder: async (orderedIds) => {
      await widgetsAPI.reorder(orderedIds);
      await widgetsCrud.getAll();
    },
  };

  /** 备份列表来自后端目录扫描，单独拉取。 */
  async function loadBackups() {
    const response = await backupsAPI.getAll();
    backups.value = response.data || [];
    return response;
  }

  return {
    posts, pages, users, categories, tags, menus, widgets, mediaItems, comments, backups,
    loading, loaded,
    loadAllData,
    ensureLoaded,
    loadBackups,
    postsCrud, pagesCrud, categoriesCrud, tagsCrud, usersCrud,
    mediaCrud, commentsCrud, menusCrud, widgetsCrud,
  };
}
