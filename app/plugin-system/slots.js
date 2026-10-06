/**
 * 插槽（hook）名字的唯一真源。
 *
 * 单独一个文件、不 import 任何东西，是为了避免循环引用：
 * registry.js 要 import 各插件模块，各插件模块要 import 插槽名 ——
 * 插槽名放在 registry 里就会形成环，插件模块求值时拿到 undefined。
 *
 * 命名规则：`<位置>.<区域>.<时机>`，读到名字就知道它渲染在哪。
 * 新增插槽时同步在这里登记，并在使用处用 <PluginSlot name={SLOTS.xxx} /> 引用，
 * 不要在调用点写字符串字面量 —— 拼错一个字母的插槽永远不会渲染，
 * 而且不会有任何报错。
 */
export const SLOTS = {
  /** 前台外壳：页头之上（公告条） */
  layoutTop: 'public.layout.top',
  /** 前台外壳：页脚之下（返回顶部、进度条、全局脚本） */
  layoutBottom: 'public.layout.bottom',
  /** 文章正文之前（目录、面包屑） */
  postBefore: 'public.post.content.before',
  /** 文章正文之后（相关文章、结构化数据注入） */
  postAfter: 'public.post.content.after',
  /** 评论表单内（验证码） */
  commentForm: 'public.comment.form.extra',
  /** 后台文章编辑器右栏（SEO 检查） */
  postEditorSidebar: 'admin.post.editor.sidebar',
};
