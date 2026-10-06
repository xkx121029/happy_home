<script>
/**
 * 单元格渲染器：把列定义里 render(row, index) 返回的 VNode 渲染出来。
 * 纯渲染函数组件 —— SFC 模板插值无法直接输出 VNode，由它兜住。
 * render 未提供时（纯文本列）返回 null，由 DataTable 自己走文本插值。
 */
export default {
  props: {
    node: { type: null, default: null },
  },
  render() {
    return this.node ?? null;
  },
};
</script>
