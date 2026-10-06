/**
 * 后台鉴权守卫（替代旧 routes/guards.jsx 的 RequireAuth）。
 *
 * 只看 isAuthenticated —— 它来自 /auth/me 对 token 的真实校验。
 * 旧 PrivateRoute 还额外信任 localStorage 的 isLoggedIn 标记：
 * 只要那个键是 'true'，即使 token 已失效也照样放行，随后每个请求都 403，
 * 是最隐蔽的一处鉴权漏洞。auth.client.js 在应用装配时已经清理该键。
 *
 * 角色（RequireRole）继续用页面级判断 —— 后端才是真正的权限边界，
 * 前端守卫只是不给无权用户展示入口。
 */
export default defineNuxtRouteMiddleware((to) => {
  if (!to.path.startsWith('/admin')) return;

  // /admin/** 全部 ssr:false，这里只在客户端跑
  const { isAuthenticated, initializing } = useAuth();

  if (initializing.value) return; // 引导插件已 await 校验，正常不会出现

  if (!isAuthenticated.value) {
    // 未登录应去登录页并记住来路，而不是跳到一个没有出口的 /unauthorized
    return navigateTo({ path: '/login', query: { redirect: to.fullPath } }, { replace: true });
  }
});
