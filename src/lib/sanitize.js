/* 迁移期兼容层。真源在 app/lib/sanitize.js，这里只做转发，批次 7 随 src/ 删除。 */
export * from '../../app/lib/sanitize.js';
export { default } from '../../app/lib/sanitize.js';