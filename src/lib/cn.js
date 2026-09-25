/* 迁移期兼容层。
   真源已挪到 app/lib/cn.js（新 Nuxt 应用读取同一份实现），这里只做转发，
   让旧 React 应用在迁移窗口内照旧可以构建、可以灰度发布。
   不要在这个文件里写逻辑 —— 批次 7 删除整个 src/ 时它会一并消失。 */
export * from '../../app/lib/cn.js';
export { default } from '../../app/lib/cn.js';