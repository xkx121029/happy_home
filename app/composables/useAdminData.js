import {
  postsAPI, pagesAPI, usersAPI, categoriesAPI, tagsAPI,
  menusAPI, widgetsAPI, mediaAPI, commentsAPI,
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

  return {
    posts, pages, users, categories, tags, menus, widgets, mediaItems, comments,
    loading, loaded,
    loadAllData,
    ensureLoaded,
  };
}
