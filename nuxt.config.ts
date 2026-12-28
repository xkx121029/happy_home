/*
 * Nuxt 3 配置。
 *
 * 三条硬约束写在这里，改配置时别踩：
 *
 * 1. srcDir 固定为 app/。旧 React 目录 src/ 已随批次 7 删除，但 app/ 这个
 *    名字保留 —— 挪回去只会再制造一次「什么在哪」的混乱。
 *
 * 2. 混合渲染只用 routeRules，不写 definePageMeta({ ssr: false })。
 *    前者运维在部署层就能覆盖，后者编译进产物改不动。
 *
 * 3. /feed.xml 与 /sitemap.xml 必须原样代理到 Rust 后端进程，
 *    后端是这两个端点的唯一真源（backend/rust/src/main.rs 里不版本化）。
 *    Nuxt 抢走它们会直接让 RSS 与站点地图 404。
 */

const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN || 'http://localhost:3002'

/*
 * 主题引导脚本。
 *
 * 必须在首屏渲染前同步执行，否则会先闪一下默认亮色再切到暗色。
 * 从 index.html 原样搬迁，逻辑一字未改：主题偏好只存在 localStorage，
 * 服务端无从得知，所以不能改用 useHead({ htmlAttrs: { 'data-theme' } })
 * —— 那样服务端只能写死 light，反而制造 html 属性不匹配。
 *
 * 字体走系统字体栈（见 tailwind.config.js），不请求 Google Fonts。
 */
const THEME_BOOT_SCRIPT = `(function () {
  try {
    var saved = localStorage.getItem('happyhome_theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = saved || (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})()`

export default defineNuxtConfig({
  srcDir: 'app/',

  // 允许通过环境变量指定构建中间目录（沙箱批量删除护栏 / 并行构建隔离用），默认仍是 .nuxt
  buildDir: process.env.NUXT_BUILD_DIR || '.nuxt',

  // 兼容日期固定在这里：Nuxt 用它决定 Nitro 与框架的兼容行为，
  // 不写会在每次启动时提示，且未来升级框架可能悄悄改变默认值。
  compatibilityDate: '2026-09-25',

  devtools: { enabled: false },

  modules: ['@pinia/nuxt'],

  /*
   * 组件自动导入不做目录名前缀（components/ui/Input.vue 直接叫 <Input>）。
   * 名字冲突靠命名约定规避（ui/ 下的原语都是单词名且全局唯一），
   * 换来的是后台页面从 React 翻译时调用点几乎不用改写。
   */
  components: [{ path: '~/components', pathPrefix: false }],

  // 样式入口：tokens.css / base.css 与本配置同源的 app/assets/css/ 下，单一真源。
  css: ['~/assets/css/main.css'],

  /*
   * PostCSS 插件必须在这里显式声明。Nuxt 会把 postcss 选项直接交给 Vite 的
   * css.postcss；只要该项被设置过，Vite 就不再去找 postcss.config.js。
   * 结果是 @tailwind 指令原样进了产物 —— 页面能渲染，样式全丢，而且构建
   * 不报任何错（这是批次 0 实测踩过的坑，收口后 postcss.config.js 已删，
   * 这里是 PostCSS 配置的唯一入口）。
   */
  postcss: {
    plugins: {
      tailwindcss: {},
      autoprefixer: {},
    },
  },

  app: {
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      title: 'HappyHome - 建站平台',
      meta: [
        { charset: 'UTF-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1.0, viewport-fit=cover' },
        { name: 'theme-color', content: '#FAF7F2' },
        { name: 'description', content: 'HappyHome 博客内容管理系统' },
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
      script: [{ innerHTML: THEME_BOOT_SCRIPT }],
    },
  },

  runtimeConfig: {
    // 服务端专用：SSR 期间直连后端，不经 nginx 回环，也不带 origin
    backendOrigin: BACKEND_ORIGIN,
    public: {
      // 浏览器端走同源相对路径：开发由 nitro devProxy 转发，生产由 nginx 反代
      apiBase: '/api/v1',
      apiUnversioned: '/api',
    },
  },

  routeRules: {
    // 默认全程客户端渲染。公开页逐条打开 SSR —— 白名单比黑名单安全：
    // 新增后台页忘了登记也只是退化成 SPA，不会把后台内容泄进 SSR HTML。
    '/**': { ssr: false },

    '/': { ssr: true, swr: 60 },
    '/posts': { ssr: true, swr: 60 },
    '/posts/**': { ssr: true, swr: 120 },
    '/page/**': { ssr: true, swr: 300 },

    '/login': { ssr: false },
    '/forgot-password': { ssr: false },
    '/admin/**': { ssr: false },

    // 后端是 RSS 与站点地图的唯一真源
    '/feed.xml': { proxy: `${BACKEND_ORIGIN}/feed.xml` },
    '/sitemap.xml': { proxy: `${BACKEND_ORIGIN}/sitemap.xml` },
  },

  nitro: {
    // 允许通过环境变量指定产物目录（CI / 并行构建隔离用），默认仍是 .output
    output: { dir: process.env.NITRO_OUTPUT_DIR || '.output' },

    /*
     * 开发环境把 /api 转发给后端，等价于原 vite.config.js 的 server.proxy。
     *
     * target 里必须再带一次 /api：h3 在按前缀挂载 /api 时已经把该前缀从
     * event.path 上摘掉，httpxy 拿到的是摘掉之后的路径（/health）。
     * 只写 host 的话，后端会收到 /health 并回 404「接口不存在」——
     * 而且是不带 hint 的那种 404，看起来像后端路由挂了。
     * 目标带上 /api 后，httpxy 把 target 的 pathname 拼回去，路径才完整。
     */
    devProxy: {
      '/api': { target: `${BACKEND_ORIGIN}/api`, changeOrigin: true },
    },
  },
})