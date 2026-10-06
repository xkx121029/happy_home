import js from '@eslint/js'
import globals from 'globals'
import pluginVue from 'eslint-plugin-vue'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'

/**
 * Nuxt / Vue 的自动导入 API。
 *
 * 这些标识符在源码里没有 import，是 Nitro / Vite 在构建期注入的。不登记的话
 * `no-undef` 会把每一个 useHead / ref 都报成错误 —— 而直接关掉 no-undef 又
 * 会让真正的拼写错误（fooBar() 这种）一起溜过去，所以选择显式登记。
 * 用到表里没有的 Nuxt API 时，把名字补在这里，不要改规则。
 */
const NUXT_GLOBALS = Object.fromEntries(
  [
    // 路由与页面
    'definePageMeta', 'defineNuxtRouteMiddleware', 'addRouteMiddleware', 'navigateTo',
    'abortNavigation', 'useRoute', 'useRouter', 'useLink',
    // 头部与 SEO
    'useHead', 'useHeadSafe', 'useSeoMeta', 'useServerSeoMeta', 'useServerHead',
    // 配置与运行时
    'defineNuxtConfig', 'defineNuxtPlugin', 'defineNuxtComponent', 'useRuntimeConfig',
    'useAppConfig', 'useNuxtApp', 'useState', 'useCookie', 'useRequestHeaders',
    'useRequestURL', 'useRequestEvent', 'usePreviewMode',
    // 数据获取与错误
    'useAsyncData', 'useLazyAsyncData', 'useFetch', 'useLazyFetch', '$fetch',
    'refreshNuxtData', 'clearNuxtData', 'callOnce', 'createError', 'showError',
    'clearError', 'setResponseStatus', 'useError', 'useLoadingIndicator',
    // Vue 组合式 API 与生命周期
    'ref', 'shallowRef', 'computed', 'reactive', 'readonly', 'watch', 'watchEffect',
    'watchPostEffect', 'watchSyncEffect', 'toRef', 'toRefs', 'toValue', 'unref',
    'isRef', 'nextTick', 'provide', 'inject', 'h', 'getCurrentInstance', 'useId',
    'onMounted', 'onBeforeMount', 'onUnmounted', 'onBeforeUnmount', 'onUpdated',
    'onBeforeUpdate', 'onActivated', 'onDeactivated', 'onErrorCaptured', 'onPrehydrate',
    // SFC 编译宏
    'defineProps', 'defineEmits', 'defineExpose', 'defineModel', 'defineSlots',
    'withDefaults', 'useSlots', 'useAttrs',
    // Pinia
    'defineStore', 'storeToRefs', 'acceptHMRUpdate',
    // 项目 composables（app/composables/ 自动导入，与框架 API 同一机制）
    'useSiteSettings', 'usePlugins', 'usePluginConfig', 'useAuth', 'useSanitize',
    'useMenus', 'useWidgets', 'useCategories', 'useTags', 'useUsedCategories',
    'usePublishedPostsIndex', 'usePublicSeo', 'useRichTextEffect',
    'useTheme', 'useResource', 'useNotifications', 'useModal', 'useToast', 'useNetwork',
  ].map((name) => [name, 'readonly'])
)

// 说明：原配置对所有 **/*.{js,jsx} 统一套用了 globals.browser，
// 但 backend/ 是 CommonJS 的 Node 代码，于是 require / module / process 全部被
// 报成 no-undef（38 条里的大多数）。这里按运行环境拆成三块。
export default [
  {
    // .nuxt / .output / .data 是 Nuxt 的构建产物目录。flat config 不像
    // eslintrc 那样自动忽略点开头的目录，不显式写进来就会去检查
    // Nitro 打出来的 bundle（里面的 eslint-disable 注释引用了未安装的规则，
    // 报出来的是「Definition for rule ... was not found」这种噪声错误）。
    ignores: ['dist', 'node_modules', 'backend/node_modules', 'backend/backups', '.nuxt', '.output', '.data'],
  },

  // Nuxt 应用（批次 0 起逐步接管整站）。
  //
  // 只启用 pluginVue 的 essential 规则集，不用 recommended：后者包含大量
  // 模板排版类规则（缩进、属性换行、单行元素是否换行），与手工排版的既有代码
  // 会持续对撞，噪声会淹没真正的错误。essential 只保留正确性相关的规则。
  //
  // globals 同时给 browser 与 node：Nuxt 代码在同构环境里跑，服务端渲染阶段
  // 也会求值同一份模块。
  ...pluginVue.configs['flat/essential'],
  {
    files: ['app/**/*.{js,vue}'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: { ...globals.browser, ...globals.node, ...NUXT_GLOBALS },
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', {
        varsIgnorePattern: '^[A-Z_]',
        argsIgnorePattern: '^[A-Z_]',
        caughtErrors: 'none',
      }],
      // 页面与布局的文件名是 Nuxt 的路由约定（pages/index.vue、
      // layouts/public.vue），不能为了满足这条规则去改名。
      'vue/multi-word-component-names': 'off',
      'no-console': ['warn', { allow: ['error', 'warn'] }],
    },
  },

  // 前端源码：浏览器环境
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      'no-unused-vars': ['error', {
        varsIgnorePattern: '^[A-Z_]',
        // 参数与变量用同一套约定。原因：项目没装 eslint-plugin-react，
        // 于是「只在 JSX 里出现的标识符」（如 `{ as: Tag }` 后用 `<Tag />`）
        // 不被算作引用，PascalCase 的组件型参数会被误报成未使用。
        // 变量侧早就有 ^[A-Z_] 这个豁免，参数侧保持一致即可。
        argsIgnorePattern: '^[A-Z_]',
        // catch 里不用的 error 很常见，不值得为此写一堆 void error
        caughtErrors: 'none',
      }],
      'react-refresh/only-export-components': [
        'warn',
        {
          allowConstantExport: true,
          // Provider 与它的 hook 写在同一个文件里是 React 官方文档的写法，
          // 而这些 hook / 常量 / HOC 会被规则当成「非组件导出」误报。
          // 不为它们拆文件：拆了要改几十处 import，而 context 文件本来
          // 也不享受 Fast Refresh（改它一定会整页刷新）。
          allowExportNames: [
            'useAuth',
            'useData',
            'useSiteSettings',
            'useTheme',
            'useNetwork',
            'useError',
            'useNotification',
            'usePlugins',
            'usePluginConfig',
            'withErrorHandler',
            'withAsyncErrorHandler',
            'NotificationType',
            'ErrorType',
            'ErrorSeverity',
            'sharePlatforms',
          ],
        },
      ],
      // console.log 是调试残留的高发区，禁止新增。
      // console.error / warn 保留：错误路径上的诊断信息不该被删掉，
      // 删了反而让线上问题无从排查。
      'no-console': ['warn', { allow: ['error', 'warn'] }],
    },
  },

  // 构建与配置文件：Node 环境 + ESM
  {
    files: ['*.config.js', 'vite.config.js', 'eslint.config.js', 'postcss.config.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.node,
      parserOptions: { sourceType: 'module' },
    },
    rules: js.configs.recommended.rules,
  },

  // 后端：Node 环境 + CommonJS
  {
    files: ['backend/**/*.js'],
    ignores: ['backend/scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.node,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'commonjs',
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        caughtErrors: 'none',
      }],
    },
  },

  // 后端脚本：Node 环境 + ESM
  {
    files: ['backend/scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.node,
      parserOptions: { sourceType: 'module' },
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
]