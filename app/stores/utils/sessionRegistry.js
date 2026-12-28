/**
 * 会话级内存缓存清理登记处。
 *
 * 退出登录或切换账号时统一清空所有实体缓存，防止下一个账号在 TTL 内
 * 看到上一个账号的后台列表；清理时会同时让在途请求失效（见 createSlice）。
 */
const resetters = new Set();

export function registerSessionReset(fn) {
  resetters.add(fn);
  return () => resetters.delete(fn);
}

export function resetSessionCaches() {
  for (const fn of resetters) {
    try { fn(); } catch (error) { console.warn('清理会话缓存失败', error); }
  }
}
