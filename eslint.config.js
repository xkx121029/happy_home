import js from '@eslint/js'
import globals from 'globals'
import pluginVue from 'eslint-plugin-vue'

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
    'withDefaults', 'useSlots', 'useAttrs', 'defineOptions',
    // Pinia
    'defineStore', 'storeToRefs', 'acceptHMRUpdate',
  ].map((name) => [name, 'readonly'])
)

// 项目 composables（app/composables/ 自动导入，与框架 API 同一机制）。
// 新增 composable 时把名字补到这里。
const COMPOSABLE_GLOBALS = Object.fromEntries(
  [
    'useSiteSettings', 'usePlugins', 'usePluginConfig', 'useAuth', 'useSanitize',
    'useMenus', 'useWidgets', 'useCategories', 'useTags', 'useUsedCategories',
    'usePublishedPostsIndex', 'usePublicSeo', 'useRichTextEffect',
    'useTheme', 'useResource', 'useNotifications', 'useModal', 'useToast', 'useNetwork',
    'useUnsavedChanges',
  ].map((name) => [name, 'readonly'])
)

/**
 * 批次 7 收口后仓库里只剩 Nuxt 应用（app/）与 backend/。
 * 旧的 React 源码（src/）与其 ESLint 配置段已随迁移删除。
 */
export default [
  {
    // .nuxt / .output / .data 是 Nuxt 的构建产物目录。flat config 不像
    // eslintrc 那样自动忽略点开头的目录，不显式写进来就会去检查
    // Nitro 打出来的 bundle（里面的 eslint-disable 注释引用了未安装的规则，
    // 报出来的是「Definition for rule ... was not found」这种噪声错误）。
    ignores: ['dist', 'node_modules', 'backend/node_modules', 'backend/backups', '.nuxt', '.output', '.output-*', '.data'],
  },

  // Nuxt 应用。只启用 pluginVue 的 essential 规则集，不用 recommended：
  // 后者包含大量模板排版类规则（缩进、属性换行、单行元素是否换行），
  // 与手工排版的既有代码会持续对撞，噪声会淹没真正的错误。
  ...pluginVue.configs['flat/essential'],
  {
    files: ['app/**/*.{js,vue,ts}'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: { ...globals.browser, ...globals.node, ...NUXT_GLOBALS, ...COMPOSABLE_GLOBALS },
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

  // 构建与配置文件：Node 环境 + ESM
  {
    files: ['*.config.js', 'eslint.config.js'],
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
